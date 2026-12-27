#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
fixture=target
source android/tests/fixture.sh
python3 - <<'PY'
p='src/Feed.java'
s=open(p).read().replace('api(preview.path(),preview.body(target));','''Thread.sleep(1100);
        if(target==171)throw new IOException();
        if(target!=172)goal=target;''')
s=s[:s.index('    public void run()')]+'''    volatile int goal=165;
    public void run(){
        deviceId="fixture";listener.connected(this,"F");
        while(!closed)try{
            JSONObject p=new JSONObject().put("probeColor","probe1").put("curTemperature",1240).put("cookUuid","fixture").put("startClient","device").put("cookingState","cooking").put("cookingMode","manual").put("setTemperature",goal*10);
            listener.sample(this,new JSONObject().put("cmdData",new JSONObject().put("probes",new JSONArray().put(p))));
            Thread.sleep(300);
        }catch(Exception e){return;}
    }
}'''
open(p,'w').write(s)
p='src/Monitor.java'
s=open(p).read().replace('JSONObject saved=vault.read(KEYS[i]);','JSONObject saved=i==0?new JSONObject().put("email","test").put("password","fixture").put("region","US"):null;').replace('90000:45000','4000:3000')
open(p,'w').write(s)
p='src/Main.java'
s=open(p).read().replace('showDialog(new AlertDialog.Builder(this).setTitle("Change not confirmed")','android.util.Log.i("SweepFixture","ERROR "+error); showDialog(new AlertDialog.Builder(this).setTitle("Change not confirmed")')
s=s.replace('public final class Commands {','public final class Commands { @JavascriptInterface public void result(String msg){android.util.Log.i("SweepFixture",msg);}')
open(p,'w').write(s)
PY
cat >> mobile.js <<'JS'
document.addEventListener('DOMContentLoaded',()=>{
 const delay=n=>new Promise(resolve=>setTimeout(resolve,n))
 const check=(ok,name)=>{if(!ok)throw Error(name)}
 const run=async()=>{
   for(let n=0;n<50&&(!$('#startCook')||$('#startCook').disabled);n++)await delay(100)
   SweepNative.startCook('Target fixture','')
   for(let n=0;n<50&&!data.controls?.[0]?.revision;n++)await delay(100)
   $('#account').close()
   $('aside [data-id="0"] .set').click()
   const target=$('#targetValue')
   check(!$('#goal')&&target.value==='165','device-only field')
   const submit=v=>{
     if(!$('#quickTarget').open)$('aside [data-id="0"] .set').click()
     target.value=v;target.dispatchEvent(new Event('input'));$('#setNow').click()
     check(live(0)[3]===v&&$('aside [data-id="0"] .set').textContent.includes(v+'°')&&$('#operation').classList.contains('pending'),'immediate gauge update')
     check(reportedForTest()!==v,'reported history changed too soon')
   }
   const reportedForTest=()=>rows[0].at(-1)[3]
   submit(170)
   await delay(600)
   check(live(0)[3]===170&&reportedForTest()===165,'old reports replaced pending value')
   await delay(1500)
   check(reportedForTest()===170&&live(0)[3]===170&&!$('#operation').classList.contains('pending'),'confirmation')
   SweepNative.result('PASS optimistic update and confirmation')
   submit(171)
   await delay(1900)
   check(live(0)[3]===170&&!$('#operation').classList.contains('pending'),'network rollback')
   SweepNative.result('PASS network rollback')
   submit(172)
   await delay(3900)
   check(live(0)[3]===170&&!$('#operation').classList.contains('pending'),'timeout rollback')
   SweepNative.result('PASS timeout rollback')
 }
 run().catch(err=>SweepNative.result('FAIL '+err))
})
JS
install_fixture
launch
sleep 13
test_adb logcat -d --pid="$(test_adb shell pidof "$pkg" | tr -d '\r')" -s SweepFixture:I > "$work/results"
cat "$work/results"
test "$(grep -c 'PASS' "$work/results")" = 3
test "$(grep -c 'ERROR' "$work/results")" = 2
