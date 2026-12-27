"""Read-only Iron Maven connections. Only normalized rows reach the web view."""
import hashlib
import json
import os
import re
import ssl
import time
import uuid
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(url, headers, body=None, raw=False):
    req = Request(url, data=body, headers=headers, method="GET" if raw or body is None else "POST")
    with build_opener(NoRedirect).open(req, timeout=20) as response:
        data = response.read(1048576)
        if len(data) >= 1048576:
            raise ValueError("Response too large")
        return data if raw else json.loads(data)


def number(x, scale=1):
    try:
        value = float(x) / scale
        if -100 <= value <= 1000:
            return value
    except (TypeError, ValueError, OverflowError):
        pass


def percent(x):
    n = number(x)
    return int(n) if n is not None and 0 <= n <= 100 else None


def stamp(ms, now):
    return int(ms) if isinstance(ms, (float, int)) and 0 < ms <= now else now


def grill_endpoint(u):
    return (u.scheme == "wss" and u.hostname is not None
            and bool(re.fullmatch(r"[a-z0-9-]+[.]iot[.][a-z0-9-]+[.]amazonaws[.]com", u.hostname))
            and u.path == "/mqtt" and u.port in (None, 443)
            and u.username is None and not u.fragment)


def mapping(value):
    return value if isinstance(value, dict) else {}


def items(value):
    return value if isinstance(value, list) else []


def probe_rows(msg, now):
    d = mapping(msg.get("cmdData"))
    result = {}
    if d.get("globalStatus") == "offline":
        return result
    t = msg.get("serverTime") or msg.get("serverTimeSecond")
    if isinstance(t, (int, float)) and t < 1e12:
        t *= 1000
    t = stamp(t, now)
    for p in items(d.get("probes")):
        if not isinstance(p, dict):
            continue
        i = {"probe1": 0, "probe2": 1}.get(str(p.get("probeColor")))
        temp = number(p.get("curTemperature"), 10)
        if i is None or temp is None or p.get("online") in (False, 0):
            continue
        if p.get("cookingState") in ("offline", "removed", "charging", "charged"):
            continue
        params = p.get("setParams") or {}
        if isinstance(params, list):
            params = params[0]
        goal = number(mapping(params).get("setTemperature", p.get("setTemperature")), 10)
        air = next((p[k] for k in ("curAmbientTemperature", "ambientTemperature", "envTemperature") if k in p), None)
        row = [t, temp, number(air, 10), goal if goal and goal > 0 else None]
        row += [number(n, 10) for n in items(p.get("areaTemperature"))[:5]]
        result[i] = row, percent(p.get("batteryValue"))
    return result


def grill_row(msg, now, unit):
    s = mapping(msg.get("status"))
    if not s or s.get("connected") == False or s.get("system_status") == 99:
        return None, None
    units = s.get("units", mapping(msg.get("settings")).get("units"))
    source = "C" if units == 0 else "F" if units == 1 else None
    def temp(key):
        v = number(s.get(key))
        if v is None or not source or unit not in ("C", "F") or ("set" in key and v <= 0):
            return None
        if source == unit:
            return v
        return v * 1.8 + 32 if unit == "F" else (v-32)/1.8
    t = s.get("time") or 0
    t = stamp(t*1000 if isinstance(t, (int, float)) and t < 1e12 else t, now)
    plugged = s.get("probe_con") == 1
    features = mapping(msg.get("features"))
    enabled = all(features.get(k, True) for k in ("pellet_sensor_enabled", "pellet_sensor_connected"))
    return [t, temp("probe") if plugged else None, temp("grill"),
            temp("probe_set") if plugged else None, temp("set")], percent(s.get("pellet_level")) if enabled else None


def device_topics(obj):
    if isinstance(obj, dict):
        for topic in items(obj.get("subTopics")):
            if isinstance(topic, str) and re.fullmatch(r"device/WT02/[^/+#]+/pub", topic, re.I):
                yield topic
        for child in obj.values():
            yield from device_topics(child)
    elif isinstance(obj, list):
        for child in obj:
            yield from device_topics(child)


def client_context(info):
    from cryptography.hazmat.primitives.serialization import pkcs12, Encoding, PrivateFormat, NoEncryption
    url = info["p12Url"]
    check = urlsplit(url)
    if check.scheme != "https" or check.hostname not in ("file.iot.thermomaven.com", "file.iot.thermomaven.de") or check.port not in (443, None) or check.username is not None:
        raise ValueError("Unexpected certificate source")
    blob = request(url, {}, raw=True)
    if info.get("p12Md5") and hashlib.md5(blob).hexdigest() != info["p12Md5"].lower():
        raise ValueError("Certificate mismatch")
    key, cert, chain = pkcs12.load_key_and_certificates(blob, info["p12Password"].encode())
    context = ssl.create_default_context()
    fd = os.memfd_create("iron-maven-client")
    try:
        with os.fdopen(fd, "wb", closefd=False) as f:
            f.write(key.private_bytes(Encoding.PEM, PrivateFormat.PKCS8, NoEncryption()))
            for c in [cert] + list(chain or []):
                f.write(c.public_bytes(Encoding.PEM))
        context.load_cert_chain("/proc/self/fd/" + str(fd))
    finally:
        os.close(fd)
    return context


