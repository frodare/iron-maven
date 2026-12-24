import socket, ssl, json, time, struct
ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain('server.crt','server.key')
ctx.load_verify_locations('root.crt')
ctx.verify_mode=ssl.CERT_REQUIRED
def read(s,n):
    b=b''
    while len(b)<n:
        part=s.recv(n-len(b))
        if not part: raise EOFError()
        b+=part
    return b
def packet(s,kind):
    assert read(s,1)[0]==kind
    size=0
    for i in range(4):
        digit=read(s,1)[0]
        size+=(digit&127)<<(7*i)
        if digit<128: return read(s,size)
    raise ValueError()
def publish(s,topic,kind,msg):
    body=struct.pack('!H',len(topic))+topic+json.dumps(dict(cmdType=kind,cmdData=msg,serverTime=int(time.time()*1000))).encode()
    assert 127<len(body)<16384
    s.sendall(bytes([48,len(body)%128+128,len(body)//128])+body)
def subscribe(s,expected):
    req=packet(s,130)
    assert req[4:-1]==expected and req[-1]==0
    s.sendall(bytes([144,3])+req[:2]+bytes([0]))
with socket.socket() as server:
    server.bind(('127.0.0.1',0))
    server.listen()
    server.settimeout(30)
    with open('port','w') as f: f.write(str(server.getsockname()[1]))
    for round in range(2):
        raw,_=server.accept()
        raw.settimeout(10)
        with ctx.wrap_socket(raw,server_side=True) as s:
            assert s.getpeercert()
            assert packet(s,16)==b'\x00\x04MQTT\x04\x02\x00\x1e\x00\x04demo'
            s.sendall(bytes([32,2,0,0]))
            user=b'app/user/1/sub'
            device=b'device/WT02/100/pub'
            subscribe(s,user)
            publish(s,user,'user:device:list',dict(devices=[dict(subTopics=[device.decode()])]))
            subscribe(s,device)
            publish(s,device,'WT02:status:report',dict(probes=[
                dict(probeColor="probe2",curTemperature=1763+10*round,curAmbientTemperature=2200),
                dict(probeColor="probe1",curTemperature=1402+10*round,curAmbientTemperature=2250)]))
            time.sleep(1)
