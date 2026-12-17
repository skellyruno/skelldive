/* Local processing only. No file contents go to the Python service. */
onmessage=async ({data})=>{
 try{
  const files=data.files, max=128*1024*1024
  if(!Array.isArray(files)||files.length!==(data.kind==='pair'?2:1)||files.some(f=>!(f instanceof File)||f.size>max||f.size<1))throw new Error('Choose valid files up to 128 MiB each.')
  if(data.kind==='pair'){
   if(files.some(f=>!/\.wav$/i.test(f.name)))throw new Error('Choose two WAV files.')
   importScripts('/studio.js')
   if(typeof FileReaderSync==='function'){
    const reader=new FileReaderSync()
    const sources=files.map(file=>({size:file.size,read:(start,length)=>
     new DataView(reader.readAsArrayBuffer(file.slice(start,start+length)))}))
    postMessage({report:formatWavePair(compareWaveSources(...sources))});return
   }
   const [a,b]=await Promise.all(files.map(f=>f.arrayBuffer()))
   postMessage({report:wavePairReport(a,b)});return
  }
  const f=files[0],bytes=await f.arrayBuffer()
  if(data.kind==='speech'){
   if(!/\.wav$/i.test(f.name))throw new Error('Choose a WAV for speech boundaries.')
   importScripts('/studio.js','/speech_boundary.js')
   postMessage({report:speechRegionReport(bytes)});return
  }
  if(/\.wav$/i.test(f.name)){importScripts('/studio.js');postMessage({report:waveReport(bytes)});return}
  if(/\.vst3$/i.test(f.name)){importScripts('/vst_report.js');postMessage({report:await pluginReport(bytes)});return}
  throw new Error('Choose WAV or the Windows .vst3 binary.')
 }catch(e){postMessage({error:e instanceof RangeError?'Unexpected or incomplete file.':e.message||'File could not be read.'})}
}
