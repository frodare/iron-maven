// All instruments use the same sample stream and editable targets as the chart.
const goal=i=>i===3?250:state.targets[i]
const now=i=>readings[i][duration]
const change=i=>now(i)-readings[i][duration-15]
const degrees=n=>Number(n.toFixed(1))+'°'
const signed=n=>(n>0?'+':'')+degrees(n)
const title=i=>i===3?'Pit avg':labels[i]
function targetButton(i){
 const tag=i===3?'span':'button'
 return '<'+tag+' class="set" '+(i===3?'':'data-goal="'+i+'"')+' aria-label="'+(i===3?'Setpoint':'Edit '+title(i)+' target')+' '+goal(i)+' degrees">'+reticle+degrees(goal(i))+'</'+tag+'>'
}
function header(i){
 return '<div class="head"><button data-pick="'+i+'">'+title(i)+'</button>'+(i===3?'':('<small>'+names[i]+'</small>'))+(i<2?'<span class="battery"><i style="--level:'+(i?74:88)+'%"></i>'+(i?74:88)+'%</span>':'')+'</div>'
}
function sensors(i){
 const values=zones[i]||[Math.min(...temps[i]),Math.max(...temps[i])]
 return '<div class="sensors">'+values.map((v,j)=>'<span><small>'+(i===3?['Grill','P1','P2'][j]:i===2?['Cook low','Cook high'][j]:'S'+(j+1))+'</small>'+degrees(v)+'</span>').join('')+'</div>'
}
function svgBox(w,h,body,label){
 return '<svg class="gauge" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+label+'"><title>'+label+'</title>'+body+'</svg>'
}
function dot([x,y],r,c){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'}
function dialFace(i,needle){
 const t=goal(i),v=now(i),old=v-change(i)
 const low=needle||i===3?Math.floor(Math.min(v,t,old)/50)*50:Math.floor(Math.min(readings[i][0],t,v,old))
 const high=needle||i===3?Math.ceil((Math.max(v,t,old)+5)/50)*50:Math.max(t,v,old)
 const angle=n=>Math.PI*(1+(n-low)/(high-low||1))
 const point=(n,r)=>[100+r*Math.cos(angle(n)),97+r*Math.sin(angle(n))]
 const arc=(n,r)=>'M'+point(low,r)+'A'+r+' '+r+' 0 0 1 '+point(n,r)
 const line=(n,a,b,c,w)=>path('M'+point(n,a)+'L'+point(n,b),c,w)
 let out=path(arc(high,86),'var(--edge)',needle?3:10)
 if(needle){
  const major=(high-low)/5
  for(let n=low;n<=high;n+=major/2){
   const labelled=(n-low)%major===0
   out+=line(n,86,labelled?76:82,'var(--muted)',1)
   if(labelled){
    const [x,y]=point(n,65)
    out+=text(x,y+3,n,'var(--muted)','middle')
   }
  }
  out+=line(v,0,55,'var(--tone)',2.8)+line(v,74,86,'var(--tone)',3)+dot([100,97],4,'var(--tone)')
 }else{
  out+=path(arc(v,86),'var(--tone)',10)
  out+=text(1,113,degrees(low),'var(--muted)','start')+text(199,113,degrees(high),'var(--muted)','end')
 }
 out+=line(t,79,96,'var(--set)',3)+dot(point(old,86),4,'var(--bg)')+dot(point(old,86),2.5,'white')
 return svgBox(200,needle?105:118,out,'Scale '+degrees(low)+' to '+degrees(high)+'. White dot 15 min ago '+degrees(old)+'. Gold target '+degrees(t))
}
function metrics(i){
 const delta=change(i),gap=goal(i)-now(i)
 const estimate=gap<=0?'Reached':delta<=0?'No rise':'~'+Math.ceil(15*gap/delta)+'m'
 return '<div class="metrics"><span>15m <b>'+signed(delta)+'</b></span>'+(i===3?'<span>Span <b>'+degrees(Math.max(...air)-Math.min(...air))+'</b></span>':'<span title="Linear estimate from the last 15 minutes">ETA <b>'+estimate+'</b></span>')+'</div>'
}
function spread(i){
 const values=zones[i]||[now(i)],t=goal(i)
 const lo=Math.floor((Math.min(...values,t)-1)/5)*5,hi=Math.ceil((Math.max(...values,t)+1)/5)*5
 const x=v=>16+180*(v-lo)/(hi-lo)
 let out=path('M16 18H196','var(--edge)',3)+path('M'+x(t)+' 4V27','var(--set)',2)
 const min=Math.min(...values),max=Math.max(...values)
 out+=path('M'+x(min)+' 18H'+x(max),'var(--tone)',3)
 const stack={}
 for(const v of values){
  const y=18-8*(stack[v]||0)
  stack[v]=(stack[v]||0)+1
  out+=dot([x(v),y],4.5,'var(--bg)')+dot([x(v),y],3.3,'var(--tone)')
 }
 return svgBox(212,45,out+text(16,40,degrees(lo),'var(--muted)','middle')+text(196,40,degrees(hi),'var(--muted)','middle'),'Dots show individual sensors. Gold line shows target.')
}
function reading(i){
 return '<button class="value" data-pick="'+i+'" aria-label="Focus '+title(i)+' '+degrees(now(i))+'">'+degrees(now(i))+'</button>'
}
const offsetScale=()=>Math.max(25,...readings.map((_,k)=>Math.ceil(Math.abs(now(k)-goal(k))/5)*5))
function marginRow(i){
 const gap=now(i)-goal(i),max=offsetScale()
 const x=v=>110+105*v/max
 const bar=path('M5 10H215','var(--edge)',2)+path('M110 10H'+x(gap),'var(--tone)',5)+path('M110 1V19','var(--set)',2)+dot([x(gap),10],4,'var(--tone)')
 return header(i)+reading(i)+targetButton(i)+'<div class="gap">'+svgBox(220,21,bar,'Target at center, scale plus or minus '+max+' degrees')+'<b>'+signed(gap)+'</b></div>'+metrics(i)+sensors(i)
}
function instrument(i,hero){
 const mode=state.design
 if(mode==='margin')return marginRow(i)
 const needle=mode==='needle',arc=mode==='sweep'||hero
 const numbers='<div class="reading">'+reading(i)+targetButton(i)+'</div>'
 return header(i)+(arc?'<div class="arch">'+dialFace(i,false)+numbers+'</div>':(needle?dialFace(i,true):'')+numbers)+(mode==='spread'?spread(i):'')+metrics(i)+sensors(i)
}
window.flightRail=()=>{
 const mode=state.design,top=state.pick<0?3:state.pick
 const order=mode==='pilot'?[top,...[3,0,1,2].filter(i=>i!==top)]:[3,0,1,2]
 const key=mode==='margin'?'Offset ±'+offsetScale()+'° · 0° at center':mode==='spread'?'Dots = sensors':'White dot = 15m ago'
 get('aside').innerHTML=order.map((i,k)=>'<article style="--tone:'+cols[i]+'" class="'+(state.pick===i?'selected ':'')+(mode==='pilot'&&!k?'hero':'')+'">'+instrument(i,mode==='pilot'&&!k)+'</article>').join('')
 get('.key').innerHTML='<span>'+key+'</span><span>Gold = target</span><span>ETA based on 15m trend</span>'
}
