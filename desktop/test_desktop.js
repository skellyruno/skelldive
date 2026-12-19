const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {parseEndpoint,startBackend,localPost,backendEnvironment}=require('./backend')
const {BarBounds}=require('./bar-bounds')
test('exact local endpoint shape',()=>{
 const token='A'.repeat(43)
 assert.deepEqual(parseEndpoint('http://127.0.0.1:1234/#'+token),{origin:'http://127.0.0.1:1234',token})
 for(const u of ['http://localhost:1234/#','https://127.0.0.1:1234/#','http://127.0.0.1:99999/#','http://127.0.0.1:0/#','http://127.0.0.1:1/other/#'])assert.equal(parseEndpoint(u+token),null)
})
test('original bar anchor survives expansion near display edge',()=>{
 const bounds=new BarBounds(),area={x:0,y:0,width:1280,height:720}
 const first=bounds.place(area,{x:1010,y:7,width:240,height:42})
 const expanded=bounds.place(area,first,{width:440,height:320})
 assert.equal(expanded.x,840)
 assert.equal(bounds.place(area,expanded,{width:240,height:42}).x,first.x)
})
test('real Python service starts headless and accepts authenticated local request',async t=>{
 const backend=startBackend({runtime:path.resolve(__dirname,'..'),python:process.env.SKELLDIVE_DEV_PYTHON||'python3'})
 t.after(backend.stop)
 const ep=await backend.endpoint
 const r=await localPost(ep,{kind:'ask',q:'support report'})
 assert.equal(JSON.parse(r.text).product,'SkellDive')
 const guides=await localPost(ep,{kind:'ask',q:'Skell Master crackling'})
 assert.ok(guides.hits.length)
 await backend.stop()
 await assert.rejects(localPost(ep,{kind:'ping'}))
})

test('startup environment keeps Windows paths regardless of case and drops custom credentials',()=>{
 const input={path:'fallback',PATH:'Windows path',SYSTEMROOT:'C:/Windows',commonprogramfiles:'C:/shared',
  LOCALAPPDATA:'C:/app',LC_ALL:'C',PYTHONPATH:'unapproved',NODE_OPTIONS:'unapproved',
  CUSTOM_PROVIDER_VALUE:'synthetic secret',HTTPS_PROXY:'synthetic secret',LC_ACCESS_TOKEN:'unapproved'}
 assert.deepEqual({...backendEnvironment(input,'win32')},
  {PATH:'Windows path',SystemRoot:'C:/Windows',CommonProgramFiles:'C:/shared',LOCALAPPDATA:'C:/app',LC_ALL:'C'})
 assert.deepEqual({...backendEnvironment({HOME:'/tmp/home',XDG_DATA_HOME:'/tmp/data',DISPLAY:':0',
  LD_PRELOAD:'unapproved',XDG_PRIVATE:'unapproved',lc_all:'ignored'},'linux')},
  {HOME:'/tmp/home',XDG_DATA_HOME:'/tmp/data',DISPLAY:':0'})
})
test('spawned Python does not inherit unknown variables or Python injection settings',async t=>{
 const fs=require('node:fs'),os=require('node:os')
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'skelldive-env-'))
 fs.writeFileSync(path.join(tmp,'app.py'),[
  'import os,runpy,sys',
  'assert "SYNTHETIC_PROVIDER_VALUE" not in os.environ',
  'assert "PYTHONPATH" not in os.environ',
  'assert os.environ.get("TZ") == "UTC"',
  'sys.path.insert(0,'+JSON.stringify(path.resolve(__dirname,'..'))+')',
  'runpy.run_path('+JSON.stringify(path.resolve(__dirname,'..','app.py'))+', run_name="__main__")'
 ].join('\n'))
 const overrides={TZ:'UTC',SYNTHETIC_PROVIDER_VALUE:'test value',PYTHONPATH:tmp}
 const prior=Object.fromEntries(Object.keys(overrides).map(k=>[k,process.env[k]]))
 let backend
 try{
  Object.assign(process.env,overrides)
  backend=startBackend({runtime:tmp,python:process.env.SKELLDIVE_DEV_PYTHON||'python3'})
 }finally{
  for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v}
 }
 t.after(async()=>{
   await backend.stop()
   fs.rmSync(tmp,{force:true,recursive:true,maxRetries:5,retryDelay:100})
 })
 const result=await localPost(await backend.endpoint,{kind:'ask',q:'support report'})
 assert.equal(JSON.parse(result.text).product,'SkellDive')
})
test('initial Windows reveal does not steal focus, but requested activation still focuses',()=>{
 const {revealBar}=require('./bar-visibility')
 const calls=[]
 const win={isDestroyed:()=>false,isVisible:()=>false,getBounds:()=>({width:432,height:48}),
  showInactive:()=>calls.push('inactive'),show:()=>calls.push('show'),focus:()=>calls.push('focus')}
 const fit=(w,h)=>calls.push([w,h])
 revealBar(win,fit,{initial:true,platform:'win32'})
 revealBar(win,fit,{platform:'win32'})
 assert.deepEqual(calls,[[432,48],'inactive',[432,48],'show','focus'])
 win.isVisible=()=>true;calls.length=0
 revealBar(win,fit,{initial:true,platform:'win32'})
 assert.deepEqual(calls,[[432,48]])
})
