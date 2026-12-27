#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
fixture=background
source android/tests/fixture.sh
python3 - <<'PY'
p='src/Feed.java'
s=open(p).read()
s=s[:s.index('    public void run()')]+'''    public void run(){
        deviceId="fixture";listener.connected(this,"F");
        for(int i=0;!closed;i++)try{
            JSONObject p=new JSONObject().put("probeColor","probe1").put("curTemperature",1100+i*10).put("cookUuid","fixture").put("startClient","device").put("cookingState","cooking").put("cookingMode","manual").put("setTemperature",1650);
            listener.sample(this,new JSONObject().put("cmdData",new JSONObject().put("probes",new JSONArray().put(p))));
            Thread.sleep(1000);
        }catch(Exception e){return;}
    }
}'''
open(p,'w').write(s)
p='src/Monitor.java'
s=open(p).read().replace('prefs.getBoolean("continuous",false)','prefs.getBoolean("continuous",true)').replace('JSONObject saved=vault.read(KEYS[i]);','JSONObject saved=i==0?new JSONObject().put("email","test").put("password","fixture").put("region","US"):null;')
open(p,'w').write(s)
p='src/Main.java'
s=open(p).read().replace('        if(monitor.shouldResume())monitor.resumeFeeds();',
    '        if(!monitor.cooking()&&!monitor.transition())monitor.startCook("Background fixture","");\n        if(monitor.shouldResume())monitor.resumeFeeds();')
open(p,'w').write(s)
PY
install_fixture
launch
sleep 4
test_adb shell input keyevent HOME
function count_samples(){
  test_adb shell dumpsys activity service "$pkg/local.sweep.monitor.Monitor" | sed -n 's/.*P1 samples=\([0-9]*\).*/\1/p'
}
a=$(count_samples)
sleep 6
b=$(count_samples)
test_adb shell dumpsys activity services "$pkg" | grep isForeground=true
echo "Samples while on Home: $a -> $b"
test "$a" -gt 0 && test "$b" -gt "$a" || exit 1
test_adb shell input keyevent KEYCODE_SLEEP
sleep 6
test_adb shell dumpsys activity service "$pkg/local.sweep.monitor.Monitor" | grep 'continuous=true.*awake=true'
locked=$(count_samples)
echo "Samples while locked: $b -> $locked"
test "$locked" -gt "$b"
test_adb shell input keyevent KEYCODE_WAKEUP
sleep 1
test_adb shell dumpsys activity service "$pkg/local.sweep.monitor.Monitor" | grep 'awake=false'
test_adb shell wm dismiss-keyguard
test_adb shell am force-stop "$pkg"
launch
sleep 4
c=$(count_samples)
sleep 3
d=$(count_samples)
echo "Samples after process restart: $c -> $d"
test "$c" -gt 0 && test "$d" -gt "$c"
