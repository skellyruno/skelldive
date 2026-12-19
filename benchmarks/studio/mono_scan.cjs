// node benchmarks/studio/mono_scan.cjs /absolute/path/to/baseline/studio.js
const assert=require('node:assert/strict')
const path=require('node:path')
const {performance}=require('node:perf_hooks')
const before=require(path.resolve(process.argv[2]))
const after=require('../../studio')
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]
function fixture(bits,format,frames=48000*120){
 const width=bits/8, b=Buffer.alloc(44+width*frames)
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16)
 b.writeUInt16LE(format,20);b.writeUInt16LE(1,22);b.writeUInt32LE(48000,24);b.writeUInt32LE(48000*width,28)
 b.writeUInt16LE(width,32);b.writeUInt16LE(bits,34);b.write('data',36);b.writeUInt32LE(width*frames,40)
 for(let i=0,p=44;i<frames;i++,p+=width){
  const n=((Math.imul(i,16807)>>>11)%32768)-16384
  if(format===3)b.writeFloatLE(n/16384,p)
  else b.writeIntLE(n*2**(bits-16),p,width)
 }
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}
for (const [bits,format] of [[16,1],[24,1],[32,3]]){
 const b=fixture(bits,format)
 const reference=before.analyzeWave(b)
 assert.deepEqual(after.analyzeWave(b),reference)
 for(let i=0;i<6;i++){before.analyzeWave(b);after.analyzeWave(b)}
 const times=[[],[]], implementations=[before,after]
 for(let i=0;i<15;i++)for(const k of [i%2,1-i%2]){
  const start=performance.now()
  const result=implementations[k].analyzeWave(b)
  times[k].push(performance.now()-start)
  assert.deepEqual(result,reference)
 }
 console.log(bits+'-bit '+(format===3?'float':'PCM')+': '+times.map(t=>median(t).toFixed(2)).join(' → ')+' ms; identical results')
}
