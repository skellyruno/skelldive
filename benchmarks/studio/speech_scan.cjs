/* node benchmarks/studio/speech_scan.cjs /absolute/path/to/baseline/speech_boundary.js */
'use strict'
const assert=require('node:assert/strict')
const path=require('node:path')
const old=require(path.resolve(process.argv[2])).speechRegions
const next=require('../../speech_boundary.js').speechRegions
for(const channels of [1,2]){
 for(const float of [false,true]){
  if(process.argv[3]&&process.argv[3]!==String(channels)+(float?'f':'i'))continue
  const rate=48000, frames=rate*60, sampleBytes=float?4:2, stride=channels*sampleBytes
  const v=new DataView(new ArrayBuffer(frames*stride))
  for(let i=0;i<frames;i++){
   const wave=i%(rate*2)<rate?(i%2===0?.125:-.125):0
   for(let ch=0;ch<channels;ch++){
    const sample=channels===1||ch===1?wave:-wave*.5,p=i*stride+ch*sampleBytes
    if(float)v.setFloat32(p,sample,true);else v.setInt16(p,sample*32768,true)
   }
  }
  const read=float?p=>v.getFloat32(p,true):p=>v.getInt16(p,true)/32768
  const w={rate,frames,data:0,channels,sampleBytes,stride,read,float}
  const expected=old(w);assert.deepEqual(next(w),expected)
  for(let i=0;i<3;i++){old(w);next(w)}
  const a=[],b=[]
  for(let i=0;i<9;i++){
   for(const [fn,samples] of i%2?[[next,b],[old,a]]:[[old,a],[next,b]]){
    const t=performance.now(),obtained=fn(w);samples.push(performance.now()-t)
    assert.deepEqual(obtained,expected)
   }
  }
  const median=x=>x.sort((a,b)=>a-b)[4].toFixed(2)
  console.log(channels+'ch '+(float?'float32':'PCM16'),median(a)+' → '+median(b)+' ms')
 }
}
