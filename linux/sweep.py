import json
from pathlib import Path
import threading
import time
import gi
gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gtk, WebKit2, GLib
from feeds import run, probe_rows, grill_row, percent

try:
    gi.require_version("Secret","1")
    from gi.repository import Secret
    schema = Secret.Schema.new("local.sweep.login",Secret.SchemaFlags.NONE,
                               {"service":Secret.SchemaAttributeType.STRING})
except (ValueError, ImportError):
    schema = None


def secret(service, value=False):
    if not schema:
        return
    attrs = {"service":service}
    try:
        if value is False:
            raw = Secret.password_lookup_sync(schema,attrs,None)
            return json.loads(raw) if raw else None
        if value:
            Secret.password_store_sync(schema,attrs,Secret.COLLECTION_DEFAULT,
                                       "Sweep "+service,json.dumps(value),None)
        else:
            Secret.password_clear_sync(schema,attrs,None)
    except (GLib.Error, ValueError):
        win.set_title("Sweep · Keyring unavailable")


def reset():
    for stop in workers.values():
        stop.set()
    workers.clear()
    data.clear()
    data.update(rows=[[],[],[]],unit="F",battery=[None,None],online=[False]*3,
                base=None,pellets=None,status="ThermoMaven disconnected",grill="Connect Traeger")


def push():
    js = "window.receive("+json.dumps(data, allow_nan=False)+")"
    view.evaluate_javascript(js,-1,None,None,None,None,None)


def login(service, auto=False):
    is_grill = service=="grill"
    title = "Traeger" if is_grill else "ThermoMaven"
    creds = secret(service) if auto else None
    save = False
    if not creds:
        if auto and is_grill:
            return
        dlg = Gtk.Dialog(title=title, transient_for=win, modal=True)
        dlg.add_buttons("Cancel",Gtk.ResponseType.CANCEL,"Sign in",Gtk.ResponseType.OK)
        box = dlg.get_content_area()
        box.set_border_width(18)
        box.set_spacing(10)
        email = Gtk.Entry(placeholder_text="Email",width_chars=34)
        password = Gtk.Entry(placeholder_text="Password",visibility=False)
        region = Gtk.ComboBoxText()
        for r in "US CA AU NZ GB DE FR ES IT".split():
            region.append_text(r)
        region.set_active(0)
        remember = Gtk.CheckButton(label="Remember in desktop keyring")
        remember.set_sensitive(bool(schema))
        for widget in [email,password]+([] if is_grill else [region])+[remember]:
            box.add(widget)
        dlg.show_all()
        accepted = dlg.run()==Gtk.ResponseType.OK
        creds = [email.get_text().strip(),password.get_text(),region.get_active_text()]
        save = remember.get_active()
        dlg.destroy()
        if not accepted or not all(creds):
            return
    if service in workers:
        workers[service].set()
    stop = workers[service] = threading.Event()
    key = "grill" if is_grill else "status"
    data[key] = "Signing in…"
    for i in ([2] if is_grill else [0,1]):
        data["rows"][i] = []
        data["online"][i] = False
    push()

    def event(kind, value):
        if stop.is_set():
            return
        if kind=="ready":
            if not auto:
                secret(service,creds if save else None)
            if not is_grill:
                if data["unit"]!=value:
                    data["rows"][2]=[]
                    data["online"][2]=False
                data["unit"]=value
                if "grill" not in workers:
                    GLib.idle_add(login,"grill",True)
            data[key]="Signed in · connecting"
        elif kind=="status":
            data[key]=value
            for i in ([2] if is_grill else [0,1]):
                data["online"][i]=False
        else:
            now=int(time.time()*1000)
            updates={}
            if is_grill:
                row,data["pellets"]=grill_row(value,now,data["unit"])
                if row:
                    updates[2]=row
            else:
                data["base"]=percent((value.get("cmdData") or {}).get("batteryValue"))
                for i,(row,battery) in probe_rows(value,now).items():
                    updates[i]=row
                    data["battery"][i]=battery
            for i in ([2] if is_grill else [0,1]):
                data["online"][i]=i in updates
                history=data["rows"][i]
                if i in updates and (not history or updates[i][0]>history[-1][0]):
                    history.append(updates[i])
                    del history[:-10000]
            data[key]="Receiving reports" if updates else "No active readings"
        push()
    threading.Thread(target=run,args=(service,creds,stop,lambda *a:GLib.idle_add(event,*a)),daemon=True).start()


def command(manager,result):
    name=result.get_js_value().to_string()
    if name=="expand":
        win.fullscreen()
    elif name=="home":
        win.unfullscreen()
    elif name=="retry":
        GLib.idle_add(login,"p2")
    elif name=="grill":
        GLib.idle_add(login,"grill")
    elif name=="exit":
        reset()
        secret("p2",None)
        secret("grill",None)
        push()


def loaded(browser,stage):
    if stage==WebKit2.LoadEvent.FINISHED:
        push()
        if not workers:
            GLib.idle_add(login,"p2",True)


data,workers={},{}
reset()
win=Gtk.Window(title="Sweep")
win.set_default_size(1050,830)
win.connect("destroy",lambda *_: Gtk.main_quit())
manager=WebKit2.UserContentManager()
manager.connect("script-message-received::sweep",command)
manager.register_script_message_handler("sweep")
view=WebKit2.WebView.new_with_user_content_manager(manager)
view.connect("load-changed",loaded)
win.add(view)
page=(Path(__file__).resolve().parent.parent/"sweep/index.html").as_uri()
view.load_uri(page)
win.show_all()
Gtk.main()
