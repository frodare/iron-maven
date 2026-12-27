#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
unzip -q "Iron Maven.apk" 'assets/*' -d "$work"
cd "$work/assets/sweep"
cat >> mobile.js <<'JS'
window.SweepNative={action(){},setTarget(){throw Error("demo used real device bridge")}}
window.addEventListener('load',()=>{
 function check(ok,name){if(!ok)throw Error(name)}
 function fits(name){
   check(document.documentElement.scrollHeight<=innerHeight+1,'vertical overflow '+name)
   check(document.documentElement.scrollWidth<=innerWidth+1,'horizontal overflow '+name)
   const graph=$('.plot').getBoundingClientRect()
   const limit=full?innerHeight:$('footer').getBoundingClientRect().top
   check(graph.height>=80&&graph.bottom<=limit+1,'graph '+name+' ('+graph.height+'px, bottom '+graph.bottom+', limit '+limit+')')
 }
 function targets(ids){
   const actual=[...document.querySelectorAll('#legend .dash')].map(el=>el.textContent).filter(t=>t.endsWith(' target'))
   check(actual.join()===ids.map(i=>labels[i]+' target').join(),'target legend '+ids)
   for(const i of ids){
     const path=$(selected===i?'.plot path[stroke-dasharray]':'.plot path[stroke-dasharray][stroke="'+tones[i]+'"]')
     check(path&&path.getAttribute('d').includes('H'),'target steps '+i)
   }
 }
 try{
 fits('dashboard')
 const blue=traces().find(l=>l.airRange)
 check(blue.i===2&&blue.col===2&&$('.plot .airRange'),'chamber and range')
 const samples=airEnvelope([[[0,200],[10,210],[20,null],[30,210],[40,212]],[],[[0,230],[5,235],[40,240]]])
 check(samples.length===2&&samples[0][1].join()==='5,205,235','asynchronous range and gaps')
 const chamber=$('aside [data-id="3"] strong'),average=$('.airAverage')
 check(chamber.textContent===deg(live(2)[2])&&average.textContent===deg(live(3)[1])+' AVG','chamber and average')
 check(!$('aside .pellets')&&average.getBoundingClientRect().right<=chamber.getBoundingClientRect().left,'average fits')
 check($('aside .track').textContent.includes('500'),'chamber gauge')
 const box=(i,part)=>$('aside [data-id="'+i+'"] '+part).getBoundingClientRect()
 check(Math.abs(box(3,'.track').left-box(0,'.track').left)<1&&Math.abs(box(3,'.set').left-box(0,'.set').left)<1,'aligned rows '+JSON.stringify([box(3,'.set').left,box(0,'.set').left,box(3,'.track').left,box(0,'.track').left]))
 check($('aside [data-id="0"] .track').textContent.includes('100')&&$('aside [data-id="0"] .track').textContent.includes('200'),'gauge graduations')
 check(deg(146.6)==='147°'&&deg(146.1)==='146°','rounded readings')
 for(const id of [0,1,2,3]){
   $('aside [data-id="'+id+'"] .set').click()
   check($('#quickTarget').open&&selected===null,'target opens in place '+id)
   const input=$('#targetValue')
   input.value=[163,162,158,245][id];input.dispatchEvent(new Event('input'))
   $('#setNow').click()
   check(!$('#quickTarget').open&&selected===null&&live(id)[3]===[163,162,158,245][id],'target saved '+id)
   check($('#operation').className==='confirmed','confirmation')
 }
 $('aside [data-id="1"] strong').click()
 check(selected===1,'row navigation')
 $('#home').click()
 check(range===30&&$('#filters').hidden,'mobile filters and default range')
 check(getComputedStyle($('#app')).getPropertyValue('--air').trim()==='#41e5ff','Afterglow')
 check(document.querySelectorAll('aside .track').length===4&&document.body.scrollWidth<=innerWidth,'compact overview')
 $('.ranges [data-time="0"]').click()
 targets([0,1,2])
 rows[0][0][3]=150;chart()
 check($('.plot path[stroke-dasharray][stroke="var(--a)"]').getAttribute('d').includes('V'),'target change')
 rows[0][0][3]=165

 for(const id of [0,1,2,3]){
   openGauge(id)
   targets(id<3?[id]:[])
   check($('#schematic svg')&&$('#schematic').textContent.includes(id<2?'S5':id===2?'WIRED FOOD':'CHAMBER'),'sensor map '+id)
   if(id<2){
     check($('.probe')&&$('.strip').textContent.includes('External air')&&$('.probe').textContent.includes('Safety line'),'new probe')
     $('#series button:last-child').click()
     check(traces().length===1&&traces()[0].col===2,'external')
     $('#series button:first-child').click()
   }else if(id===2){
     check(!$('#front .hit')&&!$('#overlay')&&!$('#airScale')&&document.querySelectorAll('#front [data-temp]').length===1,'fixed wired only')
     check(traces().every(l=>l.i===2&&[1,3].includes(l.col)),'wired chart')
   }else check($('#front #barrel')&&$('#pelletFill').getAttribute('height')>0&&$('#front .hit'),'Ironwood')
   if(id===3){
     check($('#focus .grillSet')&&getComputedStyle($('#focus .set'),'::before').content.includes('Edit set temp'),'grill set label')
     const surface=$('#front'),labels=surface.querySelectorAll('.selectors rect')
     check(locations[0][0]===.25&&locations[1][0]===.75&&locations[0][1]===locations[1][1],'even rack')
     surface.layoutProbes([1])
     check(locations[1][0]===.5&&labels[0].style.display==='none','single rack')
     render()
     const tap=i=>labels[i].dispatchEvent(new MouseEvent('click',{bubbles:true}))
     const pointer=(el,type,x,y)=>{
       const pt=new DOMPoint(257+279*x,40+150*y).matrixTransform(surface.getScreenCTM())
       el.dispatchEvent(new PointerEvent('pointer'+type,{bubbles:true,pointerId:22,pointerType:'touch',clientX:pt.x,clientY:pt.y}))
     }
     tap(0)
     check(labels[0].getAttribute('aria-pressed')==='true','select label')
     pointer($('.grate'),'down',.3,.25)
     render()
     pointer(surface,'move',.47,.25)
     check(Math.abs(locations[0][0]-.47)<.02,'continuous drag')
     pointer(surface,'up',.61,.26)
     check(Math.abs(locations[0][0]-.61)<.02&&$('.hit.selected'),'release and retain selection')
     tap(1)
     check(labels[0].getAttribute('aria-pressed')==='false'&&labels[1].getAttribute('aria-pressed')==='true','switch sensor')
     pointer($('.grate'),'down',.23,.74)
     pointer(surface,'up',.23,.74)
     check(Math.abs(locations[1][0]-.23)<.02,'tap to place')
     check(labels.length===2&&!surface.textContent.includes('WIRED FOOD')&&$('#hopperPct').textContent===pct(data.pellets),'air only and hopper level')
     pointer($('#airScale'),'down',0,0)
     check(!$('.hit.selected'),'tap away')
   }
   fits('detail '+id)
   $('#home').click()
 }
 if(innerHeight>590)check($('aside [data-id="1"]').clientHeight>=60,'row size')
 check(!$('#historyTools input'),'no slider')
 $('#series button:nth-child(2)').click()
 targets([])
 check(traces().length===4&&!$('#legend').textContent.includes('Target'),'air')
 $('#series button:nth-child(3)').click()
 targets([0,1,2])
 check(!$('.plot .airRange'),'no air range on food')
 check(traces().length===6&&traces().every(l=>[1,3].includes(l.col)&&l.i<3),'food')
 $('.plot').click()
 fits('full chart')
 targets([0,1,2])
 const plot=$('.plot'),rect=plot.getBoundingClientRect()
 const fire=(type,id,x)=>plot.dispatchEvent(new PointerEvent('pointer'+type,{pointerId:id,clientX:rect.left+rect.width*.92*x,clientY:100,pointerType:'touch'}))
 fire('down',1,.375);fire('down',2,.625);fire('move',1,.25);fire('move',2,.75)
 fire('up',1,.25);fire('up',2,.75)
 check(full&&Math.abs(range-60)<.01,'pinch zoom '+range)
 check(Math.abs(historyEnd()-(end-30*minute))<500,'midpoint')
 check(plotFraction()===1,'no gutter in history')
 const frozenEnd=historyEnd()
 fire('down',1,.4)
 plot.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,clientX:rect.left+rect.width*.39,clientY:150,pointerType:'touch'}))
 fire('up',1,.4)
 check(frozenEnd===historyEnd(),'ignore vertical motion')
 // Track one clock time through a sub-minute drag in each direction.
 range=10;chart()
 const centerTick=[...plot.querySelectorAll('[data-tick]')].find(g=>{
   const x=g.getCTM().e
   return x>rect.width*.23&&x<rect.width*.77
 })
 check(centerTick?.querySelector('text'),'visible clock tick')
 const time=centerTick.dataset.tick,label=centerTick.textContent,initial=centerTick.getCTM().e
 for(const delta of [.06,-.06]){
   fire('down',1,.45);fire('move',1,.45+delta);fire('up',1,.45+delta)
   const tick=plot.querySelector('[data-tick="'+time+'"]')
   const shift=(frozenEnd-historyEnd())/(range*minute)*plot.querySelector('svg').clientWidth
   check(tick?.textContent===label&&Math.abs(tick.getCTM().e-initial-shift)<.02,'clock tick follows data')
   if(delta>0)check(shift>1&&frozenEnd-historyEnd()<minute,'fractional minute pan')
 }
 range=60;chart()
 const shortLabels=timeGrid(end-minute,end,360).map(t=>t[1])
 check(shortLabels.length>=2&&new Set(shortLabels).size===shortLabels.length,'short window labels')
 fire('down',1,.2);fire('move',1,.8);fire('up',1,.8)
 check(Math.abs(historyEnd()-(end-60*minute))<500,'pan')
 $('#resetView').click()
 check(!range&&historyEnd()===end&&plotFraction()===.92,'reset to live gutter')
 $('#home').click()
 check(!full&&selected===null,'return')
 $('#connect').click()
 check($('#simulation').open,'demo controls')
 $('#pauseCook').click()
 const frozen=end
 simulator.advance()
 check(end===frozen,'pause')
 $('#pauseCook').click()
 simulator.advance()
 check(end===frozen+30000&&rows[0].length===242,'advance')
 $('#restartCook').click()
 check(rows[2].length===1&&live(2)[2]===70,'cold start')
 window.receive({rows:[[],[],[]]})
 check(rows[2].length===1,'ignore remote callbacks')
 for(const id of [0,1,2,3]){
   openGauge(id)
   const field=$('#targetValue')
   $('#focus .set').click()
   const modal=$('#quickTarget'),submit=$('#setNow'),original=data.controls[id].revision
   check(modal.open&&modal.contains(field)&&selected===id,'shared detail dialog '+id)
   modal.querySelector('[data-close]').click()
   check(!modal.open,'dismiss')
   $('#focus .set').click()
   submit.click()
   check(!modal.open&&data.controls[id].revision===original,'unchanged closes')
   $('#focus .set').click()
   field.value=id===3?302:213
   field.dispatchEvent(new Event('input'))
   submit.click()
   check(modal.open&&field.getAttribute('aria-invalid')==='true'&&$('#targetHint').textContent.includes(id===3?'5° steps':'212'),'invalid target '+id)
   field.value=id===3?300:175
   field.dispatchEvent(new Event('input'))
   check(getComputedStyle(submit).color==='rgb(255, 193, 96)'&&parseFloat(getComputedStyle(submit).borderTopWidth)>0&&submit.offsetHeight>=44,'visible Set')
   field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))
   check(!modal.open&&selected===id,'keyboard submission')
   check(live(id)[3]===(id===3?300:175),'simulated target '+id)
   $('#home').click()
 }
 for(let i=0;i<50;i++)simulator.advance()
 check(live(2)[2]>260&&live(0)[1]>48&&data.pellets<96,'dynamic readings')
 openGauge(3)
 check(!$('#grillModes').hidden&&$('#smokeMode').disabled,'smoke limit')
 simulator.setTarget(3,225,data.controls[3].revision)
 $('#smokeMode').click()
 check(data.controls.modes.smoke&&!$('#confirmGrill').open,'one tap smoke')
 $('#warmMode').click()
 check($('#confirmGrill').open&&!data.controls.modes.warm,'warm confirmation')
 $('#confirmMode').click()
 check(data.controls.modes.warm&&!data.controls.modes.smoke&&live(3)[3]===165,'warm')
 $('#warmMode').click();$('#confirmMode').click()
 check(!data.controls.modes.warm&&live(3)[3]===225,'resume')
 $('#shutMode').click();$('#confirmGrill [data-close]').click()
 check(!simulator.cooling,'cancel shutdown')
 $('#shutMode').click();$('#confirmMode').click()
 check(simulator.cooling&&$('#shutMode').disabled&&$('#shutMode').textContent.includes('Cooling'),'shutdown cycle')
 simulator.reset()
 check(!simulator.cooling&&!$('#shutMode').disabled,'restart')
 parent.postMessage('PASS','*')
 }catch(e){parent.postMessage('FAIL '+e.message,'*')}
})
JS
for size in 360x640 412x835 412x480 760x360 880x860; do
 width=${size%x*}; height=${size#*x}
 echo "Testing $size"
 echo "<script>onmessage=e=>document.title=e.data</script><iframe width=$width height=$height src='index.html?demo=1'></iframe>" > test.html
 "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless --disable-background-networking --disable-gpu --user-data-dir="$work/profile" --window-size="$width,890" --dump-dom "file://$PWD/test.html" > "$work/dom" 2>"$work/log"
 grep -o '<title>[^<]*' "$work/dom"
 grep -q '<title>PASS</title>' "$work/dom"
done
