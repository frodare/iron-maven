// All instruments share the same synthetic readings and range controls as the original studies.
const polar=(angle,r)=>[100+Math.sin(angle*Math.PI/180)*r,100-Math.cos(angle*Math.PI/180)*r].map(n=>+n.toFixed(2))
const arc=(from,to,r)=>'M'+polar(from,r)+'A'+r+','+r+' 0 '+(to-from>180?1:0)+' 1 '+polar(to,r)
const radial=(angle,r1,r2)=>'M'+polar(angle,r1)+'L'+polar(angle,r2)
const tickMarks=(a,b,r,n,major,lit=1,dim='var(--edge)')=>{
 let d=''
 for(let j=0;j<=n;j++)d+=path(radial(a+(b-a)*j/n,r,r-(j%major?5:11)),j/n<=lit?'var(--tone)':dim,j%major?1.2:2)
 return d
}
const blip=(p,size=3,fill='var(--tone)')=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+size+'" fill="'+fill+'"/>'
const dialSVG=(body,view='0 0 200 172')=>'<svg class="face" viewBox="'+view+'" aria-hidden="true">'+body+'</svg>'
function targetMark(angle,r){
 return '<path transform="rotate('+angle+' 100 100)" fill="var(--set)" d="M95 '+(100-r)+'h10l-5 8Z"/>'
}
function gauge(f,i,target,value){
 let d='',a=-120,b=120,t=a+(b-a)*f
 if(state.design==='hud'){
  a=-105;b=105;t=a+(b-a)*f
  d+=path(arc(a,b,90),'var(--tone)',.85,'',.52)+tickMarks(a,b,86,42,7,f)
  d+=path(arc(a,t,72),'var(--tone)',2.5)+path(arc(t,b,72),'var(--tone)',1,'2 4',.5)
  d+=path('M3 93h33l7 7h10m94 0h10l7-7h33M8 99h18m148 0h18M94 2l6 6 6-6','var(--tone)',1.6)
  d+=targetMark(b,95)+blip(polar(t,72),3.5,'var(--ink)')
  return dialSVG(d,'0 0 200 149')
 }
 if(state.design==='analog'){
  const max=i===3?350:200,at=n=>-115+230*n/max
  const scale=Math.max(max,Math.ceil(target/50)*50)
  const position=n=>at(n*max/scale)
  d+='<circle cx="100" cy="100" r="95" fill="#0a0e17" stroke="#44404a" stroke-width="2"/>'
  d+=path(arc(-115,115,88),'var(--muted)',1)+tickMarks(-115,115,88,scale/10,5)
  for(let n=0;n<=scale;n+=50){
   const [x,y]=polar(position(n),66)
   d+='<text x="'+x+'" y="'+(y+4)+'" fill="var(--ink)" font-size="12" text-anchor="middle">'+n+'</text>'
  }
  d+=path(arc(-115,position(value),92),'var(--tone)',3)+targetMark(position(target),98)
  d+='<path fill="var(--tone)" transform="rotate('+position(value)+' 100 100)" d="M99 19h2l3 86h-8Z"/>'
  d+=blip([100,100],8,'#383f50')+blip([100,100],4,'var(--tone)')
  return dialSVG(d,'0 0 200 200')
 }
 if(state.design==='focus'){
  a=-144;b=144;t=a+288*f
  d+=tickMarks(a,b,96,72,9,f)+path(arc(a,b,80),'var(--edge)',7)+path(arc(a,t,80),'var(--tone)',7)
  d+=path(arc(a,b,72),'var(--tone)',.8,'',.4)+targetMark(b,98)+blip(polar(t,80),3.5,'white')
  return dialSVG(d,'0 0 200 190')
 }
 d+=path(arc(a,b,88),'var(--edge)',10)+path(arc(a,t,88),'var(--tone)',10)
 d+=tickMarks(a,b,77,48,6,f)+path(arc(a,b,98),'var(--tone)',.9,'',.45)
 d+=path(radial(t,80,98),'white',2.6)+targetMark(b,98)
 return dialSVG(d,'0 0 200 160')
}
function orbit(){
 let d=tickMarks(-146,146,99,72,9,1)
 const selected=state.pick<0?3:state.pick
 ;[3,0,1,2].forEach((i,k)=>{
  const r=82-11*k
  const f=Math.min(1,readings[i][120]/(i===3?250:state.targets[i]))
  const end=-146+292*f
  d+=path(arc(-146,146,r),'var(--edge)',7)+path(arc(-146,end,r),cols[i],selected===i?8:5,'',selected===i?1:.78)
  d+=blip(polar(end,r),3.1,cols[i])+blip(polar(146,r),1.6,'var(--set)')
 })
 const v=readings[selected][120].toFixed(selected===3?1:0)
 return '<div class="orbitCore" style="--tone:'+cols[selected]+'">'+dialSVG(d,'0 0 200 190')+'<div><small>'+labels[selected]+'</small><strong>'+v+'°</strong><small>of '+(selected===3?250:state.targets[selected])+'°</small></div></div>'
}
window.flightRail=function(){
 const focus=state.design==='focus',ring=state.design==='orbit'
 const selected=state.pick===-1?3:state.pick
 const order=focus?[selected,...[3,0,1,2].filter(i=>i!==selected)]:[3,0,1,2]
 get('aside').innerHTML=(ring?orbit():'')+order.map((i,index)=>{
  const pit=i===3,t=pit?250:state.targets[i],v=readings[i][120].toFixed(pit?1:0)
  const f=Math.min(1,v/t),title=pit?'Grill average':labels[i]
  const head='<button data-pick="'+i+'" aria-pressed="'+(selected===i)+'">'+title+'</button>'+(pit?'':'<small>'+names[i]+'</small>')+(i<2?'<span class="battery"><i style="--level:'+(i?74:88)+'%"></i>'+(i?74:88)+'%</span>':'')
  const sensors=zones[i]?'<div class="sensors">'+zones[i].map((n,k)=>'<span><small>'+(pit?['Grill','P1','P2'][k]:'S'+(k+1))+'</small>'+n+'°</span>').join('')+'</div>':''
  const set=pit?'<span class="set" aria-label="Grill setpoint">'+reticle+t+'°</span>':'<button class="set" aria-label="Edit '+names[i]+' target" data-goal="'+i+'">'+reticle+t+'°</button>'
  const value='<button class="big" data-pick="'+i+'" aria-label="Focus '+title+'">'+v+'°</button>'
  const compact=ring||(focus&&index>0)
  const dial=compact?'':gauge(f,i,t,v)
  return '<article class="'+(compact?'compact ':'')+(state.pick===i?'selected':'')+'" style="--tone:'+cols[i]+';--level:'+f*100+'%"><div class="head">'+head+'</div><div class="instrument">'+dial+value+set+'</div>'+sensors+(compact?'<div class="strip"></div>':'')+'</article>'
 }).join('')
}
window.flightOverlay=function(L,R,H,x,start,maps){
 if(state.design!=='hud')return ''
 let d=''
 for(const [p,dir] of [[L,1],[R,-1]]){
  d+=path('M'+p+' 32V14h'+dir*13+'M'+p+' '+(H-18)+'V'+H+'h'+dir*13,'var(--accent)',1.5)
  for(let j=1;j<40;j++){
   const y=14+(H-14)*j/40
   d+=path('M'+p+' '+y+'h'+dir*(j%5?3:8),'var(--muted)',1,'',.6)
  }
 }
 if(start<90){
  const u=x(90),v=maps[0](250)
  d+=path('M'+u+' '+(v+12)+'V'+H,'var(--set)',.9,'2 6',.5)
  d+='<circle cx="'+u+'" cy="'+v+'" r="8" stroke="var(--set)" fill="none"/>'
  d+=path('M'+(u-12)+' '+v+'h7m10 0h7M'+u+' '+(v-12)+'v7m0 10v7','var(--set)',1.2)
 }
 return d
}
