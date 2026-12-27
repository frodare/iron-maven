#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
fixture=notification
source android/tests/fixture.sh
python3 - <<'PY'
from pathlib import Path

path = Path('src/Feed.java')
source = path.read_text()
path.write_text(source[:source.index('    public void run()')] + '''
    public void run(){
        deviceId="fixture";
        listener.connected(this,"F");
        long started=System.currentTimeMillis();
        for(int i=0;!closed;i++)try{
            if(i==16)listener.status(this,"Disconnected. Retrying in 5s");
            if(i<16){
                JSONObject p1=probe(1,i==0?1640:1650,i<14?20:10);
                JSONObject p2=probe(2,1700,80);
                JSONObject report=new JSONObject().put("serverTime",started+i*500L)
                    .put("cmdData",new JSONObject().put("probes",new JSONArray().put(p1).put(p2)));
                listener.sample(this,report);
                listener.sample(this,report);
            }
            Thread.sleep(500);
        }catch(Exception e){return;}
    }
    private JSONObject probe(int i,int temp,int battery)throws JSONException{
        return new JSONObject().put("probeColor","probe"+i).put("curTemperature",temp)
            .put("cookUuid","cook-"+i).put("cookingState","cooking")
            .put("setTemperature",1650).put("batteryValue",battery);
    }
}
''')
path = Path('src/Monitor.java')
path.write_text(path.read_text().replace(
    'JSONObject saved=vault.read(KEYS[i]);',
    'JSONObject saved=i==0?new JSONObject().put("region","US").put("email","fixture").put("password","fixture"):null;').replace(
    'prefs.getBoolean("continuous",false)', 'prefs.getBoolean("continuous",true)'))
path = Path('src/Main.java')
path.write_text(path.read_text().replace(
    '        if(monitor.shouldResume())monitor.resumeFeeds();',
    '        if(!monitor.cooking()&&!monitor.transition()&&CookTimer.deadline(this)>System.currentTimeMillis())monitor.startCook("Notification fixture","");\n        if(monitor.shouldResume())monitor.resumeFeeds();').replace(
    '        readAlert(getIntent());',
    '''        CookTimer.start(this,1,"Fixture timer");
        new Handler(Looper.getMainLooper()).postDelayed(()->{
            if(monitor!=null)monitor.pause(false);
        },48_000);
        readAlert(getIntent());'''))
PY
install_fixture
test_adb shell cmd appops set "$pkg" SCHEDULE_EXACT_ALARM allow
launch

active_alert(){
    test_adb shell dumpsys notification | rg "NotificationRecord.*pkg=$pkg .*tag=null .*channel=$1([ )]|$)"
}
wait_for_alert(){
    for ((attempt=0;attempt<35;attempt++)); do
        if active_alert "$1" > "$work/alert"; then
            cat "$work/alert"
            return
        fi
        sleep 2
    done
    echo "Missing active notification on $1" >&2
    return 1
}

wait_for_alert food_targets
first_target=$(cut -d: -f1 "$work/alert")
test "$(active_alert food_targets | wc -l | tr -d ' ')" = 1
wait_for_alert probe_battery
test_adb shell input keyevent HOME
test_adb shell input keyevent KEYCODE_SLEEP
wait_for_alert probe_battery_critical
if active_alert probe_battery; then exit 1; fi
test "$(active_alert food_targets | cut -d: -f1)" = "$first_target"
wait_for_alert cook_connection
test "$(active_alert cook_connection | wc -l | tr -d ' ')" = 1
wait_for_alert timers
if test_adb shell dumpsys activity services "$pkg" | rg 'isForeground=true'; then exit 1; fi
test_adb shell input keyevent KEYCODE_WAKEUP
echo "PASS: food crossing, repeated reports, battery escalation, provider outage and locked-screen timer"
