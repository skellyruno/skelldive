// Opendive Draft 3 frameGuard blackoutBitmap, applied only to a file the user selects.
const MAX_SIDE=4096, MAX_AREAS=32
function pngDimensions(bytes){
 const d=new DataView(bytes)
 if(d.byteLength<33||d.getUint32(0)!==0x89504e47||d.getUint32(4)!==0x0d0a1a0a||
    d.getUint32(8)!==13||d.getUint32(12)!==0x49484452)throw Error('Choose a PNG screenshot.')
 const width=d.getUint32(16),height=d.getUint32(20)
 if(!width||!height||width>MAX_SIDE||height>MAX_SIDE)throw Error('Choose a PNG no larger than 4096 × 4096.')
 return {width,height}
}
function clippedBox(box,width,height,padding=0){
 if(!box||![box.x,box.y,box.width,box.height,padding].every(Number.isFinite)||
    box.width<=0||box.height<=0||padding<0)return null
 if(box.x>=width||box.y>=height||box.x+box.width<=0||box.y+box.height<=0)return null
 const x1=Math.max(0,Math.floor(box.x-padding)),y1=Math.max(0,Math.floor(box.y-padding))
 const x2=Math.min(width,Math.ceil(box.x+box.width+padding)),y2=Math.min(height,Math.ceil(box.y+box.height+padding))
 return x2>x1&&y2>y1?{x:x1,y:y1,width:x2-x1,height:y2-y1}:null
}
function blackoutBitmap(bitmap,width,height,rects){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||
    width>MAX_SIDE||height>MAX_SIDE||bitmap?.length!==width*height*4||
    !Array.isArray(rects)||rects.length<1||rects.length>MAX_AREAS)throw Error('Cannot redact those regions.')
 const boxes=rects.map(b=>clippedBox(b,width,height))
 if(boxes.some(b=>!b))throw Error('Each region must intersect the image.')
 for(const area of boxes)
  for(let y=area.y;y<area.y+area.height;y++)
   for(let x=area.x;x<area.x+area.width;x++){
     const i=(y*width+x)*4
     bitmap[i]=bitmap[i+1]=bitmap[i+2]=0;bitmap[i+3]=255
   }
 return boxes.length
}
if(typeof module!=='undefined')module.exports={pngDimensions,clippedBox,blackoutBitmap}
