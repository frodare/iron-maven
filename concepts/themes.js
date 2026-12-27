const finishes=[
 ['Afterglow','Neon curves','#42ffb4','#ff628c','#bc98ff','#41e5ff','#ffc160'],
 ['Foundry','Stepped traces','#ffe358','#5ce1f5','#c896ff','#ff783d','#ffbe65'],
 ['Vector','Sample points','#47dfff','#ff79b6','#ffa861','#c3ff53','#ffe38b'],
 ['Prism','Luminous ribbons','#55ffc5','#ffad58','#ff649b','#bb93ff','#ffca75'],
 ['Pulse','Dotted trails','#54f4ff','#b59cff','#ffe56b','#ff5484','#ffbb65'],
 ['Carbon','Shaded curves','#a0f76b','#ff875f','#d7a5ff','#5cafff','#ffcf76']
]
const finish=Number(new URLSearchParams(location.search).get('theme'))
const theme=finishes[finish-1]
const inks=theme?.slice(2)
const airInk=inks?.[3]||'#43d9ff'
const setInk=inks?.[4]||'#ffc05c'
function finishScreen(main,page){
 const root=document.body
 root.dataset.finish=finish
 root.style.setProperty('--ice',airInk)
 root.style.setProperty('--gold',setInk)
 if(page==='grill'){
  const original=['#36f5b5','#ff759c','#b293ff','#43d9ff']
  original.forEach((color,i)=>{
   for(const attr of ['stroke','fill','color']){
    main.querySelectorAll('#front ['+attr+'="'+color+'"]').forEach(el=>el.setAttribute(attr,inks[i]))
   }
  })
 }
}
function tracePoint(c,x,y,end){
 if(!theme || x===0){c.lastValue=y;c.lineTo(x,y);return}
 if(finish===2){
  if(x%11===0||x===end){c.lineTo(x,c.lastValue);c.lineTo(x,y);c.lastValue=y}
 }else if(finish===3){
  if(x%24===0||x===end)c.lineTo(x,y)
 }else c.lineTo(x,y)
}
function paintTrace(c,color,dpr,end,h,points,primary){
 if(!theme){c.stroke();return}
 c.save()
 c.lineCap='round'
 c.lineJoin='round'
 c.shadowBlur=0
 const width=c.lineWidth
 if(finish===6){
  const wash=c.createLinearGradient(0,Math.min(...points.map(p=>p[1])),0,h-31)
  wash.addColorStop(0,color+(primary?'49':'29'))
  wash.addColorStop(.75,color+'05')
  wash.addColorStop(1,color+'00')
  c.save()
  c.fillStyle=wash
  c.beginPath()
  points.forEach(([x,y])=>c.lineTo(x,y))
  c.lineTo(end,h-31);c.lineTo(0,h-31);c.fill()
  c.restore()
  c.beginPath();points.forEach(([x,y])=>c.lineTo(x,y))
 }
 if(finish===4){
  c.save()
  c.lineWidth=width*3.2;c.globalAlpha*=.24;c.stroke()
  c.restore()
 }
 if(finish===5)c.setLineDash([.25,5])
 c.shadowBlur=[10,3,4,9,6,4][finish-1]*dpr
 c.shadowColor=color+'99'
 c.lineWidth=width*[1.07,.85,.68,1.4,1.32,1][finish-1]
 c.stroke()
 if(finish===4){
  c.shadowBlur=0;c.lineWidth=.85;c.strokeStyle='#ffffffc0';c.stroke()
 }
 if(finish===3){
  c.fillStyle='#111';c.lineWidth=1.7
  for(const [x,y] of points)if(x%48===0&&x<end-8){
   c.beginPath();c.arc(x,y,2.7,0,2*Math.PI);c.fill();c.stroke()
  }
 }
 c.restore()
}
if(theme&&parent!==window)parent.postMessage({screen:location.pathname.split('/').pop(),anchor:location.hash},'*')
