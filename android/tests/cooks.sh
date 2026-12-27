#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
fixture=cook
source android/tests/fixture.sh
python3 - <<'PY'
from pathlib import Path
def edit(name, before, after):
    p = Path(name)
    source = p.read_text()
    assert before in source, before
    p.write_text(source.replace(before, after))

edit('src/Monitor.java', 'JSONObject saved=vault.read(KEYS[i]);',
    'JSONObject saved=i==0?new JSONObject().put("region","US").put("email","fixture").put("password","fixture"):null;')
edit('src/Main.java', 'public final class Commands {', '''public final class Commands {
        @JavascriptInterface public void result(String message){android.util.Log.i("CookFixture",message);}
        @JavascriptInterface public boolean verifyHistory(){return getIntent().getBooleanExtra("verifyHistory",false);}
''')
# Drive the real sign-in dialog in the offline fixture only.
edit('src/Main.java', '        showDialog(dialog);', '''        showDialog(dialog);
        dialog.setOnDismissListener(d->web.evaluateJavascript("window.fixtureDismissed=true",null));
        web.evaluateJavascript("window.fixtureSignIn("+i+")",submit->{
            if("true".equals(submit)){
                email.setText("cook@example.invalid");
                password.setText("fixture");
                save.setChecked(false);
                dialog.getButton(DialogInterface.BUTTON_POSITIVE).performClick();
            }else dialog.getButton(DialogInterface.BUTTON_NEGATIVE).performClick();
        });''')
