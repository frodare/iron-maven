const foods=['P1','P2','Grill'],names=['Chicken','Turkey','Roast'],duration=120,color=['var(--a)','var(--b)','var(--c)'],last=[152,144,138],air=[247,242,254]
const temps=last.map((v,j)=>Array.from({length:duration+1},(_,i)=>v-(v-[62,55,48][j])*(1-i/duration)**[1.52,1.28,1.16][j]+Math.sin(i/3+j)*(1-i/duration)))
const airs=air.map((v,j)=>Array.from({length:duration+1},(_,i)=>v+Math.min(0,Math.max(-25,(i-99)*3.1))+6*(Math.sin(i*.51)-Math.sin(duration*.51))-16*Math.exp(-((i-90)**2)/6)+2.5*(Math.sin(i*.49+j*2)-Math.sin(duration*.49+j*2))))
const avg=airs[0].map((_,i)=>airs.reduce((s,a)=>s+a[i],0)/3)
const get=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const svg=get('.plot svg'),app=get('#app'),frame=get('#frame')
const state={design:get('[data-design]').dataset.design,range:120,pick:-1,targets:[165,165,160],end:0,phone:false}
const zones=[[155,153,152,155,159],[144,145,147,150,153],null,air]
const cols=[...color,'var(--air)'],labels=[...foods,'Pit avg'],readings=[...temps,avg]
const reticle='<svg viewBox="0 0 20 20" aria-hidden="true"><g stroke="currentColor" stroke-width="1.6" fill="none"><circle cx="10" cy="10" r="6.6"/><path d="M10 0v6m0 8v6M0 10h6m8 0h6"/></g><circle fill="currentColor" cx="10" cy="10" r="1.4"/></svg>'
const time=i=>i===120?'6:00 pm':(4+Math.floor(i/60))+':'+String(i%60).padStart(2,'0')
function dial(ratio){
 const point=(a,r)=>[70+r*Math.cos(Math.PI*a),74+r*Math.sin(Math.PI*a)]
 let ticks=''
 for(let j=0;j<=36;j++){
  const a=1+j/36
  ticks+='<path d="M'+point(a,65)+'L'+point(a,j%6?59:53)+'" stroke="'+(j/36<=ratio?'var(--tone)':'var(--edge)')+'" stroke-width="2"/>'
 }
 return '<svg class="dial" aria-hidden="true" viewBox="0 0 140 92">'+ticks+'<path d="M5 74A65 65 0 0 1 135 74" stroke="var(--tone)" opacity=".16" fill="none"/><circle cx="'+point(1+ratio,65)[0]+'" cy="'+point(1+ratio,65)[1]+'" r="3" fill="var(--tone)"/></svg>'
}
function rail(){
 get('aside').innerHTML=[3,0,1,2].map(i=>{
 const isPit=i===3,t=isPit?250:state.targets[i],v=isPit?avg[120].toFixed(1):last[i],ratio=Math.min(1,v/t)
 const head=isPit?'<b>Grill average</b>':'<button data-pick="'+i+'">'+labels[i]+'</button><small>('+names[i]+')</small>'
 const cells=i<2?'<span class="battery"><i style="--level:'+(i?74:88)+'%"></i>'+(i?74:88)+'%</span>':''
 const sensors=zones[i]?'<div class="sensors">'+zones[i].map((n,k)=>'<span><small>'+(isPit?['Grill','P1','P2'][k]:'S'+(k+1))+'</small>'+n+'°</span>').join('')+'</div>':''
 const target=isPit?'<span class="set" aria-label="Grill setpoint 250 degrees">'+reticle+'250°</span>':'<button class="set" data-goal="'+i+'" aria-label="Edit '+labels[i]+' target">'+reticle+t+'°</button>'
 return '<article class="'+(state.pick===i?'selected':'')+'" style="--tone:'+cols[i]+';--level:'+ratio*100+'%"><div class="head">'+head+cells+'</div><div class="numbers">'+(state.design==='flight'?dial(ratio):'')+'<button class="big" data-pick="'+i+'" aria-label="Focus '+labels[i]+'">'+v+'°</button>'+sensors+target+'</div><i class="meter"></i></article>'
 }).join('')
}
const path=(d,c,weight=1,dash='',opacity=1)=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+weight+'" stroke-dasharray="'+dash+'" opacity="'+opacity+'" fill="none" stroke-linejoin="round"/>'
const text=(x,y,t,c='var(--muted)',align='end')=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+align+'">'+t+'</text>'
let scrub
function chart(){
 const w=svg.clientWidth,h=svg.clientHeight
 if(w<100||h<100)return
 const small=w<490,scope=['scope','hud','analog','needle','margin'].includes(state.design),ember=state.design==='ember',flight=state.design==='flight'||!!window.flightRail
 const start=120-state.range,L=34,R=w-(small?9:58),H=h-28
 const x=i=>L+(R-L)*(i-start)/state.range
 const target=state.targets[state.pick]
 const airTop=scope||ember?24:14,airEnd=scope?H*.35:ember?H*.24:H
 const panel=i=>ember?(i===3?0:i+1):scope&&i!==3?1:0
 const plots=ember?4:scope?2:1
 let out='',maps=[],markers=[]
 for(let n=0;n<plots;n++){
  const top=n===0?airTop:scope?airEnd+38:n*H/4+24
  const end=n===0?airEnd:scope?H:(n+1)*H/4-5
  const pit=n===0&&plots>1
  const subset=ember&&!pit?[n-1]:[0,1,2]
  const include=ember&&!pit?state.targets[n-1]:target
  const minimum=Math.min(...subset.map(j=>Math.min(...temps[j].slice(start))),include??400)
  const low=pit?200:Math.floor((minimum-3)/20)*20
  const high=pit?270:plots===1?Math.max(280,(include||0)+10):Math.ceil((Math.max(...subset.map(i=>last[i]),include||0)+8)/10)*10
  const y=v=>end-(v-low)*(end-top)/(high-low)
  maps.push(y)
  if(plots>1){
   out+=text(L,top-10,pit?'PIT / °F':ember?labels[n-1].toUpperCase()+'  ·  '+names[n-1].toUpperCase():'FOOD / °F',pit?cols[3]:ember?cols[n-1]:'var(--ink)','start')
   if(ember&&!pit)out+=text(R,top-10,'SET '+include+'°',cols[n-1])
  }
  const scale=[5,10,20,25,40,50,80,100,150].find(v=>(high-low)/v<=(end-top)/34)||200
  for(let v=Math.ceil(low/scale)*scale;v<=high;v+=scale){
   out+=path('M'+L+' '+y(v)+'H'+R,'var(--edge)',1,flight?'3 4':'')+text(L-6,y(v)+4,v+'°')
  }
  const ticks=small?4:6
  for(let k=0;k<=ticks;k++){
   const i=start+Math.round(state.range*k/ticks)
   out+=path('M'+x(i)+' '+top+'V'+end,'var(--edge)',1,scope?'2 3':'',.67)
   if(n===plots-1)out+=text(x(i),h-6,time(i),'var(--muted)',k===0?'start':k===ticks?'end':'middle')
  }
  const line=a=>a.slice(start).map((v,j)=>(j?'L':'M')+x(start+j).toFixed(1)+' '+y(v).toFixed(1)).join(' ')
  if(n===0){
   const hi=avg.map((_,i)=>Math.max(...airs.map(a=>a[i]))),lo=avg.map((_,i)=>Math.min(...airs.map(a=>a[i])))
   out+='<path d="'+line(hi)+lo.slice(start).reverse().map((v,j)=>'L'+x(120-j)+' '+y(v)).join(' ')+'Z" fill="var(--air)" opacity=".12"/>'
   airs.forEach((a,j)=>out+=path(line(a),cols[[2,0,1][j]],1.1,'',.62))
   out+=path(line(avg),cols[3],2.8)+path('M'+L+' '+y(start<90?225:250)+(start<90?'H'+x(90)+'V'+y(250):'')+'H'+R,'var(--set)',1.5,'5 5')
   if(start<90&&!small&&!ember){
    out+=text(x(90)-7,y(250)-9,'250°','var(--set)')
   }
  }
  if(!pit){
   if(include)out+=path('M'+L+' '+y(include)+'H'+R,ember?cols[n-1]:cols[state.pick],1.5,'4 5')
   for(const i of subset){
    const active=state.pick<0||state.pick===i
    if(ember)out+='<path d="'+line(temps[i])+'L'+R+' '+end+'H'+L+'Z" fill="'+cols[i]+'" opacity=".09"/>'
    out+=path(line(temps[i]),cols[i],active?2.5:1.4,'',active?1:.3)
   }
  }
 }
 let prev=-100
 for(const i of [3,0,1,2]){
  const cy=maps[panel(i)](readings[i][120])
  out+='<circle cx="'+R+'" cy="'+cy+'" fill="'+cols[i]+'" r="3.2"/>'
  if(!small){
   const yy=Math.max(prev+17,cy)
   out+=path('M'+R+' '+cy+'L'+(R+9)+' '+yy,cols[i],1,'',.6)+text(R+13,yy+4,['P1','P2','GRILL','AVG'][i],cols[i],'start')
   prev=yy
  }
 }
 if(window.flightOverlay)out+=window.flightOverlay(L,R,H,x,start,maps)
 svg.innerHTML=out+'<g id="cursor"></g>'
 scrub=px=>{
  const i=px===null?120:Math.round(start+state.range*Math.max(0,Math.min(1,(px-L)/(R-L))))
  get('#cursor').innerHTML=px===null?'':path('M'+x(i)+' 10V'+H,'var(--muted)',1,'3 3')+readings.map((a,j)=>'<circle cx="'+x(i)+'" cy="'+maps[panel(j)](a[i])+'" r="4" fill="'+cols[j]+'" stroke="var(--bg)"/>').join('')
  get('.sample').innerHTML=time(i)+' '+readings.map((a,j)=>'<span style="color:'+cols[j]+'">'+labels[j]+' '+a[i].toFixed(j===3?1:0)+'°</span>').join('')+'<span>Set '+(i<90?225:250)+'°</span>'
 }
 scrub(null)
}
function render(){
 app.className=state.design
 frame.classList.toggle('mobile',state.phone)
 get('#phone').setAttribute('aria-pressed',state.phone)
 all('[data-design]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.design===state.design))
 all('[data-time]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.time===state.range))
 if(window.flightRail)window.flightRail();else rail()
 chart()
}
function route(){
 const [name,size]=location.hash.slice(1).split('/')
 if(all('[data-design]').some(b=>b.dataset.design===name))state.design=name
 state.phone=size==='phone'
 render()
}
const dialog=get('dialog'),field=get('input')
let editing
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 const d=b.dataset
 if(d.design||b.id==='phone'){
  location.hash=(d.design||state.design)+((b.id==='phone'?!state.phone:state.phone)?'/phone':'')
  return
 }
 if('pick' in d)state.pick=state.pick===+d.pick?-1:+d.pick
 else if(d.time)state.range=+d.time
 else if(b.id==='cancel'){dialog.close();return}
 else if('goal' in d||b.id==='timer'){
  if(b.id==='timer'&&state.end){state.end=0;tick();return}
  editing=b.id==='timer'?-1:+d.goal
  get('#field').textContent=editing===-1?'Timer · minutes':names[editing]+' target · °F'
  field.value=state.targets[editing]||15
  dialog.showModal();field.select();return
 }else return
 render()
})
get('form').onsubmit=e=>{
 e.preventDefault()
 if(editing===-1)state.end=Date.now()+field.valueAsNumber*60000
 else {state.targets[editing]=field.valueAsNumber;state.pick=editing}
 dialog.close();tick();render()
}
function tick(){
 const sec=Math.max(0,Math.ceil((state.end-Date.now())/1000))
 const label=state.end?(sec?Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')+' ×':'Done ×'):'＋ Timer'
 if(get('#timer').textContent!==label)get('#timer').textContent=label
}
svg.onpointermove=e=>scrub?.(e.clientX-svg.getBoundingClientRect().left)
svg.onpointerleave=()=>scrub?.(null)
window.onhashchange=route
route()
new ResizeObserver(chart).observe(svg)
setInterval(tick,1000)
