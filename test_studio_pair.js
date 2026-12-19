const {test}=require('node:test')
const a=require('node:assert/strict')
const {compareWaves,wavePairReport}=require('./studio')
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
test('a nearly gain-only pair preserves an audible or sub-sample residual',()=>{
 const x=wav([.5,-.25,.5,-.25])
 const y=wav([.25,-.125,.25,-.1249999])
 const report=compareWaves(x,y)
 a.ok(report.matchedDifferenceRms>0)
 a.ok(report.matchedDifferenceRms<.000001)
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
test('shared silence and signed zero do not hide the first nonzero stereo gain candidate',()=>{
 const x=wav([0,-0,0,0,0.25,-0.5,0,0.75],{channels:2})
 const y=wav([-0,0,0,-0,0.125,-0.25,-0,0.375],{channels:2})
 const r=compareWaves(x,y)
 a.equal(r.gainToB,2);a.equal(r.matchedDifferenceRms,0)
 a.equal(r.frames,4);a.ok(r.differenceRms>0)
})
test('an early one-sided sample or later mismatch cannot be skipped',()=>{
 const zerosFirst=wav([0,0,0.25,-0.5,1])
 const firstUnmatched=wav([0,0.000001,0.125,-0.25,0.5])
 const laterUnmatched=wav([0,0,0.125,-0.25,0.5000001])
 for(const y of [firstUnmatched,laterUnmatched]){
   const r=compareWaves(zerosFirst,y)
   a.ok(r.matchedDifferenceRms>0);a.ok(r.matchedDifferenceRms<.000002)
 }
 a.throws(()=>compareWaves(zerosFirst,wav([0,0,0.125,-0.25,Infinity])),/non-finite/)
})

test('audible stereo tail is measured independently of an exact shared match',()=>{
 const aWav=wav([.25,-.25],{channels:2})
 const bWav=wav([.25,-.25,0,.5],{channels:2})
 const result=compareWaves(aWav,bWav)
 a.equal(result.matchedDifferenceRms,0)
 a.deepEqual(result.tail,{side:'B',frames:1,seconds:1/48000,peak:.5,rms:Math.sqrt(.125)})
 a.equal(compareWaves(bWav,aWav).tail.side,'A')
 a.equal(compareWaves(aWav,aWav).tail,null)
 a.throws(()=>compareWaves(aWav,wav([.25,-.25,0,Infinity],{channels:2})),/non-finite/)
})