path = Path('src/Feed.java')
source = path.read_text()
path.write_text(source[:source.index('    public void run()')]+'''    public void run(){
        android.util.Log.i("CookFixture","FEED START");
        listener.connected(this,"C");
        if(grill)return;
        for(int i=0;!closed;i++)try{
            JSONObject p=new JSONObject().put("probeColor","probe1").put("curTemperature",535+i)
                .put("curAmbientTemperature",1220).put("setTemperature",750);
            listener.sample(this,new JSONObject().put("cmdData",new JSONObject().put("probes",new JSONArray().put(p))));
            Thread.sleep(250);
        }catch(Exception e){return;}
    }
}
''')
PY
cat >> mobile.js <<'JS'
document.addEventListener('DOMContentLoaded',()=>{
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 const check=(ok,message)=>{if(!ok)throw Error(message)}
 async function until(test,message){
  for(let attempts=0;attempts<80;attempts++){if(test())return;await delay(100)}
  throw Error(message)
 }
 function checkFooter(){
  const footer=$('footer').getBoundingClientRect()
  check(footer.height<=46&&footer.bottom<=innerHeight+1,'single-row footer '+footer.height+'px')
  check($('#openCookMenu').offsetHeight>=44,'reachable cook menu')
 }
 async function list(count){
  $('#offHistory').click()
  check($('#cookHistory').open&&!$('#cookMenu').open,'history opens directly')
  await until(()=>!$('#historySettings').disabled,'history response')
  check($('#savedCookList').children.length===count,'history count '+count)
 }
 async function checkSignIn(){
  const settings=$('#account')
  check(settings.open,'Settings opens on first cook')
  let closed=false
  settings.addEventListener('close',()=>{closed=true},{once:true})
  for(const [i,row] of [$('#status'),$('#grillState')].entries()){
   for(const submit of [false,true]){
    let behind=false
    window.fixtureDismissed=false
    window.fixtureSignIn=provider=>{
     behind=provider===i&&settings.open
     return submit
    }
    row.click()
    await until(()=>window.fixtureDismissed,'native connection dialog dismissed')
    check(behind&&!closed&&settings.open,'Settings stays open for provider '+i+' submit='+submit)
   }
  }
  SweepNative.result('PASS Settings stays open through Cancel and Sign in for both providers')
 }
 async function cook(name){
  $('#startCook').click()
  check($('#newCook').open,'start form')
  const defaultName='Cook · '+new Intl.DateTimeFormat(undefined,{dateStyle:'medium'}).format(new Date())
  check($('#newCookName').value===defaultName,'dated default name')
  const confirm=$('#newCook .cookPrimary')
  check(getComputedStyle(confirm).color==='rgb(65, 229, 255)'&&parseFloat(getComputedStyle(confirm).borderTopWidth)>0&&confirm.offsetHeight>=44,'visible start button')
  if(name)$('#newCookName').value=name
  $('#newCookNotes').value='Keep the lid closed.'
  confirm.click()
  await until(()=>!$('#app').classList.contains('cook-off')&&valid(live(0)?.[1]),'live reading '+name)
  check($('#cookName').textContent===(name||defaultName),'live cook name')
  check($('#cookDate').dateTime,'dated active footer')
  checkFooter()
  check(!$('#idleActions').offsetHeight,'Off shortcuts hidden during cook')
  if(!name)await checkSignIn()
  $('#account').close()
  await delay(700)
  check(rows[0].length>1,'multiple live readings')
  $('#openCookMenu').click()
  check($('#endCook').offsetHeight>=44,'end action in menu')
  $('#endCook').click()
  check($('#finishCook').open,'end confirmation')
  $('#confirmEnd').click()
  await until(()=>$('#app').classList.contains('cook-off')&&!$('#startCook').disabled,'finished state')
  check(!live(0),'no readings after ending')
 }
 async function run(){
  if(serviceDemo){
   await until(()=>valid(rows[2]?.at(-1)?.[2]),'demo frame')
   const footer=$('footer').getBoundingClientRect()
   check(footer.height<=46&&footer.bottom<=innerHeight+1,'single-row demo footer')
   check($('#connect').getAttribute('aria-label')==='Demo controls','accessible demo menu')
   $('#connect').click()
   check($('#simulation').open&&$('#returnLive').textContent==='End demo','end demo in menu')
   SweepNative.result('PASS compact demo')
   return
  }
  await until(()=>$('.offStatus')?.textContent==='OFF'&&!$('#startCook').disabled,'Off page')
  if(SweepNative.verifyHistory()){
   await list(2)
   $('#savedCookList button').click()
   await until(()=>$('#savedCook').open,'persisted detail')
   check($('#savedCookTitle').textContent==='Pork <shoulder>','name survived restart')
   check($('#savedNotes').value==='Rested one hour.','notes survived restart')
   check($('#archiveChart circle')&&$('#archiveChart').getAttribute('aria-label').includes('Celsius'),'persisted chart')
   SweepNative.result('PASS persisted history')
   $('#savedCook').close()
   $('#offSettings').click()
   $('#startDemo').click()
   return
  }
  await delay(400)
  check(!live(0)&&!$('#account').open,'cold launch stays Off')
  const icon=$('#cookIdle img')
  await until(()=>icon.complete&&icon.naturalWidth>0,'Off screen artwork loaded')
  check($('#cookIdle h1').textContent.trim()==='Iron Maven'&&document.title==='Iron Maven','app name')
  check($('#cookIdle').scrollWidth<=$('#cookIdle').clientWidth+1,'Off screen fits')
  check(!$('#openCookMenu').offsetHeight,'no overflow menu while Off')
  check(['#offHistory','#offSettings'].every(id=>$(id).offsetHeight>=48&&
   $(id).getBoundingClientRect().bottom<=innerHeight+1),'visible Off shortcuts')
  const button=$('#startCook').getBoundingClientRect()
  check($('#cookIdle').contains($('#startCook'))&&button.top>=$('#cookIdle p').getBoundingClientRect().bottom,
   'start below Off description')
  check(button.height>=48&&button.bottom<=$('footer').getBoundingClientRect().top,'start fits above footer')
  $('#offSettings').click()
  check($('#account').open&&$('#account h3').textContent==='Settings','settings opens')
  const groups=[...$('#account').querySelectorAll('h4')].map(h=>h.textContent)
  check(groups.join('|')==='Connections|Monitoring|Demo','settings groups')
  check($('#status').textContent==='Add an account'&&$('#monitoringMode').textContent==='Balanced','settings values')
  const rowsInSettings=[...$('#account').querySelectorAll('.settingsRow')]
  check(rowsInSettings.length===6&&rowsInSettings.every(row=>row.offsetWidth===rowsInSettings[0].offsetWidth&&row.offsetHeight>=44),
   'aligned settings rows '+rowsInSettings.map(row=>row.offsetWidth+'×'+row.offsetHeight).join(', '))
  $('#account [data-close]').click()
  check(!$('#account').open,'settings Done closes the dialog')
  SweepNative.result('PASS cold launch Off')
  window.cookTimer(Date.now()+60000,'Fixture')
  check($('#cookIdle').contains($('#timer'))&&$('#timer').offsetHeight>=44,'timer accessible after cook')
  window.cookTimer(0,'')
  check($('#cookBar').contains($('#timer')),'timer returns to footer')
  await list(0)
  $('#historySettings').click()
  check($('#cookLimit').value==='50','default history limit')
  $('#cookLimit').value='2'
  $('#retention form').requestSubmit()
  await until(()=>!$('#historySettings').disabled,'saved history limit')
  $('#cookHistory').close()
  await cook()
  await cook('Brisket')
  await cook('Pork <shoulder>')
  await list(2)
  check([...$('#savedCookList').children].map(b=>b.querySelector('b').textContent).join('|')==='Pork <shoulder>|Brisket','newest-first retention')
  $('#savedCookList button').click()
  await until(()=>$('#savedCook').open,'saved detail')
  check($('#savedNotes').value==='Keep the lid closed.','initial notes')
  check($('#archiveChart').querySelectorAll('circle').length===3&&$('#archiveLegend').textContent.includes('P1'),
   'one archived sample per minute for food, air and target')
  $('#savedNotes').value='Rested one hour.'
  $('#savedCook form').requestSubmit()
  await delay(500)
  SweepNative.result('PASS named cooks and retention')
 }
 run().catch(error=>SweepNative.result('FAIL '+error))
})
JS
install_fixture
wait_for(){
    local pid
    pid=$(test_adb shell pidof "$pkg" | tr -d '\r')
    for ((attempt=0;attempt<30;attempt++)); do
        test_adb logcat -d --pid="$pid" -s CookFixture:I > "$work/results"
        if grep -q 'FAIL ' "$work/results"; then cat "$work/results"; return 1; fi
        if grep -q "$1" "$work/results"; then cat "$work/results"; return 0; fi
        sleep 1
    done
    cat "$work/results"
    return 1
}
launch
wait_for 'PASS named cooks and retention'
grep -q 'PASS Settings stays open' "$work/results"
# Three cook starts plus the two explicit sign-ins. Cancel must not start a feed.
test "$(grep -c 'FEED START' "$work/results")" -eq 5
awk '/FEED START/{exit !off} /PASS cold launch Off/{off=1}' "$work/results"
test_adb shell am force-stop "$pkg"
launch --ez verifyHistory true
wait_for 'PASS compact demo'
grep -q 'PASS persisted history' "$work/results"
if grep -q 'FEED START' "$work/results"; then exit 1; fi
