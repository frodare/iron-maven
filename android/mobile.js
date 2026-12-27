function grillName(){
 return demo?'Ironwood 885':data.controls?.grillName||'Traeger'
}
window.webkit={messageHandlers:{sweep:{postMessage:message=>SweepNative.action(message)}}}
document.addEventListener('DOMContentLoaded',()=>{
 window.androidBack=()=>{
   const dialog=document.querySelector('dialog[open]')
   if(dialog)dialog.close()
   else if(full)leave(false)
   else if(selected!==null)leave(true)
   else if(demo&&!serviceDemo)SweepNative.action('endDemo')
   else SweepNative.action('background')
 }
 $('#simulation [data-close]').classList.add('cookPrimary')
 if(serviceDemo){
  const footer=$('footer')
  footer.classList.add('demoFooter')
  const summary=document.createElement('span')
  summary.className='demoSummary'
  summary.append($('#mode'),$('#elapsed'))
  footer.prepend(summary)
  $('#simulation #progress').after($('#base'),$('#fuel'))
  const controls=$('#connect')
  controls.classList.add('moreControls')
  controls.textContent='⋯'
  controls.setAttribute('aria-label','Demo controls')
  controls.setAttribute('aria-haspopup','dialog')
  controls.setAttribute('aria-controls','simulation')
  $('#returnLive').textContent='End demo'
 }
 SweepNative.action('ready')
})

// Android uses one dialog for all device targets. The local-only desktop form isn't used.
document.addEventListener('DOMContentLoaded',()=>{
 const form=$('#edit')
 $('#targetLabel').remove()
 form.querySelector('.apply').remove()
 form.querySelector('small').remove()
 const dashRender=render,reported=live
 const quick=document.createElement('dialog')
 quick.id='quickTarget'
 quick.setAttribute('aria-labelledby','targetCaption')
 quick.innerHTML=`
  <h3 id="targetCaption"></h3>
  <button type="button" data-close aria-label="Close"><svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
  <div class="targetLine">
    <input type="number" id="targetValue" aria-labelledby="targetCaption" aria-describedby="targetHint" inputmode="numeric" enterkeyhint="done" required autocomplete="off">
    <button type="button" id="setNow">Set</button>
  </div>
  <small id="targetHint" role="status"></small>`
 document.body.append(quick)
 const input=$('#targetValue'),set=$('#setNow'),caption=$('#targetCaption'),hint=$('#targetHint')
 const status=document.createElement('div')
 status.id='operation'
 status.setAttribute('role','status')
 status.hidden=true
 $('#app').append(status)
 const names=['P1','P2','Wired probe','Grill']
 const requests=new Map()
 let revision=null,editing=null,feedback
 quick.onclose=()=>{if(!quick.open)editing=null}
 function editTarget(channel){
  editing=channel
  revision=null
  sync()
  quick.showModal()
  if(!input.disabled){input.focus();input.select()}
 }
 $('aside').addEventListener('click',e=>{
  const marker=e.target.closest('.set')
  if(!marker)return
  e.preventDefault();e.stopPropagation()
  editTarget(Number(marker.closest('[data-id]').dataset.id))
 })
 $('#focus').addEventListener('click',e=>{
  if(e.target.closest('.set'))editTarget(selected)
 })
 const pending=i=>{
   const c=data.controls?.[i]
   if(!valid(c?.pending))return null
   if(c.unit===data.unit)return c.pending
   if(data.unit==='F'&&c.unit==='C')return c.pending*1.8+32
   if(data.unit==='C'&&c.unit==='F')return (c.pending-32)/1.8
   return null
 }
 // Keep the optimistic value out of the history and the underlying sample.
 live=i=>{
   const r=reported(i),value=pending(i)
   if(!r||!valid(value))return r
   const copy=r.slice()
   copy[3]=value
   return copy
 }
 function validate(){
   if(input.disabled)return false
   const c=data.controls?.[editing]
   if(!c?.revision||c.revision!==revision){sync();return false}
   const range=c.min+'–'+c.max+'°'+c.unit
   const valid=input.validity.valid
   input.setAttribute('aria-invalid',String(!valid))
   hint.textContent=valid?range+(c.step>1?' · '+c.step+'° steps':''):
     input.validity.rangeOverflow||input.validity.rangeUnderflow||!input.value?'Enter '+range+'.':
     c.step>1?'Use '+c.step+'° steps from '+range+'.':'Enter a whole number from '+range+'.'
   return valid
 }
 function sync(){
   if(editing===null)return
   const c=data.controls?.[editing]
   const busy=valid(c?.pending)
   const editable=!busy&&!!c?.revision&&valid(reported(editing)?.[3])
   const key=editable?c.revision:busy?'sending':'unavailable'
   if(revision!==key){
     revision=key
     input.value=editable?c.value:busy?c.pending:''
     if(editable){input.min=c.min;input.max=c.max;input.step=c.step}
   }
   caption.textContent=(demo?'Demo · ':'')+(!demo&&editing>=2?grillName()+' · ':'')+names[editing]+(editing===3?' set temperature':editing===2?' alarm':' target')+(c?.unit?' · °'+c.unit:'')
   input.disabled=set.disabled=!editable
   if(editable)validate()
   else{
     input.removeAttribute('aria-invalid')
     hint.textContent=busy?'Sending…':c?.reason||'Waiting for a fresh reading.'
   }
 }
 render=()=>{
   dashRender()
   if(selected===null&&!full){
    const row=$('aside [data-id="3"]')
    const chamber=live(2)?.[2],pit=live(3)
    const step=data.unit==='C'?125:250
    row.innerHTML=linearGauge(chamber,pit[3],step)+`
     <div class="chamberLabel"><b>${escapeText(settings[3].name)||'Chamber'}</b>
      <span class="airAverage" aria-label="Air average ${deg(pit[1])}">${deg(pit[1])} <small>AVG</small></span>
     </div>
     <strong>${deg(chamber)}</strong>
     <span class="set">${targetIcon}${deg(pit[3])}</span>`
   }
   const waiting=[],confirmed=[]
   for(const i of [0,1,2,3]){
     const marker=$('aside [data-id="'+i+'"] .set')
     if(marker){
      marker.tabIndex=0;marker.setAttribute('role','button')
      marker.setAttribute('aria-label',i===3?'Edit grill set temperature '+marker.textContent:'Edit '+names[i]+' target '+marker.textContent)
     }
     const c=data.controls?.[i]
     if(!valid(c?.pending)){
      if(requests.has(i)){
       if(c?.value===requests.get(i))confirmed.push(names[i])
       requests.delete(i)
      }
      continue
     }
     requests.set(i,c.pending)
     waiting.push(names[i])
     const badge=$(selected===i?'#focus .set':'aside [data-id="'+i+'"] .set')
     if(badge){badge.classList.add('sending');badge.title='Waiting for device'}
   }
   if(data.controls?.modes?.pending)waiting.push('grill mode')
   const connecting=!demo&&[data.status,data.grill].some(s=>/^(signing in|connecting)/i.test(s||''))
   if(waiting.length||confirmed.length||connecting){
    clearTimeout(feedback)
    status.hidden=false
    status.className=waiting.length||connecting?'pending':'confirmed'
    status.textContent=waiting.length?'Updating '+waiting.join(', '):connecting?'Connecting…':confirmed.join(', ')+' updated'
    if(status.className==='confirmed')feedback=setTimeout(()=>status.hidden=true,1450)
   }else if(status.className==='pending'){status.hidden=true;status.className=''}
   sync()
 }
 openGauge=i=>{
   selected=i;revision=null
   $('#name').value=settings[i].name
   $('#details').checked=settings[i].details
   $('.check').hidden=true
   $('#option').textContent=i===3?'Show ambient lines':'Show internal sensors'
   $('#device').hidden=false
   render();$('#home').focus()
 }
 form.oninput=null
 form.onsubmit=e=>e.preventDefault()
 $('#name').oninput=()=>{settings[selected].name=$('#name').value.trim();render()}
 $('#details').onchange=()=>{settings[selected].details=$('#details').checked;render()}
 input.onfocus=()=>input.select()
 input.oninput=validate
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();set.click()}}
 set.onmousedown=e=>e.preventDefault()
 set.onclick=()=>{
   if(!validate()){input.focus();return}
   const channel=editing,c=data.controls[channel],target=input.valueAsNumber
   input.blur()
   quick.close()
   editing=null
   if(target===c.value)return
   if(demo){
    requests.set(channel,target)
    simulator.setTarget(channel,target,c.revision)
    return
   }
   data.controls[channel]={unit:c.unit,pending:target}
   render()
   SweepNative.setTarget(channel,target,c.revision)
 }
})


