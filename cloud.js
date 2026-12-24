'use strict'
// Interoperability defaults from djiesr/ThermoMaven-ha, const.py and thermomaven_api.py.
function headersFor(body, session, digest) {
  const headers = {
    'x-appId':'ap4060eff28137181bd','x-appVersion':'1804','x-deviceSn':session.sn,
    'x-lang':'en_US','x-nonce':crypto.randomUUID().replaceAll('-',''),
    'x-region':session.region,'x-timestamp':String(Date.now()),'x-token':session.token || 'none'
  }
  const params=Object.keys(headers).sort().map(k=>k+'='+headers[k]).join(';')
  headers['x-sign']=digest(['bcd4596f1bb8419a92669c8017bf25e8',params,body].filter(Boolean).join('|'))
  headers['Content-Type']='application/json'
  return headers
}

function inspectList(devices, scope) {
  if(!Array.isArray(devices)) throw Error('Unexpected device-list format')
  const rows=[], fields=new Set(), structure=new Set()
  function walk(obj,path,depth){
    if(depth>12 || obj==null)return
    if(typeof obj==='string' && /^\s*[{[]/.test(obj)){
      try{obj=JSON.parse(obj)}catch{return}
    }
    if(typeof obj!=='object')return
    for(const [key,value] of Object.entries(obj)){
      // Show schema only. Suppress dynamic identifiers, personal and session fields.
      const index=Array.isArray(obj)
      const safe=/^[a-zA-Z][a-zA-Z0-9_-]{0,38}$/.test(key)
        && !/token|email|password|secret|credential|address|account|user|phone|certificate|[0-9]{5}|[a-f0-9]{12}/i.test(key)
      const name=index?path+'['+key+']':path+'.'+(safe?key:'[hidden]')
      if(!index){
        const kind=value===null?'null':Array.isArray(value)?'list ('+value.length+')':typeof value
        structure.add(name.replace(/\[\d+\]/g,'[]')+' · '+kind)
      }
      if(!safe && !index && /token|password|secret|credential/i.test(key))continue
      if(safe && /temp|probe|sensor|therm/i.test(key))fields.add(key)
      const normalized=key.replace(/[_-]/g,'')
      const tempKey=/^(?:probe[1-4]?)?(?:cur|current|actual|internal|food|meat|real|measured)?temp(?:erature)?[1-4]?$/i
      const tempArray=index && /\.(?:curTemperatures|probeTemperatures|temperatures)$/i.test(path)
      if((tempKey.test(normalized)||tempArray)
        && (typeof value==='number'||typeof value==='string'&&/^-?\d+(\.\d+)?$/.test(value.trim())) && Number.isFinite(+value)){
        const color=String(obj.probeColor??'')
        const label=/^(probe[1-4]|red|blue|yellow|green|black|white|orange|\d{1,3})$/i.test(color)?' ('+color+')':''
        rows.push([name+label,Number(value)])
      }
      walk(value,name,depth+1)
    }
  }
  devices.forEach((d,i)=>walk(d,scope+' '+(i+1),0))
  return {rows,structure:[...structure],count:devices.length,hasFields:fields.size>0,
    info:scope+' devices: '+devices.length+' · '+([...fields].join(', ')||'no probe or temperature fields')}
}

if(typeof module!=='undefined')module.exports={inspectList,headersFor}
else {
 const el=id=>document.getElementById(id)
 const status=message=>el('status').textContent=message
 const key='p2.cloud.session.v1'
 let current,session
 function stopWork(){
   current?.ctrl.abort()
   clearTimeout(current?.timer)
   current=null
 }
 function controls(){
   el('login').hidden=!!session || !!current
   el('stop').hidden=!session && !current
   el('retry').hidden=!session || !!current
 }
 function clearSession(){
   stopWork()
   session=null
   el('login').reset()
   el('report').textContent=el('results').textContent=el('schema').textContent=el('storage').textContent=''
   controls()
   status('Ready to check your P2.')
   try{sessionStorage.removeItem(key)}catch{el('storage').textContent='Tab storage unavailable. Close this tab to clear any saved session.'}
 }
 function check(){
   if(!session || current)return
   const s=current={...session,ctrl:new AbortController(),count:0,previous:new Map(),changes:new Set()}
   controls()
   status('Checking owned and shared devices…')
   el('results').textContent=''
   return sample(s).catch(err=>fail(s,err))
 }
 function restore(){
   let saved
   try{saved=JSON.parse(sessionStorage.getItem(key))}catch{}
   if(!saved || typeof saved.token!=='string'|| !saved.token || !/^[a-f0-9]{16}$/.test(saved.sn)|| !/^[A-Z]{2}$/.test(saved.region)){
     clearSession()
     return
   }
   session={token:saved.token,region:saved.region,sn:saved.sn}
   return check()
 }
 window.addEventListener('pagehide',stopWork)
 window.addEventListener('pageshow',e=>{if(e.persisted)restore()})
 el('stop').onclick=clearSession
 el('retry').onclick=check
 async function request(s,path,body=''){
   const base=['US','CA','AU','NZ'].includes(s.region)?'https://api.iot.thermomaven.com':'https://api.iot.thermomaven.de'
   const response=await fetch(base+'/app/'+path,{
     method:'POST',body,headers:headersFor(body,s,md5),cache:'no-store',credentials:'omit',
     redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.any([s.ctrl.signal,AbortSignal.timeout(12000)])
   })
   if(!response.ok)throw Object.assign(Error('HTTP '+response.status),{expired:response.status===401 || response.status===403})
   const result=await response.json()
   if(String(result.code)!=='0')throw Error('ThermoMaven rejected request (code '+(/^\d{1,10}$/.test(result.code)?result.code:'unknown')+')')
   return result.data
 }
 function fail(s,error){
   if(current!==s)return
   if(session && error.expired){
     clearSession()
     status('ThermoMaven rejected this session. Sign in again.')
     return
   }
   stopWork()
   controls()
   status(s.phase+' failed. '+(error instanceof TypeError?'Network or browser permission error.':error instanceof SyntaxError?'Unexpected server response.':error.message)+(session?' Try again or sign out to switch accounts.':''))
   el('results').textContent=''
 }
 async function sample(s){
   const summaries=[],rows=[],schema=[]
   let devices=0,hasFields=false
   for(const [scope,key] of [['Owned','my'],['Shared','shared']]){
     s.phase=scope+' device check'
     const list=await request(s,'device/share/'+key+'/device/list')
     if(current!==s)return
     const result=inspectList(list??[],scope)
     summaries.push(result.info)
     schema.push(...result.structure)
     devices+=result.count
     hasFields ||= result.hasFields
     rows.push(...result.rows)
   }
   el('schema').textContent=schema.join('\n')||'No device fields returned.'
   const missing=!devices?'No owned or shared devices returned.':hasFields?
     'Device found. Probe or temperature fields exist, but no recognized current values were returned. Check the field list below.':
     'Device found. Neither list shows probe or temperature fields. The P2 may send readings separately over MQTT. This does not indicate a probe failure.'
   s.count++
   const changed=rows.filter(([key,v])=>s.previous.has(key)&&s.previous.get(key)!==v)
   for(const [key] of changed)s.changes.add(key)
   s.previous=new Map(rows)
   el('report').textContent=summaries.join('\n')+'\nSamples: '+s.count+' · Fields that changed: '+s.changes.size+'\nLast check: '+new Date().toLocaleTimeString()
   el('results').textContent=rows.length?'Unverified snapshot · raw values\n'+rows.map(([k,v])=>k+' = '+v).join('\n'):''
   if(!rows.length || s.count>=5){
     status(!rows.length?missing:s.changes.size?'Values changed. Compare each with the base before relying on them.':'No change detected. Freshness is unconfirmed.')
     stopWork()
     controls()
   }else{
     status('Checking for changes every 15 seconds…')
     s.timer=setTimeout(()=>sample(s).catch(e=>fail(s,e)),15000)
   }
 }
 el('login').onsubmit=async e=>{
   e.preventDefault()
   if(current || session)return
   const s=current={ctrl:new AbortController(),region:el('region').value,sn:crypto.randomUUID().replaceAll('-','').slice(0,16),
     phase:'Sign-in',count:0,previous:new Map(),changes:new Set()}
   el('results').textContent=el('report').textContent=el('schema').textContent=''
   el('login').hidden=true
   el('stop').hidden=false
   status('Signing in to ThermoMaven…')
   try{
     const body=JSON.stringify({accountName:el('email').value.trim(),accountPassword:md5(el('password').value),deviceInfo:'P2 Monitor Web'})
     el('password').value=''
     const data=await request(s,'account/login',body)
     if(current!==s)return
     if(!data?.token)throw Error('No session token returned')
     session={token:data.token,region:s.region,sn:s.sn}
     try{sessionStorage.setItem(key,JSON.stringify(session))}
     catch{el('storage').textContent='Browser blocked tab storage. Refresh will require signing in again.'}
     current=null
     el('login').reset()
     await check()
   }catch(err){fail(s,err)}
 }
 if(typeof md5==='function' && crypto.randomUUID && AbortSignal.any){
   restore()
   el('submit').disabled=false
 }else status('Open cloud.html in current Chrome with both local scripts beside it.')
}
