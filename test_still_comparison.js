const test=require('node:test'),assert=require('node:assert/strict')
const {compareStillPixels,isPossibleCaret}=require('./image_privacy')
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

test('flags a dense caret-shaped change without dropping pixels',()=>{
 const a=new Uint8Array(20*100*4),b=a.slice()
 for(let y=4;y<20;y++)b[(y*20+1)*4]=255
 const result=compareStillPixels(a,b,20,100)
 assert.equal(result.count,16)
 assert.equal(isPossibleCaret(result),true)
 for(const [width,height,count] of [[4,16,64],[1,7,7],[1,81,81],[3,20,30]])
  assert.equal(isPossibleCaret({count,bounds:{width,height}}),false)
 assert.equal(isPossibleCaret({count:0,bounds:null}),false)
})

test('sparse groups bridge one pixel but do not wrap at image edges or alter totals',()=>{
 const w=12,h=10,a=new Uint8Array(w*h*4),b=a.slice()
 for(const [x,y] of [[1,1],[3,3],[11,4],[0,5]])b[(y*w+x)*4]=255
 const detailed=compareStillPixels(a,b,w,h,0,true)
 const {groups,groupCount,...report}=detailed
 assert.equal(groupCount,3)
 assert.deepEqual(groups,[{count:2,x:1,y:1,width:3,height:3},
  {count:1,x:11,y:4,width:1,height:1},{count:1,x:0,y:5,width:1,height:1}])
 assert.deepEqual(report,compareStillPixels(a,b,w,h,0))
 const full=new Uint8Array(100*100*4)
 assert.equal(compareStillPixels(full,full.map(()=>255),100,100,0,true).groups,undefined)
})
