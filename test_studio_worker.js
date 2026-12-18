const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const source=fs.readFileSync(require.resolve('./studio_worker.js'),'utf8')
function harness(){
 const reads=[],imports=[],messages=[]
 class File{
  constructor(name){ this.name=name;this.size=32 }
  async arrayBuffer(){ reads.push(this.name);return new ArrayBuffer(this.size) }
 }
 const scope=vm.createContext({File,postMessage:message=>messages.push(message),
  importScripts:(...paths)=>imports.push(...paths),
  waveReport:buffer=>'WAV '+buffer.byteLength,
  speechRegionReport:buffer=>'Speech '+buffer.byteLength,
  pluginReport:async buffer=>'Plugin '+buffer.byteLength})
 vm.runInContext(source,scope)
 return {reads,imports,messages,run:(kind,name)=>scope.onmessage({data:{kind,files:[new File(name)]}})}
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
