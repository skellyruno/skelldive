const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const source=fs.readFileSync(require.resolve('./studio_worker.js'),'utf8')
function harness(){
 const reads=[],headers=[],imports=[],messages=[]
 class File{
  constructor(name){ this.name=name;this.size=32 }
  async arrayBuffer(){ reads.push(this.name);return new ArrayBuffer(this.size) }
  slice(start,end){
   return {arrayBuffer:async()=>{
    headers.push([this.name,start,end])
    const h=new ArrayBuffer(end-start),v=new DataView(h)
    if(end!==12||this.name==='renamed.wav')return h
    v.setUint32(0,0x46464952,true);v.setUint32(4,this.name==='truncated.wav'?200:this.name==='trailer.wav'?16:24,true)
    v.setUint32(8,0x45564157,true)
    return h
   }}
  }
 }
 const scope=vm.createContext({File,postMessage:message=>messages.push(message),
  importScripts:(...paths)=>imports.push(...paths),
  wavePairReport:(a,b)=>'Pair '+(a.byteLength+b.byteLength),
  waveReport:buffer=>'WAV '+buffer.byteLength,
  speechRegionAnalysis:buffer=>({report:'Speech '+buffer.byteLength,regionsCsv:null,regionsCapped:false}),
  pluginReport:async buffer=>'Plugin '+buffer.byteLength})
 vm.runInContext(source,scope)
 return {reads,headers,imports,messages,run:(kind,...names)=>scope.onmessage({data:{kind,files:names.map(name=>new File(name))}})}
}
test('studio worker rejects unsupported files before reading their contents',async()=>{
 const h=harness()
 await h.run('single','large.txt')
 await h.run('speech','large.vst3')
 assert.deepEqual(h.reads,[])
 assert.deepEqual(h.imports,[])
 assert.match(h.messages[0].error,/Choose WAV or/)
 assert.match(h.messages[1].error,/Choose a WAV/)
})
test('studio worker still reads WAV and VST3 once for each supported analysis',async()=>{
 const h=harness()
 await h.run('single','take.WAV')
 await h.run('speech','mic.wav')
 await h.run('single','effect.VST3')
 assert.deepEqual(h.reads,['take.WAV','mic.wav','effect.VST3'])
 assert.deepEqual(h.messages.map(x=>x.report),['WAV 32','Speech 32','Plugin 32'])
})

test('mislabeled WAVs and truncated RIFF lengths stop before any full read',async()=>{
 const h=harness()
 await h.run('single','renamed.wav')
 await h.run('speech','truncated.wav')
 await h.run('pair','ref.wav','renamed.wav')
 assert.deepEqual(h.reads,[])
 assert.deepEqual(h.imports,[])
 assert.deepEqual(h.headers.map(([name,start,end])=>[name,end-start]),[
  ['renamed.wav',12],['truncated.wav',12],['ref.wav',12],['renamed.wav',12]])
 assert.ok(h.messages.every(x=>x.error?.includes('RIFF/WAVE')))
 assert.match(h.messages[2].error,/^Candidate WAV B:/)
 await h.run('pair','ref.wav','take.WAV')
 assert.deepEqual(h.reads,['ref.wav','take.WAV'])
 assert.equal(h.messages[3].report,'Pair 64')
})

test('WAV worker reads only the declared RIFF envelope, including in a pair',async()=>{
 const h=harness()
 await h.run('single','trailer.wav')
 await h.run('speech','trailer.wav')
 await h.run('pair','ref.wav','trailer.wav')
 assert.deepEqual(h.reads,['ref.wav'])
 assert.deepEqual(h.headers.filter(([, ,end])=>end>12),Array(3).fill(['trailer.wav',0,24]))
 assert.deepEqual(h.messages.map(x=>x.report),['WAV 24','Speech 24','Pair 56'])
})

test('comparison identifies the wrong file side without exposing a file name',async()=>{
 const h=harness()
 await h.run('pair','private-project.txt','ref.wav')
 assert.equal(h.messages[0].error,'Reference WAV A: choose a WAV file.')
 assert.deepEqual(h.reads,[])
})
