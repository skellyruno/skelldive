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
 // Fill only the union of rectangles. Pack RGBA as one word where alignment permits.
 const blackWord=new Uint32Array(Uint8Array.of(0,0,0,255).buffer)[0]
 const packed=ArrayBuffer.isView(bitmap)&&bitmap.BYTES_PER_ELEMENT===1&&bitmap.byteOffset%4===0
  ?new Uint32Array(bitmap.buffer,bitmap.byteOffset,width*height):null
 function fill(row,left,right){
  if(packed){packed.fill(blackWord,row+left,row+right);return}
  for(let p=(row+left)*4,end=(row+right)*4;p<end;p+=4){
   bitmap[p]=bitmap[p+1]=bitmap[p+2]=0;bitmap[p+3]=255
  }
 }
 if(boxes.length===1){
  const {x,y,width:w,height:h}=boxes[0]
  for(let r=y;r<y+h;r++)fill(r*width,x,x+w)
  return 1
 }
 boxes.sort((a,b)=>a.x-b.x)
 const top=Math.min(...boxes.map(b=>b.y)),bottom=Math.max(...boxes.map(b=>b.y+b.height))
 for(let y=top;y<bottom;y++){
  const row=y*width
  let left=-1,right=-1
  for(const b of boxes){
   if(y<b.y||y>=b.y+b.height)continue
   if(b.x<=right){right=Math.max(right,b.x+b.width);continue}
   if(left>=0)fill(row,left,right)
   left=b.x;right=b.x+b.width
  }
  if(left>=0)fill(row,left,right)
 }
 return boxes.length
}

// Draft 3's Tesseract word-box parser and Unicode token matching, narrowed
// to explicit, exact search of a sidecar from the selected screenshot.
const TSV_LIMIT=1024*1024
function ocrToken(text){return text.normalize('NFKC').toLowerCase().normalize('NFD').replace(/\p{M}+/gu,'').replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu,'')}
function parseScreenshotTsv(tsv,{width,height}){
 if(typeof tsv!=='string'||tsv.length>TSV_LIMIT)throw Error('Choose a TSV no larger than 1 MiB.')
 const [header,...rows]=tsv.replace(/^\uFEFF/,'').split(/\r?\n/)
 if(header!=='level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext')
  throw Error('Choose a Tesseract TSV with its column header.')
 let page=false
 const words=[]
 for(const row of rows){
  if(!row)continue
  const c=row.split('\t')
  if(c[0]==='1'){
   if(page||c.length!==12||c[1]!=='1'||c.slice(2,8).some(v=>v!=='0')||c[8]!==String(width)||c[9]!==String(height))
    throw Error('Use a single-page TSV from this PNG at its original size.')
   page=true;continue
  }
  if(c[0]!=='5')continue
  if(!page||c[1]!=='1')throw Error('Use a single-page TSV from this PNG.')
  if(c.length!==12||!c.slice(2,10).every(v=>/^\d{1,6}$/.test(v)))continue
  const [block,par,line,ordinal,x,y,w,h]=c.slice(2,10).map(Number)
  const conf=Number(c[10]),token=ocrToken(c[11].trim())
  if(!block||!par||!line||!ordinal||w<3||h<3||x+w>width||y+h>height||!(conf>=25&&conf<=100)||!token||/\s/.test(token))continue
  words.push({key:[block,par,line].join(':'),ordinal,x,y,width:w,height:h,token})
 }
 if(!page)throw Error('Could not verify the TSV page size.')
 return words
}
function findScreenshotText(words,query){
 const terms=query.trim().split(/\s+/).map(ocrToken).filter(Boolean)
 if(!terms.length||terms.length>12||query.length>128)return []
 const result=[]
 for(let i=0;i<=words.length-terms.length&&result.length<32;i++){
  const first=words[i]
  if(!terms.every((t,j)=>words[i+j].token===t&&words[i+j].key===first.key&&words[i+j].ordinal===first.ordinal+j))continue
  const nearby=words.slice(i,i+terms.length)
  const x=Math.min(...nearby.map(b=>b.x)),y=Math.min(...nearby.map(b=>b.y))
  result.push({x,y,width:Math.max(...nearby.map(b=>b.x+b.width))-x,height:Math.max(...nearby.map(b=>b.y+b.height))-y})
 }
 return result
}
if(typeof module!=='undefined')module.exports={pngDimensions,clippedBox,blackoutBitmap,parseScreenshotTsv,findScreenshotText}

