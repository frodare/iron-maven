const assert=require('node:assert/strict')
const fs=require('fs'),vm=require('vm')
const md5=require('./md5.js')
const {inspectList}=require('./cloud.js')
assert.deepEqual(inspectList([{targetTemperature:180,deviceName:'private'}],'Owned').rows,[])
async function run(withData){
 const nodes={},queue=[],calls=[]
 const get=id=>nodes[id]??={reset(){}}
 const store=new Map()
 const sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
 const context={sessionStorage,crypto,md5,AbortController,AbortSignal,window:{addEventListener(){}},document:{getElementById:get},
 setTimeout:cb=>queue.push(cb),clearTimeout(){},fetch:async(url,options)=>{
   calls.push(url)
   assert.equal(options.credentials,'omit')
   assert.equal(options.headers['x-token'],calls.length===1?'none':'dummy')
   assert(!options.body.includes('fakepassword'))
   const data=url.endsWith('login')?{token:'dummy'}:url.includes('/my/')?[]:withData?[{probes:[{curTemperature:870+calls.length},{curTemperature:940+calls.length}]}]:[{model:'WT02'}]
   return {ok:true,json:async()=>({data,code:'0'})}
 }}
 vm.runInNewContext(fs.readFileSync('cloud.js','utf8'),context)
 get('region').value='US';get('email').value='test@example.invalid';get('password').value='fakepassword'
 await get('login').onsubmit({preventDefault(){}})
 while(queue.length)await queue.shift()()
 assert.equal(calls.length,withData?11:3)
 assert.equal(get('password').value,'')
 assert.equal(get('stop').hidden,false)
 assert.match(get('report').textContent,withData?/Fields that changed: 2/:/Samples: 1/)
 const saved=JSON.parse([...store.values()][0])
 assert.deepEqual(Object.keys(saved).sort(),['region','sn','token'])
 const reload=()=>vm.runInNewContext(fs.readFileSync('cloud.js','utf8'),{...context,fetch:(...args)=>context.fetch(...args)})
 await reload()
 await new Promise(resolve=>setImmediate(resolve))
 while(queue.length)await queue.shift()()
 assert.equal(calls.filter(c=>c.endsWith('/login')).length,1)
 assert.equal(calls.length,withData?21:5)
 assert.equal(get('login').hidden,true)
 assert.equal(get('retry').hidden,false)
 context.fetch=async()=>{throw new TypeError('offline')}
 await get('retry').onclick()
 assert.equal(store.size,1)
 if(withData){
   context.fetch=async()=>({ok:false,status:401})
   await get('retry').onclick()
 }else get('stop').onclick()
 assert.equal(store.size,0)
 await reload()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(get('login').hidden,false)
 console.log('Session reload and clearing passed',withData)
}
run(true).then(()=>run(false))
const report=inspectList([{deviceName:'Kitchen',deviceSn:'SERIAL99',token:'PRIVATE',
 status:'  {"probeList":[{"probeColor":"probe1","cur_temperature":"1700"},{"probeColor":"probe2","curTemperature":1830}]}'}],'Owned')
assert.deepEqual(report.rows.map(r=>r[1]),[1700,1830])
assert.match(report.rows[0][0],/probe1/)
assert.doesNotMatch(JSON.stringify(report.structure),/SERIAL99|PRIVATE|Kitchen|1700|1830/)
assert.equal(inspectList([{probeList:[]}],'Owned').hasFields,true)
assert.equal(inspectList([{deviceName:'P2'}],'Owned').hasFields,false)