const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))
const airInk='#41e5ff'
const sensorRamp=['#589aff','#34e0ce','#ffde65','#ff8847','#ff5468']
function probeColors(values){
 const good=values.filter(valid),lo=Math.min(...good),hi=Math.max(...good)
 return values.map((v,i)=>{
  if(!valid(v))return '#839199'
  const x=hi===lo?1:4*(v-lo)/(hi-lo),j=Math.min(3,Math.floor(x))
  const rgb=sensorRamp.slice(j,j+2).map(h=>h.slice(1).match(/../g).map(pair=>parseInt(pair,16)))
  return 'rgb('+rgb[0].map((a,k)=>Math.round(a+(rgb[1][k]-a)*(x-j))).join(',')+')'
 })
}
function probeView(channel){
 const r=live(channel),values=Array.from({length:5},(_,j)=>r?.[4+j])
 const colors=probeColors(values),good=values.filter(valid)
 const low=Math.min(...good),high=Math.max(...good)
 const index=v=>valid(v)?'S'+(values.indexOf(v)+1):'—'
 const strip=values.concat(r?.[2]).map((v,j)=>`<button type="button" data-sensor="${j}" style="--ink:${colors[j]||airInk}" aria-pressed="${activeSensor===j}">${j===5?'External air':'S'+(j+1)}<b>${deg(v)}</b></button>`).join('')
 const points=[36,64,117,143,166],airX=394
 return `<div class="strip">${strip}</div><svg class="probe" viewBox="0 0 456 103" role="img" aria-label="Probe schematic. Five food sensors between the tip and safety line. Sensor numbering is illustrative. External air sensor near the ceramic handle.">
 <defs>
 <linearGradient id="heat" gradientUnits="userSpaceOnUse" x1="${points[0]}" x2="${points.at(-1)}">${colors.map((c,i)=>`<stop stop-color="${c}" offset="${(points[i]-points[0])/(points.at(-1)-points[0])}"/>`).join('')}</linearGradient>
 </defs>
 <g stroke="#d2d2d2" stroke-width="1.05" stroke-linejoin="round" fill="#121212">
  <path d="M5 53Q22 44 40 44H234L276 42H314Q337 38 349 38H431L440 34H450V72H440L431 68H349Q337 68 314 64H276L234 62H40Q22 62 5 53Z"/>
  <path d="M12 53L37 47H234V59H37Z" fill="url(#heat)" stroke="none"/>
  <path d="M314 42V64M390 38V68M403 38V68M430 38V68M441 35V71M446 35V71" fill="none"/>
  <path d="M236 53H310M373 53H431" stroke="#999999" stroke-width="1" stroke-dasharray="7 3 1 3"/>
 </g>
 <text x="350" y="60" fill="#dfdfdf" font-family="Menlo,monospace" font-size="21" text-anchor="middle">${channel+1}</text>
 <path d="M234 39V71" stroke="#ffc05c" stroke-width="2.5"/>
 <path d="M229 75L234 68L239 75Z" fill="#ffc05c"/>
 <text x="234" y="94" font-size="20" fill="#ffce7b" font-family="system-ui" text-anchor="middle">Safety line</text>
 ${[...points,airX].map((x,i)=>{
  const labelX=i===5?382:30+60*i
  const c=colors[i]||airInk
  return `<g stroke="${c}" stroke-width="1.3" fill="none">
  <path d="M${labelX} 3V10L${x} 34V43"/>
  <circle cx="${x}" cy="53" r="8" fill="#101010"/>
  <path d="M${x-10} 53h20M${x} 43v20" stroke-width="1"/>
  <circle cx="${x}" cy="53" r="3" fill="${c}"/></g>`
 }).join('')}

 </svg>
 <div class="scale">Internal heat ${deg(low)}<i></i>${deg(high)}</div>
 <div class="stats"><span>Coldest<b>${index(low)}</b></span><span>Warmest<b>${index(high)}</b></span><span>Spread<b>${deg(high-low)}</b></span></div>`
}

function linearGauge(value,goal,unit){
 const x=n=>5+40*clamp(n/unit,0,2.25)
 const ticks=Array.from({length:10},(_,j)=>
  `<path d="M${x(j*unit/4)} 15v${j%4===0?8:j%2===0?6:3}"/>`).join('')
 return `<svg class="track" viewBox="0 0 100 40" aria-hidden="true">
  <path d="M5 13H95" stroke="#464646" stroke-width="4"/>
  ${valid(value)?`<path d="M5 13H${x(value)}" stroke="var(--tone)" stroke-width="4"/>`:''}
  <g stroke="#a1a6ab" stroke-width="1.2">${ticks}</g>
  <g font-family="system-ui" font-size="14" font-weight="500" text-anchor="middle" fill="#c2c6ca">
   <text x="45" y="37">${unit}</text><text x="85" y="37">${2*unit}</text>
  </g>
  ${valid(goal)?`<g transform="translate(${x(goal)} 0)" fill="var(--set)">
   <path d="M-5 1H5L0 8Z"/><path d="M0 7V19" stroke="var(--set)" stroke-width="1.35" vector-effect="non-scaling-stroke"/>
  </g>`:''}
 </svg>`
}

