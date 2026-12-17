const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {parseEndpoint,startBackend,localPost}=require('./backend')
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
})