// LocalDive Draft 4 color threshold; still files only, no capture or UI inference.
function compareStillPixels(before,after,width,height,threshold=12,groupSparse=false){
 const total=width*height
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>4096||height>4096||total>8388608||
    !Number.isInteger(threshold)||threshold<0||threshold>255||
    before?.length!==total*4||after?.length!==total*4)throw Error('Screenshots have invalid pixel data.')
 const points=groupSparse?new Set():null
 let count=0,left=width,top=height,right=0,bottom=0
 // Packed equality is endian-independent; inspect channels only when the words differ.
 const packed=p=>ArrayBuffer.isView(p)&&p.BYTES_PER_ELEMENT===1&&p.byteOffset%4===0
 const usePacked=packed(before)&&packed(after)
 const wordsA=usePacked?new Uint32Array(before.buffer,before.byteOffset,total):null
 const wordsB=usePacked?new Uint32Array(after.buffer,after.byteOffset,total):null
 for(let y=0,i=0;y<height;y++){
  let rowChanged=false
  for(let x=0;x<width;x++,i++){
   if(usePacked&&wordsA[i]===wordsB[i])continue
   const k=i*4
   if((!usePacked||threshold!==0)&&Math.abs(before[k]-after[k])<=threshold&&
      Math.abs(before[k+1]-after[k+1])<=threshold&&Math.abs(before[k+2]-after[k+2])<=threshold&&before[k+3]===after[k+3])continue
   count++;rowChanged=true
   if(points&&count<=5000)points.add(i)
   if(x<left)left=x
   if(x>=right)right=x+1
  }
  if(rowChanged){
   if(y<top)top=y
   bottom=y+1
  }
 }
 const report={count,total,bounds:count?{x:left,y:top,width:right-left,height:bottom-top}:null}
 if(points&&count<=5000)Object.assign(report,sparseChangeGroups(points,width,height))
 return report
}
// LocalDive Draft 4 _pieces: join changes separated by at most one pixel,
// including diagonals. Keep all pixel counts; group hints never suppress pixels.
function sparseChangeGroups(points,width,height){
 const groups=[]
 for(const start of points){
  points.delete(start)
  const queue=[start]
  let left=width,right=0,top=height,bottom=0
  for(let j=0;j<queue.length;j++){
   const i=queue[j],x=i%width,y=Math.floor(i/width)
   left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1)
   for(let ny=Math.max(0,y-2);ny<=Math.min(height-1,y+2);ny++)
    for(let nx=Math.max(0,x-2);nx<=Math.min(width-1,x+2);nx++){
     const n=ny*width+nx
     if(points.delete(n))queue.push(n)
    }
  }
  groups.push({count:queue.length,x:left,y:top,width:right-left,height:bottom-top})
 }
 return {groupCount:groups.length,groups:groups.sort((a,b)=>b.count-a.count||a.y-b.y||a.x-b.x).slice(0,8)}
}
// A visual clue only: do not suppress pixels or infer that an action succeeded.
function isPossibleCaret({count,bounds}){
 return Boolean(bounds&&bounds.width<=3&&bounds.height>=8&&bounds.height<=80&&
   count>=bounds.width*bounds.height*0.75)
}
function stillComparisonRegion(region,width,height){
 if(region==null)return {x:0,y:0,width,height}
 const {x,y,width:w,height:h}=region
 if(![x,y,w,h].every(Number.isSafeInteger)||x<0||y<0||w<1||h<1||
    x>width-w||y>height-h)throw Error('Enter a whole-pixel region entirely inside both PNGs.')
 return {x,y,width:w,height:h}
}
if(typeof module!=='undefined')Object.assign(module.exports,{compareStillPixels,stillComparisonRegion,isPossibleCaret})