const grillDrawing=wired=>`<svg id="front" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 478" role="group" aria-labelledby="grillTitle">
<title id="grillTitle">${escapeText(grillName())} · ${wired?'Wired food probe':'Estimated air temperatures'}</title>
<defs>
 <g id="pin" stroke="currentColor" fill="#101010"><circle r="18" stroke="#101010" stroke-width="3"/><circle r="15" stroke-width="3.5"/><path d="M-20 0H20M0 -20V20" stroke-width="1.7"/><circle r="5" fill="currentColor"/></g>
 <g id="wheel" fill="#121212"><circle r="32"/><circle r="23"/><circle r="6"/></g>
 <g id="leg" fill="#121212"><path d="M136 182L70 415L96 416L158 187Z"/><path d="M74 396L99 402" fill="none" stroke-width="1.3"/><circle cx="132" cy="236" r="3"/><circle cx="137" cy="219" r="3"/></g>
 <linearGradient id="pelletTone" x2="0" y2="1">
  <stop stop-color="#ffc35f"/><stop offset="1" stop-color="#9e5012"/>
 </linearGradient>
 <pattern id="pelletGrain" width="14" height="14" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">
  <path d="M3 0V14" stroke="#4b2710" stroke-opacity=".42" stroke-width="4"/>
 </pattern>
 <clipPath id="barrel"><path d="M126 28H388Q396 28 396 96V178H117V96Q117 28 126 28Z"/></clipPath>
 </defs>
<g transform="translate(140 12)" stroke="#d2d2d2" stroke-width="1.6" stroke-linejoin="round">
 <g fill="none" stroke="#929292" stroke-dasharray="7 4"><path d="M147 233L105 387H125L169 232M363 230L402 383H426L387 229"/><circle cx="406" cy="382" r="27"/><circle cx="108" cy="390" r="13"/></g>
 <path d="M124 23H390Q405 23 405 99V198Q405 231 383 237H132Q108 232 108 190V90Q108 23 124 23Z" fill="#121212"/>
 <path d="M108 112H15V126H38L108 158Z" fill="#121212"/><path d="M16 116H107M55 127H106M87 133H98V139Z" fill="none"/>
 <path d="M108 189L99 196V217M80 229L99 207L114 228" fill="none"/><path d="M77 226H118L111 277H84Z" fill="#121212"/><path d="M78 232H116M82 257H113M84 271H111"/>
 <path d="M405 102L415 85H504L500 245H404Z" fill="#121212"/><path d="M405 102H493L498 94H505M414 94H500M495 102V244" fill="none"/>
 <g id="hopper" stroke="none">
  <rect x="410" y="154" width="80" height="86" fill="#090909" stroke="#646464" stroke-width="1.5"/>
  <rect id="pelletFill" x="410" width="80" fill="url(#pelletTone)"/>
  <rect id="grain" x="410" width="80" fill="url(#pelletGrain)"/>
  <path d="M410 175.5h9M410 197h14M410 218.5h9" stroke="#fff0d2" stroke-width="2.5"/>
  <path id="level" stroke="#ffd48c" stroke-width="3"/>
 </g>
 <rect x="421" y="115" width="67" height="34" rx="3" fill="#121212"/><rect x="439" y="121" width="23" height="13" fill="#121212" stroke="#b5b5b5"/><circle cx="475" cy="128" r="6" fill="#121212"/><circle cx="431" cy="128" r="3"/><path d="M428 142H432M437 142H441M446 142H450M455 142H459M470 142H480" stroke-width="1.5"/>
 <path d="M145 22V19H161V22M350 22V19H366V22" fill="none"/>
 <path d="M110 134V77Q110 24 119 23H394Q404 23 404 79V134Z" fill="#121212"/>
 <path d="M119 26Q114 40 115 132M393 26Q398 44 397 132" fill="none" stroke="#b5b5b5"/>
 ${wired?'<rect x="117" y="28" width="279" height="150" fill="#191919" clip-path="url(#barrel)"/>':`<foreignObject x="117" y="28" width="279" height="150" clip-path="url(#barrel)" pointer-events="none">
  <canvas xmlns="http://www.w3.org/1999/xhtml" id="overlay" width="192" height="88" style="width:100%;height:100%;opacity:.93;display:block"></canvas>
 </foreignObject>`}
 <path d="M117 98H396M117 159H396" stroke="#111111" stroke-dasharray="9 5" opacity=".36"/>
 <path d="M132 145H375V152H132Z" fill="#121212" stroke-width="1.6"/><path d="M141 144V153M366 144V153" stroke="#b5b5b5" stroke-width="3"/>
 <use href="#leg"/><use href="#leg" transform="translate(513 0) scale(-1 1)"/>
 <path d="M136 181H375L395 255H116Z" fill="#121212"/>
 <path d="M137 185L120 251M374 185L391 251" stroke-width="2"/>
 <path d="M145 201H182M145 210H182M145 219H182M123 246H389" stroke="#aaaaaa" stroke-width="1.5"/>
 <path d="M223 207H290L294 226H219Z" fill="none" stroke="#aaaaaa"/>
 <path d="M70 414H97L88 423H76L74 432H63Z" fill="#121212"/>
 <use href="#wheel" transform="translate(72 435) scale(.44)"/><use href="#wheel" transform="translate(433 420)"/>
</g>
<text id="hopperPct" x="656" y="221" font-size="39" font-family="monospace" font-weight="600" fill="#ffc160" aria-label="Pellet level"></text>
${wired?`<g text-anchor="middle" font-family="monospace">
 <path d="M397 115V289" stroke="#bc98ff" stroke-width="2.3"/>
 <use href="#pin" x="397" y="115" color="#bc98ff"/>
 <text x="397" y="330" fill="#e3e3e3" font-size="31">WIRED FOOD</text>
 <text x="397" y="390" fill="#bc98ff" font-size="52" font-weight="bold" data-temp="2"></text>
</g>`:`<g class="leaders" fill="none" stroke-width="2.3">
 <path stroke="#42ffb4" d="M24 111H270L306 147H309"/><use href="#pin" x="309" y="147" color="#42ffb4"/>
 <path stroke="#41e5ff" d="M776 111H569L528 68.5H491.36"/><use href="#pin" x="491.36" y="68.5" color="#41e5ff"/>
 <path stroke="#ff628c" d="M24 330H156L315 171H379"/><use href="#pin" x="379" y="171" color="#ff628c"/>

</g>
<g font-family="Menlo,monospace" font-size="31" fill="#e3e3e3">
 <text x="24" y="47">P1 AIR</text><text x="776" y="47" text-anchor="end">CHAMBER</text>
 <text x="24" y="375">P2 AIR</text>
</g>
<g font-family="Menlo,monospace" font-weight="bold" font-size="46">
 <text x="23" y="98" fill="#42ffb4"><tspan data-temp="0">—</tspan></text><text x="778" y="98" text-anchor="end" fill="#41e5ff"><tspan data-temp="2">—</tspan></text>
 <text x="23" y="430" fill="#ff628c"><tspan data-temp="1">—</tspan></text>
</g>
<rect class="grate" x="257" y="40" width="279" height="150"/>
<g class="selectors" role="group" aria-label="Select a probe to reposition">
 <rect role="button" tabindex="0" aria-label="P1 air" x="9" y="8" width="160" height="111" rx="12" color="#42ffb4"/>
 <rect role="button" tabindex="0" aria-label="P2 air" x="9" y="321" width="160" height="125" rx="12" color="#ff628c"/>
