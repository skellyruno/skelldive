/* Local processing only. No file contents go to the Python service. */
async function compareStillFiles(files,threshold,selection){
 if(!Array.isArray(files)||files.length!==2||files.some(f=>!(f instanceof File)||f.size>20*1024*1024||f.size<33))
  throw Error('Choose two PNGs up to 20 MiB each.')
 if(typeof OffscreenCanvas!=='function')throw Error('Pixel comparison is not available on this renderer.')
 importScripts('/image_privacy.js')
 const [first,second]=await Promise.all(files.map(async file=>pngDimensions(await file.slice(0,33).arrayBuffer())))
 if(first.width!==second.width||first.height!==second.height)throw Error('Choose PNGs with the same dimensions; images are not resized.')
 const {width,height}=first
 if(width*height>8388608)throw Error('Choose PNGs up to 8,388,608 pixels each.')
 const box=stillComparisonRegion(selection,width,height)
 async function pixels(file){
  const bitmap=await createImageBitmap(file)
  let canvas
  try{canvas=new OffscreenCanvas(box.width,box.height)}catch(error){bitmap.close();throw error}
  try{
   if(bitmap.width!==width||bitmap.height!==height)throw Error('PNG dimensions could not be verified.')
   const ctx=canvas.getContext('2d',{willReadFrequently:true})
   if(!ctx)throw Error('Pixel comparison is not available.')
   ctx.drawImage(bitmap,box.x,box.y,box.width,box.height,0,0,box.width,box.height)
   return ctx.getImageData(0,0,box.width,box.height).data
  }finally{bitmap.close();canvas.width=canvas.height=0}
 }
 const before=await pixels(files[0]),after=await pixels(files[1])
 const report=compareStillPixels(before,after,box.width,box.height,threshold)
 if(report.bounds){report.bounds.x+=box.x;report.bounds.y+=box.y}
 return report
}
onmessage=async ({data})=>{
 try{
  if(data.kind==='still'){postMessage({report:await compareStillFiles(data.files,data.threshold,data.box)});return}
  const files=data.files, max=128*1024*1024
  if(!Array.isArray(files)||files.length!==(data.kind==='pair'?2:1)||files.some(f=>!(f instanceof File)||f.size>max||f.size<1))throw new Error('Choose valid files up to 128 MiB each.')
  if(data.kind==='pair'){
   if(files.some(f=>!/\.wav$/i.test(f.name)))throw new Error('Choose two WAV files.')
   importScripts('/studio.js')
   const [a,b]=await Promise.all(files.map(f=>f.arrayBuffer()))
   postMessage({report:wavePairReport(a,b)});return
  }
  const f=files[0],wav=/\.wav$/i.test(f.name),plugin=/\.vst3$/i.test(f.name)
  if(data.kind==='speech'&&!wav)throw new Error('Choose a WAV for speech boundaries.')
  if(!wav&&!plugin)throw new Error('Choose WAV or the Windows .vst3 binary.')
  const bytes=await f.arrayBuffer()
  if(data.kind==='speech'){
   importScripts('/studio.js','/speech_boundary.js')
   postMessage({report:speechRegionReport(bytes)});return
  }
  if(wav){importScripts('/studio.js');postMessage({report:waveReport(bytes)});return}
  importScripts('/vst_report.js');postMessage({report:await pluginReport(bytes)})
 }catch(e){postMessage({error:e instanceof RangeError?'Unexpected or incomplete file.':e.message||'File could not be read.'})}
}
