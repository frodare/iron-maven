'use strict'
// Each row contains time, food, ambient, food target, then sensors or pit setpoint.
function cookFixture(end){
 const rows=[0,1,2].map(k=>Array.from({length:241},(_,n)=>{
  const t=n/2,v=[152,144,138][k]-90*(1-t/120)**[1.52,1.28,1.16][k]
  const air=[242,254,247][k]+Math.min(0,Math.max(-25,(t-99)*3))+6*Math.sin((t-120)*.51)+2*Math.sin((t-120)*(.45+k*.02))-14*Math.exp(-((t-90)**2)/7)
  return [end+(t-120)*60000,v,air,k===2?160:165,...(k===2?[t<90?225:250]:(k?[0,1,3,6,9]:[3,1,0,3,7]).map(x=>v+x))]
 }))
 return {rows,unit:'F',base:82,battery:[88,74],pellets:66,online:[true,true,true]}
}
// Both providers publish the same normalized snapshot. Only the native
// provider is allowed to submit a command outside the app.
class CookSimulator {
 constructor(publish){
  this.publish=publish
  this.generation=0
  this.speed=30
  this.paused=false
  this.reset(true)
 }
 reset(seeded=false){
  this.end=Date.now()
  this.generation++
  this.snapshot=cookFixture(this.end)
  this.smoke=false
  this.resumeTarget=null
  this.cooling=false
  this.elapsed=seeded?120:0
  this.goals=[165,165,160,seeded?250:225]
  this.versions=[0,0,0,0]
  this.paused=false
  if(!seeded){
   this.snapshot.rows=[[],[],[]]
   this.record([48,44,47],70)
  }
  this.emit()
 }
 record(food,pit){
  const t=this.elapsed
  for(let i=0;i<3;i++){
   const air=pit+[ -5+Math.sin(t*.31),7+Math.sin(t*.4),0 ][i]
   const offsets=i===0?[3,1,0,3,7]:[0,1,3,6,9]
   const extra=i===2?[this.goals[3]]:offsets.map((n,j)=>food[i]+n*Math.min(1,t/15)*(1+.1*Math.sin(t*.2+j)))
   const row=[this.end,food[i],air,this.goals[i],...extra]
   const history=this.snapshot.rows[i]
   history.push(row)
   if(history.length>3000)history.shift()
  }
  this.snapshot.pellets=Math.max(0,Math.round(96-t*.25))
  this.snapshot.battery=[88,74].map(n=>Math.min(100,n+Math.round((120-t)/15)))
 }
 advance(){
  if(this.paused)return
  // Samples stay within the 35-second freshness window at every speed.
  for(let left=this.speed;left>0;left-=30){
   const dt=Math.min(left,30)/60
   this.elapsed+=dt;this.end+=dt*60000
   const last=this.snapshot.rows.map(a=>a.at(-1))
   const chamber=last[2][2]
   const aim=this.cooling?70:this.goals[3]+13*Math.sin(this.elapsed*.51)
   const pit=chamber+(aim-chamber)*(1-Math.exp(-dt/2.8))
   const food=last.map((r,i)=>r[1]+(pit-r[1])*(1-Math.exp(-dt/[145,182,210][i])))
   this.record(food,pit)
  }
  if(this.elapsed>=384)this.paused=true
  this.emit()
 }
 setTarget(i,value,revision){
  const c=this.snapshot.controls[i]
  if(!c||c.revision!==revision||!Number.isInteger(value)||value<c.min||value>c.max||(value-c.min)%c.step)return
  if(i===3&&value>225)this.smoke=false
  this.goals[i]=value
  this.versions[i]++
  this.snapshot.rows[Math.min(i,2)].at(-1)[i===3?4:3]=value
  this.emit()
 }
 setMode(action,revision){
  const modes=this.snapshot.controls.modes
  if(modes.revision!==revision||![modes.smokeAction,modes.warmAction,modes.shutdown?'shutdown':null].includes(action))return
  if(action==='smoke'||action==='stopSmoke')this.smoke=action==='smoke'
  else{
   this.smoke=false
   if(action==='warm'){this.resumeTarget=this.goals[3];this.goals[3]=165}
   if(action==='resume'){this.goals[3]=this.resumeTarget;this.resumeTarget=null}
   if(action==='shutdown'){this.cooling=true;this.goals[3]=null;this.resumeTarget=null}
   this.snapshot.rows[2].at(-1)[4]=this.goals[3]
  }
  this.versions[3]++
  this.emit()
 }
 togglePause(){
  if(this.elapsed>=384)return
  this.paused=!this.paused
  this.emit()
 }
 setSpeed(speed){
  if(![1,10,30,60].includes(speed))return
  this.speed=speed
  this.emit()
 }
 frame(since,generation){
  let snapshot=this.snapshot
  if(generation===this.generation){
   const rows=snapshot.rows.map(history=>{
    let first=history.length-1
    while(first>0&&history[first-1][0]>since)first--
    return history.slice(first)
   })
   snapshot={...snapshot,rows}
  }
  return {snapshot,end:this.end,elapsed:this.elapsed,speed:this.speed,paused:this.paused,
   cooling:this.cooling,generation:this.generation}
 }
 emit(){
  const controls={}
  for(const i of [0,1,2,3]){
   const grill=i===3
   controls[i]={revision:'demo-'+i+'-'+this.versions[i],min:grill?165:32,max:grill?500:212,step:grill?5:1,
    label:grill?'Simulated grill':'Simulated probe',unit:'F',value:this.goals[i]}
  }
  const warm=this.resumeTarget!==null,inRange=this.goals[3]>=165&&this.goals[3]<=225
  const state=this.cooling?(this.snapshot.rows[2].at(-1)[2]<80?9:8):6
  controls.modes={state,smoke:this.smoke,warm,supported:true,inRange,unit:'F',revision:controls[3].revision,
   smokeAction:this.smoke?'stopSmoke':inRange&&!warm?'smoke':'',
   warmAction:this.cooling?'':warm?'resume':'warm',shutdown:!this.cooling}
  if(this.cooling||warm)controls[3]={reason:this.cooling?'Restart the demo to cook again.':'Turn off Keep Warm to change the set temperature.'}
  this.snapshot.controls=controls
  this.publish?.(this.frame())
 }
}