</g>`}</svg>${wired?'':'<div class="scale" id="airScale"></div>'}`
const locations=[[.25,.70],[.75,.70],[.84,.19]]
const placed=new Set()
function grillView(view){
 const wired=selected===2
 if(!view.querySelector('#front')||view.dataset.channel!==String(selected)){
  view.dataset.channel=selected
  view.innerHTML=grillDrawing(wired)
  if(!wired)wirePins(view)
 }
 const food=live(2)
 const pellets=food?data.pellets:null,height=valid(pellets)?86*clamp(pellets,0,100)/100:0
 for(const fill of view.querySelectorAll('#pelletFill,#grain')){
  fill.setAttribute('height',height)
  fill.setAttribute('y',240-height)
 }
 $('#level').setAttribute('d',height?'M410 '+(240-height)+'H490':'')
 $('#hopperPct').textContent=pct(pellets)
 if(wired){
  $('[data-temp="2"]').textContent=deg(food?.[1])
  return
 }
 const temps=live(3).slice(4)
 view.querySelectorAll('[data-temp]').forEach(n=>n.textContent=deg(temps[n.dataset.temp]))
 const air=[0,1,2].filter(i=>valid(temps[i]))
 $('#front').layoutProbes(air.filter(i=>i<2))
 const low=Math.min(...air.map(i=>temps[i])),high=Math.max(...air.map(i=>temps[i]))
 $('#airScale').innerHTML=air.length>=2?'Air estimate '+deg(low)+'<i></i>'+deg(high):'Air map needs two fresh readings'
 const field=$('#overlay'),paint=field.getContext('2d')
 if(air.length<2){paint.clearRect(0,0,field.width,field.height);return}
function estimate(x,y){
 let sum=0,weight=0
 for(const i of air){
  const p=locations[i],d=((x-p[0])*2)**2+(y-p[1])**2
  if(d<1e-8)return temps[i]
  const w=1/d
  sum+=temps[i]*w;weight+=w
 }
 return sum/weight
}
const ramp=[[35,71,174],[31,186,187],[253,188,67],[243,64,71]]
function heat(){
 const w=field.width,h=field.height,img=paint.createImageData(w,h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const z=high===low?1.5:clamp((estimate(x/(w-1),y/(h-1))-low)*3/(high-low),0,3),idx=Math.min(2,Math.floor(z)),k=(y*w+x)*4
  for(let c=0;c<3;c++)img.data[k+c]=ramp[idx][c]+(ramp[idx+1][c]-ramp[idx][c])*(z-idx)
  img.data[k+3]=255
 }
 paint.putImageData(img,0,0)
}

 heat()
}
function wirePins(view){
 const surface=view.querySelector('#front')
 const labels=[...surface.querySelectorAll('.selectors rect')]
 const probes=labels.map((label,i)=>{
  const index=[0,2][i]
  const pin=surface.querySelectorAll('.leaders use')[index]
  const line=surface.querySelectorAll('.leaders path')[index]
  const hit=document.createElementNS(surface.namespaceURI,'circle')
  hit.setAttribute('class','hit')
  hit.setAttribute('r','35')
  surface.append(hit)
  label.onclick=()=>select(i)
  label.onkeydown=e=>{
   const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
   if(['Enter',' ','Escape'].includes(e.key)||delta){
    e.preventDefault();e.stopPropagation()
    select(e.key==='Escape'?null:i)
    if(delta)move(i,locations[i][0]+.025*delta[0],locations[i][1]+.04*delta[1])
   }
  }
  return {label,pin,line,hit}
 })
 let active=null,drag=null,frame=0
 function select(index){
  active=index
  surface.classList.toggle('placing',index!==null)
  probes.forEach(({label,hit,line},i)=>{
   label.setAttribute('aria-pressed',i===index)
   hit.classList.toggle('selected',i===index)
   line.classList.toggle('selected',i===index)
  })
 }
 function position(i){
  const [x,y]=locations[i],px=257+x*279,py=40+y*150
  const {pin,hit,line}=probes[i]
  hit.setAttribute('cx',px);hit.setAttribute('cy',py)
  pin.setAttribute('x',px);pin.setAttribute('y',py)
  line.setAttribute('d',['M24 111H242L','M24 330H162L'][i]+px+' '+py)
 }
 let available=[]
 surface.layoutProbes=ids=>{
  available=ids
  if(active!==null&&!ids.includes(active))surface.clearSelection()
  probes.forEach(({label,pin,line,hit},i)=>{
   const visible=ids.includes(i)
   for(const el of [label,pin,line,hit])el.style.display=visible?'':'none'
   if(!visible)return
   if(!placed.has(i)){
    const other=1-i
    const x=ids.length===1?.5:placed.has(other)?(locations[other][0]<.5?.75:.25):(.25+.5*i)
    locations[i]=[x,.70]
   }
   position(i)
  })
 }
 function move(i,x,y){
  x=clamp(x,.08,.92);y=clamp(y,.14,.86)
  // Leave room for each marker while sliding past a neighboring probe.
  for(const [j,[u,v]] of locations.entries()){
   if(i===j||(j<2&&!available.includes(j)))continue
   const dx=(x-u)*279,dy=(y-v)*150,d=Math.hypot(dx,dy)
   if(d>=40)continue
   const angle=d?Math.atan2(dy,dx):Math.atan2((locations[i][1]-v)*150,(locations[i][0]-u)*279)
   x=clamp(u+40*Math.cos(angle)/279,.08,.92)
   y=clamp(v+40*Math.sin(angle)/150,.14,.86)
  }
  if(locations.some(([u,v],j)=>i!==j&&(j===2||available.includes(j))&&Math.hypot((x-u)*279,(y-v)*150)<39.9))return
  if(Math.hypot(x-locations[i][0],y-locations[i][1])<.0001)return
  placed.add(i)
  locations[i]=[x,y]
  position(i)
  if(!frame)frame=requestAnimationFrame(()=>{
   frame=0
   if(surface.isConnected&&selected===3)grillView(view)
  })
 }
 // Capture on the stationary drawing. Its viewBox may be letterboxed on short screens.
 function follow(e){
  if(!drag||drag.id!==e.pointerId)return
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(drag.inverse)
  move(drag.index,(p.x-drag.dx-257)/279,(p.y-drag.dy-40)/150)
 }
 // Prevent WebView from converting a drag into a page scroll after touch slop.
 surface.addEventListener('touchstart',e=>{
  if(e.target.matches('.grate,.hit'))e.preventDefault()
 },{passive:false})
 surface.onpointerdown=e=>{
  if(e.button!==0||drag||!e.target.matches('.grate,.hit'))return
  const hit=probes.findIndex(p=>p.hit===e.target)
  const index=active??hit
  if(index<0)return
  e.preventDefault()
  select(index)
  const inverse=surface.getScreenCTM().inverse()
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(inverse)
  const [x,y]=locations[index]
  drag={id:e.pointerId,index,inverse,dx:hit===index?p.x-257-x*279:0,dy:hit===index?p.y-40-y*150:0}
  if(e.isTrusted)surface.setPointerCapture(e.pointerId)
  if(hit!==index)follow(e)
 }
 surface.onpointermove=follow
 surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId||(e.type==='lostpointercapture'&&e.target!==surface))return
  if(e.type==='pointerup')follow(e)
  drag=null
 }
 select(null)
 probes.forEach((_,i)=>position(i))
 surface.clearSelection=()=>{drag=null;select(null)}
}

document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#front :is(.selectors,.grate,.hit)'))$('#front')?.clearSelection?.()
},true)