def run(account, login, stop, emit):
    import paho.mqtt.client as mqtt
    email, password, region = login
    grill = account == "grill"
    eu = region not in ("US", "CA", "NZ", "AU")
    token = "none"
    serial = uuid.uuid4().hex[:16]
    def post(path, payload=None):
        body = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode() if payload else b""
        if grill:
            host = "auth-api" if path == "tokens" else "mobile-iot-api"
            headers = {"Content-Type":"application/json","User-Agent":"Traeger/11 CFNetwork/1209 Darwin/20.2.0"}
            if path != "tokens":
                headers["Authorization"] = token
            return request("https://" + host + ".iot.traegergrills.io/" + path, headers,
                           None if path == "users/self" else body or b"{}")
        domain = "thermomaven.de" if eu else "thermomaven.com"
        headers = {"x-appId":"ap4060eff28137181bd","x-appVersion":"1804","x-deviceSn":serial,
                   "x-lang":"en_US","x-nonce":uuid.uuid4().hex,"x-region":region,
                   "x-timestamp":str(int(time.time()*1000)),"x-token":token}
        contents = ";".join(k+"="+headers[k] for k in sorted(headers))
        signature = "bcd4596f1bb8419a92669c8017bf25e8|" + contents + ("|"+body.decode() if body else "")
        headers["x-sign"] = hashlib.md5(signature.encode()).hexdigest()
        headers["Content-Type"] = "application/json"
        response = request("https://api.iot."+domain+"/app/"+path, headers, body)
        if str(response.get("code")) != "0":
            raise ValueError("Request declined")
        return response["data"]

    try:
        if grill:
            token = post("tokens", {"username":email,"password":password})["idToken"]
            devices = post("users/self")["things"]
            device = next((d for d in devices if "885" in str(d.get("friendlyName"))), devices[0])
            thing = device["thingName"]
            if not re.fullmatch(r"[^/+#]+", thing):
                raise ValueError("Invalid device ID")
            topic = "prod/thing/update/"+thing
            emit("ready", None)
        else:
            result = post("account/login", {"accountName":email,"accountPassword":hashlib.md5(password.encode()).hexdigest(),"deviceInfo":"P2 Monitor Mac"})
            token = result["token"]
            unit = (result.get("setting") or {}).get("temperatureUnit", "?").upper()
            emit("ready", unit if unit in ("F","C") else "?")
    except Exception:
        emit("status", "Sign-in failed. Check account and network.")
        return

    while not stop.is_set():
        client = None
        try:
            if grill:
                info = post("mqtt-connections", {})
                u = urlsplit(info["signedUrl"])
                if not grill_endpoint(u):
                    raise ValueError("Unexpected endpoint")
                client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=uuid.uuid4().hex, transport="websockets")
                client.ws_set_options(path="/mqtt?"+u.query)
                client.tls_set_context(ssl.create_default_context())
                host, port = u.hostname, 443
                topics = [topic]
            else:
                info = post("mqtt/cert/apply")
                topics = [t for t in info["subTopics"] if re.fullmatch(r"app/user/[^/+#]+/sub", t)]
                if not topics:
                    raise ValueError("No subscriptions")
                client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=info["clientId"])
                client.tls_set_context(client_context(info))
                host = "a2ubmaqm3a642j-ats.iot."+("eu-central-1" if eu else "us-west-2")+".amazonaws.com"
                port = 8883
            selected = None
            def connected(c, userdata, flags, code, properties):
                if code.is_failure:
                    raise ConnectionError()
                for t in topics:
                    c.subscribe(t, qos=int(grill))
                emit("status","Connected · waiting for readings")
            def message(c, userdata, item):
                nonlocal selected
                try:
                    msg = json.loads(item.payload)
                except ValueError:
                    return
                if not isinstance(msg, dict):
                    return
                kind = str(msg.get("cmdType"))
                if grill:
                    if item.topic == topic and msg.get("thingName",thing)==thing and "status" in msg and not item.retain:
                        emit("sample",msg)
                elif item.topic in topics and kind == "user:device:list" and not selected:
                    selected = next(device_topics(msg.get("cmdData")), None)
                    if selected:
                        c.subscribe(selected)
                    else:
                        emit("status","No WT02 in device list")
                elif item.topic == selected and kind.lower().endswith(":status:report") and not item.retain:
                    emit("sample",msg)
            client.on_connect = connected
            client.on_message = message
            if stop.is_set():
                break
            client.connect(host,port,keepalive=30)
            while not stop.is_set() and client.loop(timeout=1)==mqtt.MQTT_ERR_SUCCESS:
                pass
        except Exception:
            pass
        finally:
            if client:
                client.disconnect()
        if not stop.is_set():
            emit("status","Disconnected · retrying in 15s")
            stop.wait(15)
