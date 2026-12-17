const {test}=require('node:test')
const a=require('node:assert/strict')
const {compareWaves,wavePairReport,compareWaveSources}=require('./studio')
function wav(values,{rate=48000,channels=1}={}){
 const bytes=new ArrayBuffer(44+values.length*4)
 const d=new DataView(bytes)
 for(const [i,s] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let k=0;k<4;k++)d.setUint8(i+k,s.charCodeAt(k))
 d.setUint32(4,bytes.byteLength-8,true);d.setUint32(16,16,true)
 d.setUint16(20,3,true);d.setUint16(22,channels,true);d.setUint32(24,rate,true)
 d.setUint32(28,rate*4*channels,true);d.setUint16(32,4*channels,true);d.setUint16(34,32,true)
 d.setUint32(40,values.length*4,true)
 values.forEach((v,i)=>d.setFloat32(44+i*4,v,true))
 return bytes
}
test('identical aligned float copies null exactly',()=>{
 const w=wav([0.5,-0.25,1.5,-0.75],{channels:2}), report=compareWaves(w,w)
 a.equal(report.differenceRms,0);a.equal(report.matchedDifferenceRms,0);a.equal(report.similarity,1)
 a.equal(report.peakA,1.5);a.equal(report.frames,2)
})
test('gain-only change nulls after matching without reversing polarity',()=>{
 const x=wav([0.25,0.5,-0.25,-0.5]), y=wav([0.125,0.25,-0.125,-0.25]), inverted=wav([-0.25,-0.5,0.25,0.5])
 const q=compareWaves(x,y)
 a.equal(q.gainToB,2);a.equal(q.matchedDifferenceRms,0);a.ok(q.differenceRms>0)
 a.equal(compareWaves(x,inverted).similarity,-1);a.ok(compareWaves(x,inverted).matchedDifferenceRms>0)
})
test('format mismatch rejects; shared duration is named; silence match undefined',()=>{
 const x=wav([0,0,0]),y=wav([0,0])
 a.throws(()=>compareWaves(x,wav([0,0],{rate:44100})),/same sample rate/)
 a.throws(()=>compareWaves(x,wav([0,0],{channels:2})),/channel/)
 a.match(wavePairReport(x,y),/shared prefix only/)
 a.equal(compareWaves(x,y).gainToB,null)
 a.equal(compareWaves(x,y).similarity,null)
 a.throws(()=>compareWaves(x,wav([NaN,0])),/non-finite/)
})
test('range reads preserve an exact two-pass residual across block boundaries',()=>{
 const values=Array.from({length:524300},(_,i)=>i%2===0?.5:-.25)
 const x=wav(values),y=wav(values.map(v=>.6*v))
 new DataView(y).setFloat32(44+524290*4,-.1,true)
 let reads=0
 const source=buffer=>({size:buffer.byteLength,read:(start,length)=>{
  reads++
  a.ok(length<=2*1024*1024)
  return new DataView(buffer,start,length)
 }})
 const result=compareWaveSources(source(x),source(y))
 a.deepEqual(result,compareWaves(x,y))
 a.ok(reads>=10)
 a.ok(result.matchedDifferenceRms>0)
})