function grillControls(view){
 const panel=document.createElement('div')
 panel.id='grillModes'
 panel.innerHTML=`<button id="smokeMode">Super Smoke<small></small></button>
  <button id="warmMode">Keep Warm<small></small></button>
  <button id="shutMode"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v10M7 5a9 9 0 1 0 10 0"/></svg><span>Shut down</span></button>`
 view.after(panel)
 const dialog=document.createElement('dialog')
 dialog.id='confirmGrill'
 dialog.setAttribute('aria-labelledby','grillQuestion')
 dialog.innerHTML=`<h3 id="grillQuestion"></h3><p></p><div><button data-close autofocus>Cancel</button><button id="confirmMode"></button></div>`
 document.body.append(dialog)
 const smoke=$('#smokeMode'),warm=$('#warmMode'),shut=$('#shutMode'),confirm=$('#confirmMode')
 let request=null
 function apply(action,revision){
  const modes=data.controls?.modes
  if(!live(2)||!revision||revision!==modes?.revision||modes.pending)return
  if(demo){simulator.setMode(action,revision);return}
  modes.pending=action
  render()
  SweepNative.grillMode(action,revision)
 }
 function ask(action){
  const modes=data.controls.modes
  request={action,revision:modes.revision}
  const stop=action==='shutdown',resume=action==='resume'
  const title=stop?'Shut down':resume?'Resume cooking':'Turn on Keep Warm'
  $('#grillQuestion').textContent=(demo?'Demo · ':grillName()+' · ')+title+'?'
  dialog.querySelector('p').textContent=stop?'Start the grill’s shutdown cycle. This cannot be undone.':resume?'Turn off Keep Warm and return to cooking.':'Switch the grill to its holding temperature.'
  confirm.textContent=title
  confirm.classList.toggle('danger',stop)
  confirm.disabled=false
  dialog.showModal()
 }
 smoke.onclick=()=>apply(data.controls.modes.smokeAction,data.controls.modes.revision)
 warm.onclick=()=>ask(data.controls.modes.warmAction)
 shut.onclick=()=>ask('shutdown')
 confirm.onclick=()=>{
  dialog.close()
  apply(request.action,request.revision)
 }
 return ()=>{
  panel.hidden=selected!==3||full
  const m=data.controls?.modes||{}
  if(dialog.open&&(!live(2)||request.revision!==m.revision)){
   confirm.disabled=true
   dialog.querySelector('p').textContent='Grill settings changed. Close and check the current readings.'
  }
  if(panel.hidden)return
  const busy=m.pending,locked=!m.revision||!!busy||!live(2),off=m.state===8||m.state===9
  smoke.disabled=locked||!m.smokeAction
  warm.disabled=locked||!m.warmAction
  shut.disabled=locked||!m.shutdown
  const smoking=busy?busy==='smoke':m.smoke,holding=busy?busy==='warm':m.warm
  smoke.setAttribute('aria-pressed',!!smoking)
  warm.setAttribute('aria-pressed',!!holding)
  smoke.querySelector('small').textContent=smoking?'On':off||m.warm?'Off':!m.state?'Offline':!m.supported?'Unavailable':m.state===5?'Preheating':!m.inRange?(m.unit==='C'?'74–107°C':'165–225°F'):'Off'
  warm.querySelector('small').textContent=holding?'On':!m.state?'Offline':m.state===5?'Preheating':'Off'
  shut.querySelector('span').textContent=busy==='shutdown'?'Sending…':m.state===8?'Cooling down':m.state===9?'Shut down ✓':'Shut down'
 }
}

let pinnedEnd=null,activeSensor=null
function historyEnd(){return pinnedEnd??now()}
document.addEventListener('DOMContentLoaded',()=>{
 bar=(value,goal)=>linearGauge(value,goal,data.unit==='C'?50:100)
 const rename=document.createElement('button')
 rename.textContent='Rename'
 rename.id='rename'
 $('header').append(rename)
 const nameLabel=$('#name').closest('label')
 rename.onclick=()=>{nameLabel.hidden=!nameLabel.hidden;if(!nameLabel.hidden)$('#name').focus()}
 $('#name').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();nameLabel.hidden=true}}
 const view=document.createElement('div')
 view.id='schematic'
 $('#focus').after(view)
 const updateModes=grillControls(view)
 const tools=document.createElement('div')
 tools.id='historyTools'
 tools.innerHTML='<div id="series"><button></button><button></button><button></button></div><button id="resetView" aria-label="Reset to full cook"></button>'
 $('.tools').after(tools)
 const filters=[...tools.querySelectorAll('#series button')],reset=$('#resetView')
 const baseTraces=traces,draw=render
 let mode=0,context=selected,homeMode=0
 traces=()=>{
  if(selected===0||selected===1){
   const i=selected,lines=[],values=Array.from({length:5},(_,j)=>live(i)?.[4+j])
   const colors=probeColors(values)
   if(mode!==2){
    if(rows[i].some(r=>r.slice(4).some(valid))){
     for(let j=0;j<5;j++)if(activeSensor===null||activeSensor===j)
      lines.push({i,col:j+4,label:'S'+(j+1),color:valid(values[j])?colors[j]:sensorRamp[j]})
    }else lines.push({i,col:1,label:'Food',color:tones[i]})
    lines.push({i,col:3,label:labels[i]+' target',color:'var(--set)',kind:'dash'})
   }
   if(mode!==1)lines.push({i,col:2,label:'External air',color:airInk})
   return lines
  }
  if(selected===3){
   const lines=[]
   if(mode!==1)for(const i of [0,1])lines.push({i,col:2,label:labels[i]+' air',color:tones[i]})
   if(mode!==2)lines.push({i:2,col:2,label:'Chamber',color:tones[3]})
   lines.push({i:2,col:4,label:'Set',color:'var(--set)',kind:'dash'})
   return lines
  }
  const lines=baseTraces()
  if(selected===2)return lines.map(l=>l.col===3?{...l,label:labels[2]+' target',color:tones[2]}:l)
  const pit=lines.find(l=>l.i===3)
  if(pit)Object.assign(pit,{i:2,col:2,label:'Chamber',airRange:true})
  if(mode===1)for(let i=0;i<2;i++)lines.push({i,col:2,label:labels[i]+' air',color:tones[i],kind:'thin'})
  return lines.filter(l=>{
   const food=l.i<3&&(l.col===1||l.col===3)
   return !mode||(mode===2?food:!food)
  })
 }
 const first=()=>Math.min(now(),...rows.map(a=>a[0]?.[0]??now()))
 const duration=()=>Math.max(1,(now()-first())/minute)
 function update(){
  const names=selected===null?['All','Ambient','Probes']:selected===3?['All','Chamber','Probe air']:['All','Internal','External']
  $('#series').hidden=selected===2
  filters.forEach((b,i)=>{
   b.textContent=names[i];b.setAttribute('aria-pressed',mode===i)
  })
  reset.textContent=range?(range>=60?Number((range/60).toFixed(1))+'h':Number(range.toFixed(1))+'m')+' ↺':'Full cook'
  if(full&&selected===null)$('#title').textContent=names[mode]+' · °'+data.unit
 }
 render=()=>{
  if(context!==selected){
   view.querySelector("#front")?.clearSelection?.()
   nameLabel.hidden=true;context=selected;activeSensor=null;mode=selected===null?homeMode:0
  }
  if(pinnedEnd!==null){
   pinnedEnd=Math.max(first()+range*minute,pinnedEnd)
   if(pinnedEnd>=now())pinnedEnd=null
  }
  draw()
  updateModes()
  rename.hidden=full||selected===null
  if(selected!==null&&!full){
   if(selected<2)view.innerHTML=probeView(selected)
   else grillView(view)
   const button=$('#focus .set')
   if(selected===3)$('#focus .value').textContent=deg(live(2)?.[2])
   $('#focus .head b').textContent=['P1','P2','Wired food','Chamber'][selected]
   if(selected===3)$('#title').textContent=(settings[3].name?settings[3].name+' · ':'')+grillName()+' · °'+data.unit
   button.setAttribute('role','button');button.tabIndex=0
   button.classList.toggle('grillSet',selected===3)
   button.setAttribute('aria-label',(selected===3?'Edit grill set temperature ':'Edit target ')+button.textContent)
  }
  update()
 }
 filters.forEach((b,i)=>b.onclick=()=>{
  mode=i;activeSensor=null;if(selected===null)homeMode=i;render()
 })
 view.onclick=e=>{
  const b=e.target.closest('[data-sensor]')
  if(!b)return
  const i=Number(b.dataset.sensor)
  activeSensor=activeSensor===i?null:i
  mode=activeSensor===null?0:i===5?2:1
  render()
 }
 $('.ranges').addEventListener('click',()=>{pinnedEnd=null})
 reset.onclick=()=>{pinnedEnd=null;range=0;render()}
 bindGestures(duration,update)
 render()
})

