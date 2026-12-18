const test=require('node:test'),assert=require('node:assert/strict')
const {compareStillPixels}=require('./image_privacy')
test('still comparison counts RGB threshold and alpha independently, with a bounding rectangle',()=>{
 const a=Uint8ClampedArray.from([0,0,0,255, 0,0,0,255, 0,0,0,255, 0,0,0,255]),b=a.slice()
 b[2]=12;b[4]=13;b[11]=254
 assert.deepEqual(compareStillPixels(a,b,2,2),{count:2,total:4,bounds:{x:0,y:0,width:2,height:2}})
 assert.equal(compareStillPixels(a,b,2,2,0).count,3)
})
test('equal pictures return no bounding rectangle; isolated edits use pixel coordinates',()=>{
 const a=new Uint8ClampedArray(36),b=a.slice()
 assert.deepEqual(compareStillPixels(a,b,3,3),{count:0,total:9,bounds:null})
 b[28]=13
 assert.deepEqual(compareStillPixels(a,b,3,3).bounds,{x:1,y:2,width:1,height:1})
})
test('rejects wrong lengths, invalid dimensions, excessive size, or invalid tolerance',()=>{
 for(const [a,b,w,h,t] of [[[],[],2,2,0],[[],[],0,1,0],[[],[],1,1.5,0],[[],[],4096,4096,12],[[],[],1,1,-1]])
  assert.throws(()=>compareStillPixels(a,b,w,h,t),/invalid/)
})

test('optional region includes right and bottom edges but never silently clips',()=>{
 const {stillComparisonRegion}=require('./image_privacy')
 assert.deepEqual(stillComparisonRegion(null,10,10),{x:0,y:0,width:10,height:10})
 assert.deepEqual(stillComparisonRegion({x:6,y:7,width:4,height:3},10,10),{x:6,y:7,width:4,height:3})
 for(const box of [{x:-1,y:0,width:1,height:1},{x:8,y:0,width:3,height:1},
   {x:0,y:3.2,width:1,height:1},{x:0,y:0,width:0,height:1},{x:0,y:0,width:NaN,height:1}]){
  assert.throws(()=>stillComparisonRegion(box,10,10),/entirely inside/)
 }
})

test('aligned words and unaligned channels return identical results',()=>{
 const w=17,h=9,n=w*h*4
 const alignedA=Uint8ClampedArray.from({length:n},(_,i)=>(i*23+i%31)%256)
 const alignedB=alignedA.slice()
 for(let i=0;i<n;i+=17)alignedB[i]^=127
 alignedB[n-1]^=1
 const offsetA=new Uint8ClampedArray(n+1).subarray(1)
 const offsetB=new Uint8ClampedArray(n+3).subarray(3)
 offsetA.set(alignedA);offsetB.set(alignedB)
 for(const threshold of [0,12,255]){
  const expected=compareStillPixels(Array.from(alignedA),Array.from(alignedB),w,h,threshold)
  assert.deepEqual(compareStillPixels(alignedA,alignedB,w,h,threshold),expected)
  assert.deepEqual(compareStillPixels(offsetA,offsetB,w,h,threshold),expected)
 }
})
