'use strict'
const $=s=>document.querySelector(s),bridge=window.webkit?.messageHandlers?.sweep
const demo=!bridge||location.search.includes('demo=1')
const serviceDemo=demo&&location.search.includes('serviceDemo=1')&&typeof SweepNative!=='undefined'
const stub=location.search.includes('stub=1')
const send=s=>bridge?.postMessage(s),minute=60000
const labels=['P1','P2','Grill','Pit avg'],tones=['var(--a)','var(--b)','var(--c)','var(--air)']
const valid=Number.isFinite,deg=v=>valid(v)?Math.round(v)+'°':'—',pct=v=>valid(v)?v+'%':'—'
const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const targetIcon='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="10" r="6.5"/><path d="M0 10h6m8 0h6M10 0v6m0 8v6"/></svg>'
const names=demo?['Chicken','Turkey','Roast','']:['','','','']
const settings=names.map(name=>({name,goal:null,details:true}))
let data={rows:[[],[],[]],battery:[],online:[],unit:'?'},rows=[],selected=null,full=false,range=30,timer=0
let end=Date.now()
const now=()=>demo?end:Date.now()
const expiry=[35000,35000,120000,120000]
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null
function combine(streams){
 const latest=[],result=[]
 const events=streams.flatMap((a,k)=>a.map(r=>[r[0],k,r])).sort((a,b)=>a[0]-b[0])
 for(let j=0;j<events.length;j++){
  const [t,k,r]=events[j];latest[k]=r
  if(events[j+1]?.[0]===t)continue
  const a=[0,1,2].map(i=>t-latest[i]?.[0]<expiry[i]?latest[i]:null)
  const temps=a.map(p=>p?.[2]??null)
  result.push([t,mean(temps.filter(valid)),null,a[2]?.[4]??null,...temps])
 }
 return result
}
function display(d){
 data=d;rows=[...d.rows,combine(d.rows)]
 render()
}
// Keep native callbacks from replacing a simulated snapshot.
window.receive=d=>{if(!demo)display(d)}
function live(i){
 if(i===3){
  const t=[0,1,2].map(k=>live(k)?.[2]??null)
  return [now(),mean(t.filter(valid)),null,live(2)?.[4]??null,...t]
 }
 const r=rows[i].at(-1)
 const age=r?now()-r[0]:Infinity
 return data.online[i]&&age>=0&&age<expiry[i]?r:null
}
function bar(value,goal,old){
 const x=n=>3+94*Math.min(1,Math.max(0,(data.unit==='C'?n*1.8+32:n)/200))
 const ticks=Array.from({length:9},(_,j)=>`<path d="M${3+j*11.75} 15v${j%2?3:6}" stroke="#96a4ae"/>`).join('')
 return `<svg class="track" viewBox="0 0 100 24" aria-hidden="true">
 <path d="M3 10H97" stroke="#383838" stroke-width="5"/>${ticks}
 ${valid(value)?`<path d="M3 10H${x(value)}" stroke="var(--tone)" stroke-width="5"/>`:''}
 ${valid(goal)?`<path d="M${x(goal)} 3v12" stroke="var(--set)" stroke-width="3"/>`:''}
 ${valid(old)?`<circle cx="${x(old)}" cy="10" r="2" fill="white"/>`:''}</svg>`
}
function overview(i){
 const r=live(i),s=settings[i],goal=s.goal??r?.[3],b=data.battery[i]
 const start=`<article role="button" tabindex="0" data-id="${i}" style="--tone:${tones[i]}">`
 if(i===3){
  const pellets=live(2)?data.pellets:null
  return start+`<div><b><svg width="18" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--air)" stroke-width="1.7"><path d="M12 23C2 23 1 14 7 9q0 4 3 4Q8 8 14 1c0 7 8 8 7 15q-1 7-9 7Z"/><path d="M12 23q-6-2 1-9 5 7-1 9Z"/></svg>${escapeText(s.name)||'Pit avg'}</b><strong>${deg(r[1])}</strong></div>
  <div><span class="set">Set ${targetIcon}${deg(goal)}</span><div class="pellets">Pellets <i style="--level:${valid(pellets)?pellets:0}%"></i> ${pct(pellets)}</div></div></article>`
 }
 const power=i===2?'Wired':valid(b)?`<span class="battery" aria-label="Battery ${pct(b)}"><i style="--level:${b}%"></i></span>`:''
 return start+bar(r?.[1],goal,null)+`<b>${escapeText(s.name)||labels[i]}</b>${power}<strong>${deg(r?.[1])}</strong><span class="set" title="${valid(s.goal)?'Local':'Device'} target">${targetIcon}${deg(goal)}</span></article>`
}
let filter=0
const filters=[...document.querySelectorAll('#filters button')]
filters.forEach((button,i)=>button.onclick=()=>{filter=i;render()})
function gauge(i,interactive=true){
 const r=live(i),v=r?.[1],s=settings[i],goal=s.goal??r?.[3],pit=i===3
 const prior=rows[i].findLast(p=>p[0]<=now()-15*minute)
 const old=prior&&now()-15*minute-prior[0]<expiry[i]?prior[1]:null
 const change=valid(v)&&valid(old)?v-old:null
 const eta=!valid(goal)||!valid(v)?'—':v>=goal?'Reached':change>0?'~'+Math.ceil(15*(goal-v)/change)+'m':'—'
 const cells=pit?['P1','P2','Grill'].map((n,j)=>[n,r[4+j]]):i===2?[['Cook low',rows[i].reduce((n,p)=>valid(p[1])?Math.min(n,p[1]):n,Infinity)],['Cook high',rows[i].reduce((n,p)=>valid(p[1])?Math.max(n,p[1]):n,-Infinity)]]:(r?.slice(4)||[]).map((n,j)=>['S'+(j+1),n])
 const air=pit?r.slice(4).filter(valid):[]
 const spread=air.length>1?Math.max(...air)-Math.min(...air):null
 return '<article '+(interactive?'role="button" tabindex="0" data-id="'+i+'" title="Open chart and settings"':'')+' style="--tone:'+tones[i]+'"><div class="head"><b>'+labels[i]+'</b><small>'+escapeText(s.name)+'</small>'+
 (i<2&&valid(data.battery[i])?'<span class="battery"><i style="--level:'+data.battery[i]+'%"></i>'+pct(data.battery[i])+'</span>':'')+'</div>'+
 '<div class="arch">'+(!pit?bar(v,goal,old):'')+'<div class="reading"><span class="value">'+deg(v)+'</span><span class="set">'+(valid(v)?targetIcon+deg(goal):'No recent data')+'</span></div></div>'+
 '<div class="metrics"><span>15m <b>'+(change>0?'+':'')+deg(change)+'</b></span><span>'+(pit?'Span <b>'+deg(spread):'ETA <b>'+eta)+'</b></span></div>'+
 '<div class="sensors">'+cells.map(([name,n])=>'<span><small>'+name+'</small>'+deg(n)+'</span>').join('')+'</div></article>'
}
function traces(){
 const lines=[]
 const add=(i,col,label,color,kind='')=>lines.push({i,col,label,color,kind})
 if((selected===null&&filter!==1)||selected===3){
  if(selected===3&&settings[3].details)for(const i of [0,1,2])add(i,2,labels[i]+' air',tones[i],'thin')
  add(3,1,'Pit avg',tones[3])
  add(2,4,'Set','var(--set)','dash')
 }
 for(let i=0;i<3;i++)if((selected===null&&filter!==2)||selected===i){
  if(selected===i&&settings[i].details&&i!==2){
   const colors=['#78adff','#f0a7ff','#fcd28e','#7cd8e3','#ee9282']
   const count=rows[i].reduce((n,p)=>Math.max(p.length-4,n),0)
   for(let j=0;j<count;j++)add(i,4+j,'S'+(j+1),colors[j%5],'thin')
  }
  add(i,1,labels[i],tones[i])
  if(selected===null){
   add(i,valid(settings[i].goal)?-1:3,labels[i]+(valid(settings[i].goal)?' local':'')+' target',tones[i],'dash')
  }else if(selected===i){
   if(valid(settings[i].goal))lines.push({i,col:-1,label:'Local target',color:'var(--set)',kind:'dash'})
   else add(i,3,'Target','var(--set)','dash')
  }
 }
 return lines
}
const clock=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
const secondClock=new Intl.DateTimeFormat([],{hour:'numeric',minute:'2-digit',second:'2-digit',hour12:false})
function timeGrid(start,finish,width){
 // Anchor ticks to clock times. Panning changes only their projected positions.
 const minimum=(finish-start)*100/Math.max(width,100)
 const step=[5,10,15,20,30,60,120,180,300,600,900,1200,1800,3600,7200,10800,14400,21600,43200]
  .map(seconds=>seconds*1000).find(ms=>ms>=minimum)??Math.ceil(minimum/86400000)*86400000
 const offset=new Date(finish).getTimezoneOffset()*minute
 const first=Math.ceil((start-offset)/step)*step+offset
 const ticks=[]
 for(let t=first;t<=finish;t+=step)ticks.push([t,step<minute?secondClock.format(t):clock(t)])
 return ticks
}
let inspect,heldScale=null,lastScale=null
// Only the current time has a future gutter. Historical windows include
// interpolated boundary points, but never bridge expired or missing samples.
function plotFraction(){return typeof historyEnd==='function'&&pinnedEnd!==null?1:.92}
function plotPoints(line,start,finish){
 const source=rows[line.i]
 const value=r=>line.col===-1?settings[line.i].goal:r[line.col]
 function lower(t){
  let lo=0,hi=source.length
  while(lo<hi){
   const mid=(lo+hi)>>>1
   if(source[mid][0]<t)lo=mid+1
   else hi=mid
  }
  return lo
 }
 const points=[]
 function edge(t,j){
  const a=source[j-1],b=source[j]
  if(!a||!b||b[0]===t||b[0]-a[0]>expiry[line.i]||!valid(value(a))||!valid(value(b)))return
  const v=line.kind==='dash'?value(a):value(a)+(value(b)-value(a))*(t-a[0])/(b[0]-a[0])
  points.push([t,v])
 }
 let j=lower(start)
 edge(start,j)
 for(;j<source.length&&source[j][0]<=finish;j++)points.push([source[j][0],value(source[j])])
 if(points.at(-1)?.[0]!==finish)edge(finish,j)
 return points
}
// Align independent sample clocks without extending a sensor past a gap.
function airEnvelope(streams){
 const cursors=streams.map(()=>0),bands=[]
 const times=[...new Set(streams.flatMap(points=>points.map(p=>p[0])))].sort((a,b)=>a-b)
 let previousMask=0
 for(const t of times){
  const values=[]
  let mask=0
  streams.forEach((points,i)=>{
   while(cursors[i]<points.length&&points[cursors[i]][0]<t)cursors[i]++
   const a=points[cursors[i]-1],b=points[cursors[i]]
   if(!b||!valid(b[1]))return
   if(b[0]===t)values.push(b[1])
   else if(a&&valid(a[1])&&b[0]-a[0]<=expiry[i])values.push(a[1]+(b[1]-a[1])*(t-a[0])/(b[0]-a[0]))
   else return
   mask|=1<<i
  })
  if(values.length<2){previousMask=0;continue}
  if(mask!==previousMask||t-bands.at(-1).at(-1)[0]>Math.min(expiry[0],expiry[1]))bands.push([])
  bands.at(-1).push([t,Math.min(...values),Math.max(...values)])
  previousMask=mask
 }
 return bands.filter(b=>b.length>1)
}
function chart(){
 const svg=$('.plot svg'),w=svg.clientWidth,h=svg.clientHeight
 if(w<90||h<80)return
 const lines=traces(),finish=typeof historyEnd==='function'?historyEnd():now(),first=Math.min(...lines.map(l=>rows[l.i][0]?.[0]??finish))
 const band=lines.some(l=>l.airRange)
 const earliest=band?Math.min(first,...rows.slice(0,3).map(a=>a[0]?.[0]??finish)):first
 const start=range?finish-range*minute:Math.min(finish-minute,earliest)
 let min=Infinity,max=-Infinity
 for(const l of lines){
  l.points=plotPoints(l,start,finish)
  for(const [,v] of l.points)if(valid(v)){min=Math.min(v,min);max=Math.max(v,max)}
 }
 const bands=band?airEnvelope([0,1,2].map(i=>lines.find(l=>l.i===i&&l.col===2)?.points??plotPoints({i,col:2},start,finish))):[]
 for(const segment of bands)for(const [,lo,hi] of segment){min=Math.min(min,lo);max=Math.max(max,hi)}
 const visible=lines.filter(l=>l.points.some(p=>valid(p[1])))
 $('#legend').innerHTML=visible.map(l=>'<span class="'+l.kind+'" style="color:'+l.color+'">'+l.label+'</span>').join('')
 if(!valid(min)){
  svg.innerHTML='<text x="50%" y="50%" fill="var(--muted)" text-anchor="middle">Waiting for readings</text>'
  inspect=null;$('.sample').textContent='';return
 }
 const L=0,R=w*plotFraction(),B=h-30,T=21
 let step=[1,2,5,10,20,25,40,50,100,200,500].find(n=>(max-min+2)/n<(B-T)/46)||500
 let low=Math.floor((min-.5)/step)*step,high=Math.ceil((max+.5)/step)*step
 if(heldScale&&min>=heldScale.low&&max<=heldScale.high){
  ;({low,high,step}=heldScale)
 }
 lastScale={low,high,step}
 if(heldScale)heldScale=lastScale
 const x=t=>L+(t-start)/(finish-start)*(R-L),y=v=>B-(v-low)/(high-low)*(B-T)
 const rule=(a,b,c,d)=>'<path d="M'+a+' '+b+'L'+c+' '+d+'" stroke="var(--edge)"/>'
 let out='',axis=''
 for(let v=low;v<=high;v+=step){
  out+=rule(L,y(v),w,y(v))
  axis+='<text x="8" y="'+(y(v)-3)+'">'+v+'°</text>'
 }
 for(const [t,label] of timeGrid(start,finish,w)){
  const px=x(t)
  out+='<g data-tick="'+t+'" transform="translate('+px+' 0)">'+rule(0,T,0,B)
  if(px>=38&&px<=w-38)out+='<text x="0" y="'+(h-5)+'" text-anchor="middle">'+label+'</text>'
  out+='</g>'
 }
 if(bands.length){
  const point=(p,k)=>x(p[0]).toFixed(1)+' '+y(p[k]).toFixed(1)
  const d=bands.map(segment=>'M'+segment.map(p=>point(p,2)).join('L')+'L'+segment.slice().reverse().map(p=>point(p,1)).join('L')+'Z').join('')
  out+='<path class="airRange" d="'+d+'" fill="var(--air)" opacity=".19"><title>Air temperature range</title></path>'
 }
 for(const l of visible){
  let d='',previous=null,ends=''
  const dot=()=>{if(previous&&(R<w||previous[0]<finish))ends+='<circle cx="'+x(previous[0])+'" cy="'+y(previous[1])+'" r="2.7" fill="'+l.color+'"/>'}
  for(const p of l.points){
   if(!valid(p[1])||(previous&&p[0]-previous[0]>expiry[l.i])){dot();previous=null}
   if(!valid(p[1]))continue
   const a=x(p[0]).toFixed(1),b=y(p[1]).toFixed(1)
   d+=!previous?'M'+a+' '+b:l.kind==='dash'?'H'+a+'V'+b:'L'+a+' '+b
   previous=p
  }
  dot()
  out+='<g class="'+(l.kind||'trace')+'" style="color:'+l.color+'" opacity="'+(l.kind==='thin'?.65:1)+'"><path d="'+d+'" stroke="'+l.color+'" stroke-width="'+(l.kind==='thin'?1.45:l.kind?1.35:2.05)+'" fill="none" '+(l.kind==='dash'?'stroke-dasharray="6 5"':'')+'/>'+ends+'</g>'
 }
 svg.innerHTML='<g fill="var(--muted)">'+out+'<g class="axis">'+axis+'</g></g><g id="cursor"></g>'
 inspect=px=>{
  const t=px==null?finish:start+(finish-start)*Math.min(1,Math.max(0,(px-L)/(R-L)))
  $('#cursor').innerHTML=px==null?'':'<path d="M'+x(t)+' '+T+'V'+B+'" stroke="var(--muted)"/>'
  $('.sample').innerHTML=clock(t)+visible.filter(l=>selected!==null||l.kind!=='thin').map(l=>{
   const p=l.points.findLast(a=>a[0]<=t)
   return '<span style="color:'+l.color+'">'+l.label+' '+deg(p&&t-p[0]<expiry[l.i]?p[1]:null)+'</span>'
  }).join('')
 }
 inspect(null)
}
function render(){
 const detail=selected!==null
 $('#app').classList.toggle('full',full)
 $('header').hidden=!detail&&!full
 $('#title').textContent=(detail?labels[selected]+(settings[selected].name?' · '+settings[selected].name:''):'Full cook')+'  ·  °'+data.unit
 $('#back').hidden=!detail||!full
 $('#filters').hidden=detail||!!window.SweepNative
 filters.forEach((button,i)=>button.setAttribute('aria-pressed',i===filter))
 $('aside').hidden=detail||full
 $('#settings').hidden=!detail||full
 $('#expand').hidden=full
 $('.plot').setAttribute('aria-label',full?'Temperature history':'Expand chart')
 if(!full){
  if(detail){
   $('#focus').innerHTML=gauge(selected,false)
   $('#device').textContent=(demo?'Demo ':'Device ')+(selected===3?'setpoint':'target')+' '+deg(live(selected)?.[3])
  }else $('aside').innerHTML=[3,0,1,2].map(overview).join('')
 }
 document.querySelectorAll('[data-time]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.time===range))
 $('#mode').textContent=(demo?'DEMO':stub?'SIMULATED':live(0)||live(1)||live(2)?'LIVE':'WAITING')+' · °'+data.unit
 $('#fuel').textContent='Pellets '+pct(live(2)?data.pellets:null)
 $('#base').textContent='Base '+pct(data.base)
 const started=data.cookStarted||Math.min(now(),...rows.map(a=>a[0]?.[0]??now()))
 const minutes=Math.max(0,Math.floor((now()-started)/minute))
 $('#elapsed').textContent=Math.floor(minutes/60)+'h '+minutes%60+'m'
 $('#status').textContent=data.status
 $('#grillState').textContent=data.grill
 chart()
}
function openGauge(i){
 selected=i
 const s=settings[i]
 $('#name').value=s.name
 $('#goal').value=s.goal??''
 $('#scale').textContent='°'+data.unit
 $('#targetLabel').hidden=i===3&&!demo
 if(demo){
  const control=data.controls?.[i]
  if(!control)return
  $('#goal').value=control.value
  $('#goal').min=control.min;$('#goal').max=control.max;$('#goal').step=control.step
  $('#targetLabel').firstChild.textContent='Demo target '
  $('#goal').required=true
 }else{
  $('#goal').min=0;$('#goal').max=1000;$('#goal').step=1;$('#goal').required=false
  $('#targetLabel').firstChild.textContent='Local target '
 }
 $('.check').hidden=i===2
 $('#details').checked=s.details
 $('#option').textContent=i===3?'Show ambient lines':'Show internal sensors'
 $('.apply').textContent='Apply'
 render();$('#home').focus()
}
$('#edit').onsubmit=e=>{
 e.preventDefault()
 const simulated=demo
 settings[selected]={name:$('#name').value.trim(),goal:simulated?null:$('#goal').valueAsNumber||null,details:$('#details').checked}
 if(simulated)simulator.setTarget(selected,$('#goal').valueAsNumber,data.controls[selected].revision)
 render();$('.apply').textContent='Saved'
}
$('#edit').oninput=()=>$('.apply').textContent='Apply'
function leave(home){
 if(full){send('home');if(document.fullscreenElement)document.exitFullscreen()}
 full=false
 if(home)selected=null
 render()
}
function expand(){
 if(full)return
 full=true;render();$('#home').focus()
 if(bridge)send('expand')
 else document.documentElement.requestFullscreen?.().catch(()=>{})
}
$('#home').onclick=()=>leave(true)
$('#back').onclick=()=>leave(false)
document.onfullscreenchange=()=>{if(!document.fullscreenElement&&full)leave(false)}
$('.plot').onclick=$('#expand').onclick=expand
$('.plot').onpointermove=e=>inspect?.(e.clientX-$('.plot').getBoundingClientRect().left)
$('.plot').onpointerleave=()=>inspect?.(null)
document.onkeydown=e=>{
 if($('dialog[open]'))return
 if(e.key==='Escape')leave(!full)
 if(['Enter',' '].includes(e.key)&&e.target.matches('[role=button]')){e.preventDefault();e.target.click()}
}
document.onclick=e=>{
 const b=e.target.closest('button,[data-id]')
 if(!b)return
 if(b.dataset.id)openGauge(+b.dataset.id)
 if(b.dataset.time){range=+b.dataset.time;render()}
 if(b.hasAttribute('data-close')||b.dataset.send)b.closest('dialog').close()
 if(b.dataset.send)send(b.dataset.send)
}
$('#connect').hidden=false
if(demo)$('#connect').textContent='Demo controls'
if(stub) $('[data-send="exit"]').textContent='End simulated session'
$('#connect').onclick=()=>$(demo?'#simulation':'#account').showModal()
$('#timer').onclick=()=>{if(timer){timer=0;tick()}else $('#clock').showModal()}
$('#clock form').onsubmit=e=>{
 e.preventDefault();timer=Date.now()+$('#clock input').valueAsNumber*minute;$('#clock').close();tick()
}
function tick(){
 const s=Math.max(0,Math.ceil((timer-Date.now())/1000))
 $('#timer').textContent=!timer?'＋ Timer':s?Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' ×':'Done ×'
}
function showDemo(frame){
 end=frame.end
 display(frame.snapshot)
 const done=frame.elapsed>=384
 const warm=frame.snapshot.controls.modes.warm
 $('#pauseCook').disabled=done
 $('#pauseCook').textContent=frame.paused?'Resume':'Pause'
 $('#progress').textContent=(done?'Out of pellets':frame.paused?'Paused':frame.cooling?'Shutting down':warm?'Keep Warm':'Cooking')+' · '+Math.floor(frame.elapsed)+' min · '+frame.snapshot.pellets+'% pellets'
 document.querySelectorAll('#speeds button').forEach(b=>b.setAttribute('aria-pressed',parseInt(b.textContent)===frame.speed))
}
let simulator=null
if(demo){
 $('#app').classList.add('simulated')
 if(serviceDemo){
  window.receiveDemo=showDemo
  const command=(action,channel=0,target=0,revision='')=>SweepNative.demoCommand(action,channel,target,revision)
  simulator={
   togglePause:()=>command('pause'),
   reset:()=>command('restart'),
   setSpeed:speed=>command('speed',0,speed),
   setTarget:(channel,target,revision)=>command('target',channel,target,revision),
   setMode:(action,revision)=>command(action,0,0,revision)
  }
 }else{
  simulator=new CookSimulator(showDemo)
  setInterval(()=>simulator.advance(),1000)
 }
 $('#returnLive').hidden=!bridge
 $('#returnLive').onclick=()=>send('endDemo')
 $('#pauseCook').onclick=()=>simulator.togglePause()
 $('#restartCook').onclick=()=>{
  range=30
  settings.forEach(s=>s.goal=null)
  if(typeof pinnedEnd!=='undefined')pinnedEnd=null
  simulator.reset()
  $('#simulation').close()
 }
 for(const b of document.querySelectorAll('#speeds button'))b.onclick=()=>simulator.setSpeed(parseInt(b.textContent))
}else display(data)
new ResizeObserver(chart).observe($('.plot'))
if(demo||!window.SweepNative)setInterval(tick,1000)
if(!demo&&!window.SweepNative)setInterval(render,5000)
