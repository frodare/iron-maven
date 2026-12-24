'use strict'
function decode(id,v){
  if(id===0x2a6e && v.byteLength===2){
    const n=v.getInt16(0,true)
    return n>=-27315 ? n/100 : null
  }
  if((id===0x2a1c || id===0x2a1e) && v.byteLength>=5){
    const flags=v.getUint8(0)
    if(flags>7 || v.byteLength!==5+((flags&2)?7:0)+((flags&4)?1:0)) return null
    const n=v.getInt32(1,true)<<8>>8
    if(n>=8388606 || n<=-8388606) return null
    const t=n*10**v.getInt8(4)
    return flags&1 ? (t-32)*5/9 : t
  }
  return null
}
if(typeof module!=='undefined') module.exports=decode
else {
 const el=id=>document.getElementById(id)
 const button=el('connect'), status=el('status'), extra=el('extra')
 const channels=new Map(), lines=[]
 let device, generation=0, fahrenheit=true
 function log(s){
   lines.unshift(new Date().toLocaleTimeString()+'  '+s)
   lines.length=Math.min(lines.length,60)
   el('log').textContent=lines.join('\n')
 }
 function render(){
   const data=[...channels.values()]
   document.querySelectorAll('article').forEach((card,i)=>{
     const sample=data[i], age=sample && Math.floor((Date.now()-sample.time)/1000)
     const fresh=sample && age<30
     card.querySelector('output').textContent=fresh ?
       (fahrenheit?sample.t*1.8+32:sample.t).toFixed(1)+(fahrenheit?'°F':'°C') : '—'
     card.querySelector('span').textContent=sample ?
       (fresh?'Updated ':'Stale · ')+age+'s ago' : 'Waiting for data'
   })
 }
 setInterval(render,1000)
 el('unit').onclick=()=>{fahrenheit=!fahrenheit;render()}
 function reset(message){
   generation++
   const old=device
   device=null
   old?.gatt.disconnect()
   channels.clear();render()
   el('streams').replaceChildren()
   button.disabled=extra.disabled=false
   button.textContent='Choose P2'
   status.textContent=message
 }
 async function attach(c,token,service){
   const id=[0x2a6e,0x2a1c,0x2a1e].find(n=>BluetoothUUID.getCharacteristic(n)===c.uuid)
   const props=c.properties
   log(service+' / '+c.uuid)
   function receive(v){
     if(token!==generation)return
     const t=id && decode(id,v)
     if(t==null || t< -273.15 || t>1000){
       log(c.uuid+'  '+Array.from(new Uint8Array(v.buffer,v.byteOffset,Math.min(64,v.byteLength)),n=>n.toString(16).padStart(2,'0')).join(' '))
       return
     }
     if(!channels.has(c) && channels.size>=2)return
     channels.set(c,{t,time:Date.now()})
     status.textContent='Connected · '+channels.size+' temperature channel(s) detected'
     render()
   }
   async function listen(){
     c.addEventListener('characteristicvaluechanged',e=>receive(e.target.value))
     await c.startNotifications()
   }
   if(!id){
     if(props.notify || props.indicate){
       const b=document.createElement('button')
       b.textContent='Listen to '+c.uuid.slice(0,8)
       b.onclick=async()=>{b.disabled=true;try{await listen()}catch(e){log(e.message);b.disabled=false}}
       el('streams').append(b)
     }
     return
   }
   if(props.notify || props.indicate){
     try{await listen();return}catch(e){log(e.message)}
   }
   if(props.read){
     async function poll(){
     while(token===generation){
       try{receive(await c.readValue())}catch(e){log(e.message);break}
       await new Promise(resolve=>setTimeout(resolve,5000))
     }
     }
     void poll()
   }
 }
 button.onclick=async()=>{
   if(device){reset('Disconnected');return}
   const token=++generation
   button.disabled=extra.disabled=true
   try{
     const services=extra.value.trim().split(/[\s,]+/).filter(Boolean).map(s=>
       /^[0-9a-f]{4,8}$/i.test(s)?parseInt(s,16):s.toLowerCase())
     const d=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:[0x1809,0x181a,...services]})
     device=d
     status.textContent='Connecting…'
     d.addEventListener('gattserverdisconnected',()=>{if(token===generation)reset('Connection lost')},{once:true})
     const server=await d.gatt.connect()
     if(token!==generation)return
     button.disabled=false;button.textContent='Disconnect'
     status.textContent='Connected · waiting for temperature data'
     const list=await server.getPrimaryServices()
     for(const s of list){
       for(const c of await s.getCharacteristics()){
         if(token!==generation)return
         await attach(c,token,s.uuid)
       }
     }
   }catch(e){
     if(token!==generation)return
     log(e.message)
     reset(device?'Could not access services · check service UUIDs and range':'No device selected · check Bluetooth and range')
   }
 }
 if(!navigator.bluetooth){button.disabled=true;status.textContent='Web Bluetooth unavailable · open in Chrome on Mac'}
 if(location.protocol==='https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(e=>log(e.message))
}
