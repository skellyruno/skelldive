const a=require('node:assert/strict'),{test}=require('node:test')
const {pngDimensions,clippedBox,blackoutBitmap}=require('./image_privacy')
test('bounds read from PNG header, oversized refused before decode',()=>{
 const b=new ArrayBuffer(33),d=new DataView(b)
 d.setUint32(0,0x89504e47);d.setUint32(4,0x0d0a1a0a);d.setUint32(8,13);d.setUint32(12,0x49484452)
 d.setUint32(16,400);d.setUint32(20,250);a.deepEqual(pngDimensions(b),{width:400,height:250})
 d.setUint32(20,4097);a.throws(()=>pngDimensions(b),/4096/)
 a.throws(()=>pngDimensions(new ArrayBuffer(12)),/PNG/)
})
test('clip outward, and mask the full RGBA pixels with opaque black',()=>{
 const box=clippedBox({x:-.1,y:.9,width:1.2,height:1.1},4,4)
 a.deepEqual(box,{x:0,y:0,width:2,height:2})
 const x=new Uint8ClampedArray(4*4*4).fill(89)
 a.equal(blackoutBitmap(x,4,4,[box]),1)
 a.deepEqual([...x.slice(0,12)],[0,0,0,255,0,0,0,255,89,89,89,89])
 a.deepEqual([...x.slice(32,36)],[89,89,89,89])
})
test('invalid second box prevents any partial mutation',()=>{
 const x=new Uint8ClampedArray(4*4*4).fill(89)
 a.throws(()=>blackoutBitmap(x,4,4,[{x:0,y:0,width:1,height:1},{x:99,y:99,width:1,height:1}]))
 a.ok(x.every(v=>v===89))
 a.throws(()=>blackoutBitmap(x,4,4,[]))
 a.equal(clippedBox({x:5,y:5,width:1,height:1},4,4,2),null)
})


test('overlapping and separated rectangles match the reference mask in aligned or unaligned storage',()=>{
 const w=13,h=11
 const rects=[{x:-1,y:1,width:8,height:5},{x:4,y:3,width:9,height:7},{x:9,y:0,width:8,height:5},{x:0,y:9,width:5,height:9}]
 const initial=Uint8ClampedArray.from({length:w*h*4},(_,i)=>(i*17+63)%256)
 const expected=initial.slice()
 for(const box of rects){
  const b=clippedBox(box,w,h)
  for(let y=b.y;y<b.y+b.height;y++)for(let x=b.x;x<b.x+b.width;x++)expected.set([0,0,0,255],(y*w+x)*4)
 }
 const aligned=initial.slice(),unaligned=new Uint8Array(initial.length+2).fill(129)
 unaligned.set(initial,1)
 a.equal(blackoutBitmap(aligned,w,h,rects),rects.length)
 a.equal(blackoutBitmap(unaligned.subarray(1,-1),w,h,rects),rects.length)
 a.deepEqual(aligned,expected)
 a.deepEqual([...unaligned.subarray(1,-1)],[...expected])
 a.equal(unaligned[0],129);a.equal(unaligned.at(-1),129)
})