function bindGestures(duration,update){
 const plot=$('.plot'),touches=new Map()
 let start,dragging=false,vertical=false,frame=0
 function measure(){
  const [a,b]=touches.values()
  const rect=plot.getBoundingClientRect()
  return {x:((b?(a.x+b.x)/2:a.x)-rect.left)/rect.width, y:a.y,
          distance:b?Math.max(24,Math.abs(a.x-b.x)):0}
 }
 function begin(){
  vertical=false
  start={...measure(),span:range||duration(),end:historyEnd(),fraction:plotFraction()}
  heldScale=lastScale
 }
 function refresh(){
  frame=0;chart();update()
  document.querySelectorAll('[data-time]').forEach(b=>b.setAttribute('aria-pressed',pinnedEnd===null&&+b.dataset.time===range))
 }
 function move(e){
  if(!touches.has(e.pointerId))return
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  const point=measure(),total=duration()
  if(vertical)return
  const dx=Math.abs(start.x-point.x)*plot.clientWidth,dy=Math.abs(start.y-point.y)
  if(!dragging&&!start.distance){
   if(dy>7&&dy>dx*1.35){vertical=true;dragging=true;return}
   if(dx<6)return
  }
  if(!start.distance&&start.span>=total){dragging=true;return}
  dragging=true
  const span=clamp(start.distance?start.span*start.distance/point.distance:start.span,1,total)
  // Keep the time beneath the original midpoint under the moving fingers.
  const fraction=start.fraction
  const anchor=start.end-(1-start.x/fraction)*start.span*minute
  const desired=anchor+(1-point.x/fraction)*span*minute
  const latest=now()
  range=span>=total?0:span
  pinnedEnd=!range||desired>=latest-500?null:Math.max(latest-(total-span)*minute,desired)
  if(!frame)frame=requestAnimationFrame(refresh)
 }
 plot.onpointerdown=e=>{
  if(e.button!==0||touches.size>=2)return
  if(!touches.size)dragging=false
  else dragging=true
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(e.isTrusted)plot.setPointerCapture(e.pointerId)
  begin()
 }
 plot.onpointermove=e=>{
  if(touches.size)move(e)
  else if(e.pointerType==='mouse')inspect?.(e.clientX-plot.getBoundingClientRect().left)
 }
 function release(e){
  if(!touches.delete(e.pointerId))return
  if(touches.size)begin()
  else heldScale=null
  if(frame){cancelAnimationFrame(frame);refresh()}
 }
 plot.onpointerup=plot.onpointercancel=plot.onlostpointercapture=release
 plot.addEventListener('click',e=>{
  if(dragging&&e.detail){e.preventDefault();e.stopImmediatePropagation()}
 },true)
}

document.addEventListener('DOMContentLoaded',()=>{
 if(demo)return
 const account=$('#account')
 const button=$('#timer'),clock=$('#clock'),form=clock.querySelector('form')
 const minutes=form.querySelector('input')
 const label=document.createElement('label'),name=document.createElement('input')
 label.textContent='Timer name (optional)'
 name.type='text'
 name.maxLength=48
 name.placeholder='Cook timer'
 label.append(name)
 form.prepend(label)
 window.cookTimer=(deadline,label)=>{
  timer=deadline
  button.title=deadline?label:'Start a cook timer'
  button.setAttribute('aria-label',deadline?label+' · Clear timer':'Start a cook timer')
  tick()
  window.syncCookClock?.()
 }
 button.onclick=()=>{
  if(timer){SweepNative.cancelTimer();return}
  clock.showModal()
 }
 form.onsubmit=event=>{
  event.preventDefault()
  SweepNative.startTimer(minutes.valueAsNumber,name.value)
  clock.close()
 }
 window.openCookAlert=destination=>{
  $('dialog[open]')?.close()
  if(destination===5){account.showModal();return}
  if(destination===4){leave(true);button.focus();return}
  if(!$('#app').classList.contains('cook-off')){
    leave(false)
    openGauge(destination)
  }
 }
})

