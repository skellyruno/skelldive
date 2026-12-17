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
