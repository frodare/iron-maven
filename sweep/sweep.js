'use strict'
const $=s=>document.querySelector(s),bridge=window.webkit?.messageHandlers?.sweep
const demo=!bridge||location.search.includes('demo=1')
const send=s=>bridge?.postMessage(s),minute=60000
const labels=['P1','P2','Grill','Pit avg'],tones=['var(--a)','var(--b)','var(--c)','var(--air)']
const valid=Number.isFinite,deg=v=>valid(v)?Number(v.toFixed(1))+'°':'—',pct=v=>valid(v)?v+'%':'—'
const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const targetIcon='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10" cy="10" r="6.5"/><path d="M0 10h6m8 0h6M10 0v6m0 8v6"/></svg>'
const names=demo?['Chicken','Turkey','Roast','']:['','','','']
const settings=names.map(name=>({name,goal:null,details:true}))
let data={rows:[[],[],[]],battery:[],online:[],unit:'?'},rows=[],selected=null,full=false,range=0,timer=0
const end=Date.now(),now=()=>demo?end:Date.now()
const expiry=[35000,35000,120000,120000]
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null
// Each row contains time, food, ambient, food target, then sensors or pit setpoint.
function fixture(){
 const rows=[0,1,2].map(k=>Array.from({length:241},(_,n)=>{
  const t=n/2,v=[152,144,138][k]-90*(1-t/120)**[1.52,1.28,1.16][k]
  const air=[242,254,247][k]+Math.min(0,Math.max(-25,(t-99)*3))+6*Math.sin((t-120)*.51)+2*Math.sin((t-120)*(.45+k*.02))-14*Math.exp(-((t-90)**2)/7)
  return [end+(t-120)*minute,v,air,k===2?160:165,...(k===2?[t<90?225:250]:(k?[0,1,3,6,9]:[3,1,0,3,7]).map(x=>v+x))]
 }))
 return {rows,unit:'F',base:82,battery:[88,74],pellets:66,online:[true,true,true]}
}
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
window.receive=d=>{
 data=d;rows=[...d.rows,combine(d.rows)]
 render()
}
function live(i){
 if(i===3){
  const t=[0,1,2].map(k=>live(k)?.[2]??null)
  return [now(),mean(t.filter(valid)),null,live(2)?.[4]??null,...t]
 }
 const r=rows[i].at(-1)
 return data.online[i]&&r&&now()-r[0]<expiry[i]?r:null
}
function face(i,v,goal,old){
 const values=[v,goal,old,rows[i][0]?.[1]].filter(valid)
 const step=data.unit==='C'?10:25
 const lo=Math.floor(Math.min(...values)/step)*step,hi=Math.max(lo+step,Math.ceil(Math.max(...values)/step)*step)
 const point=(n,r)=>{const a=Math.PI*(1+(n-lo)/(hi-lo));return [100+r*Math.cos(a),97+r*Math.sin(a)]}
 const arc=(n,c)=>'<path d="M14 97A86 86 0 0 1 '+point(n,86)+'" stroke="'+c+'" stroke-width="10" fill="none"/>'
 return '<svg class="gauge" viewBox="0 0 200 118">'+(valid(v)?arc(hi,'var(--edge)')+arc(v,'var(--tone)')+
 (valid(goal)?'<path d="M'+point(goal,78)+'L'+point(goal,96)+'" stroke="var(--set)" stroke-width="3"/>':'')+
 (valid(old)?'<circle cx="'+point(old,86)[0]+'" cy="'+point(old,86)[1]+'" r="4" fill="white" stroke="#060d1d" stroke-width="2"/>':'')+
 '<g fill="var(--muted)"><text x="1" y="114">'+lo+'°</text><text x="199" y="114" text-anchor="end">'+hi+'°</text></g>':'')+'</svg>'
}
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
 '<div class="arch">'+face(i,v,goal,old)+'<div class="reading"><span class="value">'+deg(v)+'</span><span class="set">'+(valid(v)?targetIcon+deg(goal):'No recent data')+'</span></div></div>'+
 '<div class="metrics"><span>15m <b>'+(change>0?'+':'')+deg(change)+'</b></span><span>'+(pit?'Span <b>'+deg(spread):'ETA <b>'+eta)+'</b></span></div>'+
 '<div class="sensors">'+cells.map(([name,n])=>'<span><small>'+name+'</small>'+deg(n)+'</span>').join('')+'</div></article>'
}
function traces(){
 const lines=[]
 const add=(i,col,label,color,kind='')=>lines.push({i,col,label,color,kind})
 if(selected===null||selected===3){
  if(selected===null||settings[3].details)for(const i of [0,1,2])add(i,2,labels[i]+' air',tones[i],'thin')
  add(3,1,'Pit avg',tones[3])
  add(2,4,'Set','var(--set)','dash')
 }
 for(let i=0;i<3;i++)if(selected===null||selected===i){
  if(selected===i&&settings[i].details&&i!==2){
   const colors=['#78adff','#f0a7ff','#fcd28e','#7cd8e3','#ee9282']
   const count=rows[i].reduce((n,p)=>Math.max(p.length-4,n),0)
   for(let j=0;j<count;j++)add(i,4+j,'S'+(j+1),colors[j%5],'thin')
  }
  add(i,1,labels[i],tones[i])
  if(selected===i){
   if(valid(settings[i].goal))lines.push({i,col:-1,label:'Local target',color:'var(--set)',kind:'dash'})
   else add(i,3,'Target','var(--set)','dash')
  }
 }
 return lines
}
const clock=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
let inspect
function chart(){
 const svg=$('.plot svg'),w=svg.clientWidth,h=svg.clientHeight
 if(w<90||h<80)return
 const lines=traces(),finish=now(),first=Math.min(...lines.map(l=>rows[l.i][0]?.[0]??finish))
 const start=range?finish-range*minute:Math.min(finish-minute,first)
 let min=Infinity,max=-Infinity
 for(const l of lines){
  l.points=rows[l.i].filter(p=>p[0]>=start&&p[0]<=finish).map(p=>[p[0],l.col===-1?settings[l.i].goal:p[l.col]])
  for(const [,v] of l.points)if(valid(v)){min=Math.min(v,min);max=Math.max(v,max)}
 }
 const visible=lines.filter(l=>l.points.some(p=>valid(p[1])))
 $('#legend').innerHTML=visible.map(l=>'<span class="'+l.kind+'" style="color:'+l.color+'">'+l.label+'</span>').join('')
 if(!valid(min)){
  svg.innerHTML='<text x="50%" y="50%" fill="var(--muted)" text-anchor="middle">Waiting for readings</text>'
  inspect=null;$('.sample').textContent='';return
 }
 const L=40,R=w-12,B=h-28,T=12
 const step=[1,2,5,10,20,25,40,50,100,200,500].find(n=>(max-min+2)/n<(B-T)/46)||500
 const low=Math.floor((min-.5)/step)*step,high=Math.ceil((max+.5)/step)*step
 const x=t=>L+(t-start)/(finish-start)*(R-L),y=v=>B-(v-low)/(high-low)*(B-T)
 const rule=(a,b,c,d)=>'<path d="M'+a+' '+b+'L'+c+' '+d+'" stroke="var(--edge)"/>'
 let out=''
 for(let v=low;v<=high;v+=step)out+=rule(L,y(v),R,y(v))+'<text x="33" y="'+(y(v)+4)+'" text-anchor="end">'+v+'°</text>'
 const ticks=Math.min(Math.floor((R-L)/85),Math.max(1,Math.floor((finish-start)/minute)))
 for(let j=0;j<=ticks;j++){
  const t=start+(finish-start)*j/ticks
  out+=rule(x(t),T,x(t),B)+'<text x="'+x(t)+'" y="'+(h-5)+'" text-anchor="'+(!j?'start':j===ticks?'end':'middle')+'">'+clock(t)+'</text>'
 }
 for(const l of visible){
  let d='',previous=null,ends=''
  const dot=()=>{if(previous)ends+='<circle cx="'+x(previous[0])+'" cy="'+y(previous[1])+'" r="2.7" fill="'+l.color+'"/>'}
  for(const p of l.points){
   if(!valid(p[1])||(previous&&p[0]-previous[0]>expiry[l.i])){dot();previous=null}
   if(!valid(p[1]))continue
   const a=x(p[0]).toFixed(1),b=y(p[1]).toFixed(1)
   d+=!previous?'M'+a+' '+b:l.kind==='dash'?'H'+a+'V'+b:'L'+a+' '+b
   previous=p
  }
  dot()
  out+='<g opacity="'+(l.kind==='thin'?.65:1)+'"><path d="'+d+'" stroke="'+l.color+'" stroke-width="'+(l.kind==='thin'?1.2:l.kind?1.6:2.8)+'" fill="none" '+(l.kind==='dash'?'stroke-dasharray="6 5"':'')+'/>'+ends+'</g>'
 }
 svg.innerHTML='<g fill="var(--muted)">'+out+'</g><g id="cursor"></g>'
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
 $('aside').hidden=detail||full
 $('#settings').hidden=!detail||full
 $('#expand').hidden=full
 $('.plot').setAttribute('aria-label',full?'Temperature history':'Expand chart')
 if(!full){
  if(detail){
   $('#focus').innerHTML=gauge(selected,false)
   $('#device').textContent='Device '+(selected===3?'setpoint':'target')+' '+deg(live(selected)?.[3])
  }else $('aside').innerHTML=[3,0,1,2].map(i=>gauge(i)).join('')
 }
 document.querySelectorAll('[data-time]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.time===range))
 $('#mode').textContent=(demo?'DEMO':live(0)||live(1)||live(2)?'LIVE':'WAITING')+' · °'+data.unit
 $('#fuel').textContent='Pellets '+pct(live(2)?data.pellets:null)
 $('#base').textContent='Base '+pct(data.base)
 const minutes=Math.floor((now()-Math.min(now(),...rows.map(a=>a[0]?.[0]??now())))/minute)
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
 $('#targetLabel').hidden=i===3
 $('.check').hidden=i===2
 $('#details').checked=s.details
 $('#option').textContent=i===3?'Show ambient lines':'Show internal sensors'
 $('.apply').textContent='Apply'
 render();$('#home').focus()
}
$('#edit').onsubmit=e=>{
 e.preventDefault()
 settings[selected]={name:$('#name').value.trim(),goal:$('#goal').valueAsNumber||null,details:$('#details').checked}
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
$('#connect').hidden=!bridge
if(demo)$('#connect').textContent='Exit demo'
$('#connect').onclick=()=>demo?send('exit'):$('#account').showModal()
$('#timer').onclick=()=>{if(timer){timer=0;tick()}else $('#clock').showModal()}
$('#clock form').onsubmit=e=>{
 e.preventDefault();timer=Date.now()+$('#clock input').valueAsNumber*minute;$('#clock').close();tick()
}
function tick(){
 const s=Math.max(0,Math.ceil((timer-Date.now())/1000))
 $('#timer').textContent=!timer?'＋ Timer':s?Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' ×':'Done ×'
}
window.receive(demo?fixture():data)
new ResizeObserver(chart).observe($('.plot'))
setInterval(tick,1000)
if(!demo)setInterval(render,5000)
