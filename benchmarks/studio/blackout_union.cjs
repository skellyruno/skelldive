// node benchmarks/studio/blackout_union.cjs /absolute/path/to/baseline/image_privacy.js
const assert=require('node:assert/strict'),path=require('node:path')
const before=require(path.resolve(process.argv[2])),after=require('../../image_privacy')
const edge=2048,median=x=>x.sort((a,b)=>a-b)[Math.floor(x.length/2)]
for(const n of [1,24]){
 const rects=Array.from({length:n},(_,i)=>({x:i*17,y:i*11,width:1200,height:1000}))
 const expected=new Uint8ClampedArray(edge*edge*4).fill(99),a=expected.slice(),b=expected.slice()
 before.blackoutBitmap(expected,edge,edge,rects)
 const times=[[],[]]
 for(let i=0;i<14;i++)for(const k of [i%2,1-i%2]){
  const library=k?after:before,pixels=k?b:a
  pixels.fill(99)
  const start=performance.now()
  library.blackoutBitmap(pixels,edge,edge,rects)
  const elapsed=performance.now()-start
  assert.equal(Buffer.compare(Buffer.from(pixels.buffer),Buffer.from(expected.buffer)),0)
  if(i>=3)times[k].push(elapsed)
 }
 console.log(n+' regions: '+times.map(t=>median(t).toFixed(3)).join(' → ')+' ms (identical RGBA)')
}