document.addEventListener('DOMContentLoaded',()=>{
 if(demo)return
 const app=$('#app'),account=$('#account'),footer=$('footer')
 let state={active:false},renderClock=0,timerClock=0
 const idle=document.createElement('section')
 idle.id='cookIdle'
 idle.innerHTML=`
  <div class="idleArt" aria-hidden="true">
   <svg viewBox="0 0 420 160" preserveAspectRatio="none" fill="none">
    <path stroke="#41e5ff" d="M0 105 C45 105 45 75 84 75 S149 90 210 90 S278 42 343 42 S389 55 420 55"/>
    <path stroke="#ffac4b" d="M0 119 C55 119 60 97 100 97 S166 118 222 118 S271 93 331 93 S392 65 420 65"/>
    <circle cx="84" cy="75" r="3" fill="#41e5ff"/>
    <circle cx="331" cy="93" r="3" fill="#ffac4b"/>
   </svg>
   <img src="iron-maven.png" alt="">
  </div>
  <div class="idleIntro">
   <h1 aria-label="Iron Maven"><svg aria-hidden="true" viewBox="0 0 320 68">
    <defs>
     <linearGradient id="brandStroke">
      <stop stop-color="var(--ice)"/><stop offset=".34" stop-color="var(--aqua)"/>
      <stop offset=".58" stop-color="var(--ivory)"/><stop offset=".8" stop-color="var(--gold)"/>
      <stop offset="1" stop-color="var(--ember)"/>
     </linearGradient>
    </defs>
    <text x="160" y="53" text-anchor="middle" textLength="300" lengthAdjust="spacingAndGlyphs"
     paint-order="stroke fill" stroke="url(#brandStroke)" stroke-width="2.2" stroke-linejoin="round" fill="#061522">Iron Maven</text>
   </svg></h1>
   <span class="offStatus">OFF</span>
   <p>Start a cook to connect your grill and probes.</p>
   <button type="button" class="cookPrimary" id="startCook" disabled>Start cook</button>
  </div>`
 $('.layout').before(idle)
 app.classList.add('cook-off')

 footer.classList.add('cookFooter')
 const bar=document.createElement('nav')
 bar.id='cookBar'
 bar.setAttribute('aria-label','Cook controls')
 bar.innerHTML=`
  <div id="cookIdentity"><b id="cookName"></b><time id="cookDate"></time></div>
  <button type="button" class="moreControls" id="openCookMenu" aria-label="Cook controls"
   aria-haspopup="dialog" aria-controls="cookMenu">⋯</button>`
 bar.insertBefore($('#timer'),bar.querySelector('#openCookMenu'))
 const shortcuts=document.createElement('nav')
 shortcuts.id='idleActions'
 shortcuts.setAttribute('aria-label','Iron Maven')
 shortcuts.innerHTML=`
  <button type="button" id="offHistory" aria-haspopup="dialog" aria-controls="cookHistory">
   <svg aria-hidden="true" viewBox="0 0 24 24">
    <path d="M3 5v5h5M3.5 10a9 9 0 1 1 1.2 7M12 7v5l3.5 2"/>
   </svg>Cook history
  </button>
  <button type="button" id="offSettings" aria-haspopup="dialog" aria-controls="account">
   <svg aria-hidden="true" viewBox="0 0 24 24">
    <path d="M10 2h4l.5 2.4 1.2.5 2-1.3 2.7 2.7-1.3 2 .5 1.2L22 10v4l-2.4.5-.5 1.2 1.3 2-2.7 2.7-2-1.3-1.2.5L14 22h-4l-.5-2.4-1.2-.5-2 1.3-2.7-2.7 1.3-2-.5-1.2L2 14v-4l2.4-.5.5-1.2-1.3-2 2.7-2.7 2 1.3 1.2-.5Z"/>
    <circle cx="12" cy="12" r="3.5"/>
   </svg>Settings
  </button>`
 footer.append(bar,shortcuts)
 $('#connect').hidden=true

 account.classList.add('appSettings')
 account.setAttribute('aria-labelledby','appSettingsTitle')
 account.innerHTML=`
  <header class="settingsHeader">
   <h3 id="appSettingsTitle">Settings</h3>
   <button type="button" data-close autofocus>Done</button>
  </header>
  <div class="settingsContent">
   <section aria-labelledby="connectionsHeading">
    <h4 id="connectionsHeading">Connections</h4>
    <div class="settingsList">
     <button type="button" class="settingsRow" data-setting="retry">
      <span>ThermoMaven<small id="status"></small></span>
     </button>
     <button type="button" class="settingsRow" data-setting="grill">
      <span>Traeger<small id="grillState"></small></span>
     </button>
     <button type="button" class="settingsRow danger" data-send="exit">
      <span>Sign out and forget accounts</span>
     </button>
    </div>
   </section>
   <section aria-labelledby="monitoringHeading">
    <h4 id="monitoringHeading">Monitoring</h4>
    <div class="settingsList">
     <button type="button" class="settingsRow" data-setting="power">
      <span>Screen-off monitoring<small id="monitoringMode">Balanced</small></span>
     </button>
     <button type="button" class="settingsRow" data-setting="notifications">
      <span>Cook notifications<small>Timers and device alerts</small></span>
     </button>
    </div>
   </section>
   <section aria-labelledby="demoHeading">
    <h4 id="demoHeading">Demo</h4>
    <div class="settingsList">
     <button type="button" class="settingsRow" id="startDemo" data-send="demo">
      <span>Start demo cook<small>Simulated grill and probes</small></span>
     </button>
    </div>
   </section>
  </div>`
 // Native settings dialogs stack above this page. data-send would close it first.
 account.addEventListener('click',event=>{
  const setting=event.target.closest('button[data-setting]')
  if(setting)SweepNative.action(setting.dataset.setting)
 })
 const makeDialog=(id,content)=>{
  const dialog=document.createElement('dialog')
  dialog.id=id
  dialog.className='cookDialog'
  dialog.setAttribute('aria-labelledby',id+'Title')
  dialog.innerHTML=content
  app.append(dialog)
  return dialog
 }
 const menu=makeDialog('cookMenu',`
  <h3 id="cookMenuTitle">Cook controls</h3>
  <p id="cookTelemetry"></p>
  <div class="cookMenuActions">
   <button type="button" id="browseCooks">Cook history</button>
   <button type="button" id="appSettings">Settings</button>
   <button type="button" class="danger" id="endCook" disabled>End cook</button>
   <button type="button" data-close>Close</button>
  </div>`)
 $('#cookTelemetry').append($('#mode'),$('#elapsed'),$('#fuel'),$('#base'))
 $('#openCookMenu').onclick=()=>menu.showModal()
 const start=makeDialog('newCook',`
  <h3 id="newCookTitle">Start a cook</h3>
  <form>
   <label>Cook name<input id="newCookName" maxlength="80"></label>
   <label>Notes (optional)<textarea id="newCookNotes" maxlength="2000" rows="3"></textarea></label>
   <div class="cookActions"><button type="button" data-close>Cancel</button><button class="cookPrimary" autofocus>Start cook</button></div>
  </form>`)
 const endCook=makeDialog('finishCook',`
  <h3 id="finishCookTitle">End this cook?</h3>
  <p>Iron Maven will save the chart and disconnect. Your grill and probes will keep running on their own.</p>
  <div class="cookActions"><button type="button" data-close>Keep cooking</button><button type="button" class="danger" id="confirmEnd">End cook</button></div>`)
 const history=makeDialog('cookHistory',`
  <h3 id="cookHistoryTitle">Cook history</h3>
  <p id="historyLoad" role="status"></p>
  <div id="savedCookList"></div>
  <div class="cookActions"><button type="button" id="historySettings" disabled>History settings</button><button type="button" data-close>Close</button></div>`)
 const retention=makeDialog('retention',`
  <h3 id="retentionTitle">History settings</h3>
  <form>
   <label>Completed cooks to keep<input id="cookLimit" type="number" min="1" max="500" step="1" required></label>
   <p id="retentionImpact" role="status"></p>
   <div class="cookActions"><button type="button" id="cancelRetention">Cancel</button><button class="cookPrimary" id="saveRetention">Save</button></div>
  </form>`)
 const detail=makeDialog('savedCook',`
  <h3 id="savedCookTitle">Saved cook</h3>
  <p class="savedMetadata"><time id="savedCookDate"></time><span id="savedCookDuration" class="savedDuration"></span></p>
  <div id="archiveFilters" role="group" aria-label="Temperature traces">
   <button type="button" data-traces="all">All</button><button type="button" data-traces="food">Food</button>
   <button type="button" data-traces="air">Ambient</button>
  </div>
  <div id="archiveLegend"></div>
  <svg id="archiveChart" role="img" aria-label="Saved temperature chart" viewBox="0 0 360 205"></svg>
  <form>
   <label>Notes<textarea id="savedNotes" maxlength="2000" rows="3"></textarea></label>
   <div class="cookActions"><button type="button" id="backToHistory">Back to history</button><button class="cookPrimary">Save notes</button></div>
  </form>`)
 let listing=null,saved=null,traceFilter='all',requested=null
 const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})
 const cookDate=new Intl.DateTimeFormat(undefined,{dateStyle:'medium'})
 const cookTime=new Intl.DateTimeFormat(undefined,{timeStyle:'short'})
 const defaultCookName=(started=Date.now())=>'Cook · '+cookDate.format(started)
 const duration=(start,end)=>{
  const mins=Math.max(0,Math.floor((end-start)/60000))
  const hours=Math.floor(mins/60)
  return hours?hours+'h '+mins%60+'m':mins+'m'
 }
 function refreshLive(){
  render()
 }
 function syncClock(){
  const running=state.active&&!document.hidden
  const showTimer=!state.active&&!!timer
  const intro=idle.querySelector('.idleIntro')
  if(showTimer&&$('#timer').parentNode!==intro)intro.append($('#timer'))
  if(!showTimer&&$('#timer').parentNode!==bar)bar.insertBefore($('#timer'),$('#openCookMenu'))
  if(running&&!renderClock)renderClock=setInterval(refreshLive,5000)
  if(!running&&renderClock){clearInterval(renderClock);renderClock=0}
  if(!document.hidden&&timer>Date.now()&&!timerClock)timerClock=setInterval(()=>{
   tick()
   if(timer<=Date.now())syncClock()
  },1000)
  if((document.hidden||timer<=Date.now())&&timerClock){clearInterval(timerClock);timerClock=0}
 }
 window.syncCookClock=syncClock
 // Keep the timer display responsive without a polling loop while Off.
 document.addEventListener('visibilitychange',()=>{tick();syncClock();if(state.active&&!document.hidden)refreshLive()})
 window.monitorState=next=>{
  const wasActive=state.active
  state=next
  app.classList.toggle('cook-off',!next.active)
  $('#startCook').disabled=next.busy
  $('#startCook').textContent=next.busy?'Saving…':next.endPending?'Retry saving cook':'Start cook'
  const name=$('#cookName')
  if(name.textContent!==next.name)name.textContent=name.title=next.name
  const stamp=$('#cookDate')
  if(next.active&&stamp.dataset.started!==String(next.started)){
   stamp.dataset.started=String(next.started)
   stamp.dateTime=new Date(next.started).toISOString()
   const format=next.name===defaultCookName(next.started)?cookTime:date
   stamp.textContent='Started '+format.format(next.started)
  }
  $('#endCook').disabled=next.busy
  $('#monitoringMode').textContent=next.continuous?'Continuous':'Balanced'
  if(wasActive&&!next.active){
   pinnedEnd=null
   heldScale=null
   range=30
   settings.forEach(s=>s.name='')
   document.querySelectorAll('dialog[open]').forEach(d=>{
    if(![history,detail,retention].includes(d))d.close()
   })
   if(full||selected!==null)leave(true)
   if(history.open)openHistory()
  }
  if(!wasActive&&next.active&&!next.probeAccount&&!next.grillAccount&&!$('dialog[open]')&&!next.busy)account.showModal()
  syncClock()
 }
 $('#startCook').onclick=()=>{
  if(state.endPending){SweepNative.action('stop');return}
  start.querySelector('form').reset()
  $('#newCookName').value=defaultCookName()
  start.showModal()
 }
 start.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const name=$('#newCookName').value.trim()||defaultCookName()
  start.close()
  SweepNative.startCook(name,$('#newCookNotes').value)
 }
 $('#offSettings').onclick=$('#appSettings').onclick=()=>{menu.close();account.showModal()}
 $('#endCook').onclick=()=>{menu.close();endCook.showModal()}
 $('#confirmEnd').onclick=()=>{endCook.close();SweepNative.action('stop')}
 function openHistory(){
  if(menu.open)menu.close()
  if(!history.open)history.showModal()
  $('#historyLoad').textContent='Loading…'
  $('#historySettings').disabled=true
  $('#savedCookList').replaceChildren()
  SweepNative.cookHistory()
 }
 $('#offHistory').onclick=$('#browseCooks').onclick=openHistory
 window.receiveCookHistory=data=>{
  if(!history.open)return
  listing=data
  if(!data){$('#historyLoad').textContent='Could not load saved cooks.';return}
  $('#historyLoad').textContent=data.cooks.length?'':'No completed cooks yet.'
  $('#historySettings').disabled=false
  $('#savedCookList').replaceChildren(...data.cooks.map(cook=>{
   const button=document.createElement('button')
   const name=document.createElement('b')
   const time=document.createElement('time')
   const length=document.createElement('span')
   name.textContent=cook.name
   time.dateTime=new Date(cook.started).toISOString()
   time.textContent=date.format(cook.started)
   length.className='savedDuration'
   length.textContent=duration(cook.started,cook.ended)
   button.append(name,time,length)
   button.onclick=()=>{requested=cook.id;SweepNative.savedCook(cook.id)}
   return button
  }))
 }
 $('#historySettings').onclick=()=>{
  $('#cookLimit').value=listing.limit
  updateRetention()
  history.close()
  retention.showModal()
 }
 function updateRetention(){
  const count=Math.max(0,listing.cooks.length-$('#cookLimit').valueAsNumber)
  $('#retentionImpact').textContent=count?
   'This will delete the '+count+' oldest '+(count===1?'cook':'cooks')+'.':'Iron Maven keeps the most recent completed cooks.'
  $('#saveRetention').textContent=count?'Save and delete':'Save'
 }
 $('#cookLimit').oninput=updateRetention
 $('#cancelRetention').onclick=()=>{retention.close();openHistory()}
 retention.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  retention.close()
  history.showModal()
  $('#historyLoad').textContent='Saving…'
  $('#historySettings').disabled=true
  $('#savedCookList').replaceChildren()
  SweepNative.keepCooks($('#cookLimit').valueAsNumber)
 }
 window.receiveSavedCook=cook=>{
  if(!history.open)return
  if(!cook){openHistory();return}
  if(cook.id!==requested)return
  saved=cook
  traceFilter='all'
  $('#savedCookTitle').textContent=cook.name
  $('#savedCookDate').dateTime=new Date(cook.started).toISOString()
  $('#savedCookDate').textContent=date.format(cook.started)
  $('#savedCookDuration').textContent=duration(cook.started,cook.ended)
  $('#savedNotes').value=cook.notes
  history.close()
  detail.showModal()
  archiveChart()
 }
 $('#backToHistory').onclick=()=>{detail.close();openHistory()}
 detail.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  SweepNative.saveCookNotes(saved.id,$('#savedNotes').value)
 }
 const archiveTraces=[
  ['P1',0,1,tones[0],'food'],['P2',1,1,tones[1],'food'],
  ['Wired probe',2,1,tones[2],'food'],['Chamber',2,2,tones[3],'air'],
  ['P1 air',0,2,tones[0],'air'],['P2 air',1,2,tones[1],'air'],
  ['P1 target',0,3,tones[0],'food',true],['P2 target',1,3,tones[1],'food',true],
  ['Wired target',2,3,tones[2],'food',true],['Chamber target',2,4,tones[3],'air',true]
 ]
 const traceButtons=[...detail.querySelectorAll('[data-traces]')]
 traceButtons.forEach(b=>b.onclick=()=>{traceFilter=b.dataset.traces;archiveChart()})
 function archiveChart(){
  traceButtons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.traces===traceFilter))
  const svg=$('#archiveChart'),legend=$('#archiveLegend')
  const traces=archiveTraces.filter(([,channel,col,,kind])=>
   (traceFilter==='all'||kind===traceFilter)&&saved.rows[channel].some(r=>valid(r[col])))
  legend.innerHTML=traces.map(([name,,,color,,dashed])=>
   '<span style="color:'+color+'" class="'+(dashed?'archiveTarget':'')+'">'+name+'</span>').join('')
  if(!traces.length){
   svg.innerHTML='<text x="180" y="105" text-anchor="middle">No temperatures for this view</text>'
   return
  }
  let low=Infinity,high=-Infinity
  for(const [,channel,col] of traces)for(const r of saved.rows[channel])if(valid(r[col])){
   low=Math.min(low,r[col]);high=Math.max(high,r[col])
  }
  const step=[1,2,5,10,20,25,50,100,200,500].find(n=>(high-low+2)/n<=4)||500
  low=Math.floor((low-.5)/step)*step
  high=Math.ceil((high+.5)/step)*step
  const span=Math.max(60_000,saved.ended-saved.started)
  const x=t=>42+306*(t-saved.started)/span,y=v=>170-153*(v-low)/(high-low)
  let out=''
  for(let v=low;v<=high;v+=step){
   const h=y(v)
   out+='<path class="archiveGrid" d="M42 '+h+'H348"/><text x="36" y="'+(h+4)+'" text-anchor="end">'+v+'°</text>'
  }
  out+='<text x="43" y="195">0m</text><text x="348" y="195" text-anchor="end">'+duration(0,span)+'</text>'
  for(const [,channel,col,color,,dashed] of traces){
   let line='',endpoints='',previous=null
   const dot=([t,v])=>'<circle cx="'+x(t).toFixed(1)+'" cy="'+y(v).toFixed(1)+'" r="2" fill="'+color+'"/>'
   const bucket=t=>Math.floor((t-saved.started)/60_000)
   for(const r of saved.rows[channel]){
    if(previous&&(!valid(r[col])||bucket(r[0])-bucket(previous[0])>1)){
     endpoints+=dot(previous)
     previous=null
    }
    if(!valid(r[col]))continue
    const a=x(r[0]).toFixed(1),b=y(r[col]).toFixed(1)
    line+=!previous?'M'+a+' '+b:dashed?'H'+a+'V'+b:'L'+a+' '+b
    previous=[r[0],r[col]]
   }
   if(previous)endpoints+=dot(previous)
   out+='<path d="'+line+'" fill="none" stroke="'+color+'" stroke-width="1.7"'
     +(dashed?' stroke-dasharray="4 4"':'')+'/>'+endpoints
  }
  svg.setAttribute('aria-label','Saved temperatures in degrees '+(saved.unit==='C'?'Celsius':'Fahrenheit'))
  svg.innerHTML=out
 }
})
