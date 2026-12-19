/* Run with Playwright installed and CHROMIUM_BIN pointing at Chromium.
 * Optional SKELLDIVE_TEST_VST3 points to an owned Windows VST3 binary.
 */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const path=require('node:path')
const fs=require('node:fs/promises')
function wave(scale,frames=2048,rate=48000){
 const b=Buffer.alloc(44+frames*4)
 for(const [p,x] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])b.write(x,p)
 b.writeUInt32LE(b.length-8,4);b.writeUInt32LE(16,16);b.writeUInt16LE(3,20);b.writeUInt16LE(1,22)
 b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*4,28);b.writeUInt16LE(4,32);b.writeUInt16LE(32,34);b.writeUInt32LE(frames*4,40)
 for(let i=0;i<frames;i++)b.writeFloatLE((i%2===0?.5:-.25)*scale,44+4*i)
 return b
}
function rightOnlyWave(){
 const frames=14400,rate=48000,b=Buffer.alloc(44+frames*8)
 wave(0,1,rate).copy(b,0,0,44)
 b.writeUInt32LE(b.length-8,4);b.writeUInt16LE(2,22)
 b.writeUInt32LE(rate*8,28);b.writeUInt16LE(8,32);b.writeUInt32LE(frames*8,40)
 for(let i=4800;i<9600;i++)b.writeFloatLE(i%2===0?.2:-.2,48+i*8)
 return b
}
function paddedPcm(){
 const b=Buffer.alloc(76)
 for(const [p,x] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[60,'data']])b.write(x,p)
 b.writeUInt32LE(68,4);b.writeUInt32LE(40,16)
 b.writeUInt16LE(0xfffe,20);b.writeUInt16LE(1,22)
 b.writeUInt32LE(48000,24);b.writeUInt32LE(192000,28)
 b.writeUInt16LE(4,32);b.writeUInt16LE(32,34);b.writeUInt16LE(22,36)
 b.writeUInt16LE(24,38); Buffer.from('0100000000001000800000aa00389b71','hex').copy(b,44)
 b.writeUInt32LE(8,64);b.writeInt32LE(-0x80000000,68);b.writeInt32LE(0x7fffff00,72)
 return b
}
;(async()=>{
 const server=spawn(process.env.SKELLDIVE_DEV_PYTHON||'python3',['app.py','--no-browser'],{cwd:path.resolve(__dirname,'..')})
 let browser
 try{
  const url=(await new Promise((res,rej)=>{server.stdout.once('data',res);server.once('error',rej);server.once('exit',n=>rej(Error('Server exited '+n)))})).toString().trim()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN})
  const p=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true}),errors=[],outgoing=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{const u=new URL(r.url());if(u.origin!==new URL(url).origin||r.method()==='POST')outgoing.push(r.url())})
  await p.goto(url);await p.getByRole('button',{name:'Studio',exact:true}).click()
  await p.getByLabel('A · Reference WAV').setInputFiles({name:'A.wav',mimeType:'audio/wav',buffer:wave(1)})
  await p.getByRole('button',{name:'Compare WAVs'}).click()
  await p.getByText('Choose candidate WAV B',{exact:true}).waitFor()
  assert.equal(await p.locator('#studio-b').evaluate(el=>el===document.activeElement),true)
  await p.getByLabel('B · Candidate WAV').setInputFiles({name:'B.wav',mimeType:'audio/wav',buffer:Buffer.concat([wave(.5),Buffer.alloc(2048,0xff)])})
  await p.getByRole('button',{name:'Compare WAVs'}).click()
  await p.getByText(/Gain-matched residual RMS\s+−∞ dBFS/).waitFor()
  const save=p.getByRole('button',{name:'Save analysis report'})
  await save.waitFor({timeout:2500})
  const [download]=await Promise.all([p.waitForEvent('download'),save.click()])
  const evidence=await fs.readFile(await download.path(),'utf8')
  assert.equal(download.suggestedFilename(),'SkellDive-WAV-comparison.txt')
  assert.match(evidence,/Gain-matched residual RMS\s+−∞ dBFS/)
  assert.doesNotMatch(evidence,/A\.wav|B\.wav/)
  await p.getByLabel('B · Candidate WAV').setInputFiles({name:'extra.wav',mimeType:'audio/wav',buffer:wave(.5,4096)})
  await p.getByRole('button',{name:'Compare WAVs'}).click()
  await p.getByText(/B unmatched tail\s+2,048 frames · 0\.043 s/).waitFor()
  await p.getByText(/Unmatched tail sample peak \/ RMS/).waitFor()
  await p.getByLabel('B · Candidate WAV').setInputFiles({name:'wrong.wav',mimeType:'audio/wav',buffer:wave(.5,2048,44100)})
  assert.equal(await p.getByText(/Gain-matched residual RMS/).count(),0,'prior result must clear as soon as the input changes')
  await p.getByText('WAV selection changed').waitFor()
  assert.equal(await save.count(),0)
  await p.getByRole('button',{name:'Compare WAVs'}).click()
  await p.getByText('Export A and B at the same sample rate and channel count.').waitFor()
  await p.getByLabel('B · Candidate WAV').setInputFiles({name:'renamed.wav',mimeType:'audio/wav',buffer:Buffer.alloc(44)})
  await p.getByRole('button',{name:'Compare WAVs'}).click()
  await p.getByText('Candidate WAV B: choose a complete RIFF/WAVE file.',{exact:true}).waitFor()
  assert.equal(await save.count(),0)
  assert.equal(await p.locator('#file').evaluate(el=>Number(getComputedStyle(el).opacity)===1&&el.getBoundingClientRect().width>100),true)
  await p.getByLabel('Choose WAV or VST3').setInputFiles({name:'single.wav',mimeType:'audio/wav',buffer:wave(1)})
  await p.getByText(/Sample-domain measurements only/).waitFor()
  await p.getByLabel('Choose WAV or VST3').setInputFiles({name:'padded.wav',mimeType:'audio/wav',buffer:paddedPcm()})
  await p.getByText(/24-bit PCM in 32-bit storage/).waitFor()
  await p.getByText(/Full-scale samples\s+2/).waitFor()
  if(process.env.SKELLDIVE_TEST_VST3){
   await p.getByLabel('Choose WAV or VST3').setInputFiles(process.env.SKELLDIVE_TEST_VST3)
   await p.getByText(/GetPluginFactory\s+local executable RVA/).waitFor()
   await p.getByText(/Static import libraries\s+/).waitFor()
  }
  await p.getByLabel('A · Reference WAV').setInputFiles({name:'right.wav',mimeType:'audio/wav',buffer:rightOnlyWave()})
  await p.getByRole('button',{name:'Find regions in A'}).click()
  await p.getByText(/stereo, louder channel per window.*0\.100 s to 0\.200 s/s).waitFor()
  await p.getByText(/Detected spans: 1 · 0\.100 s of 0\.300 s \(33\.3%/).waitFor()
  await p.getByText(/Highest window RMS: -13\.98 dBFS/).waitFor()
  const [speechDownload]=await Promise.all([p.waitForEvent('download'),save.click()])
  assert.match(await fs.readFile(await speechDownload.path(),'utf8'),/Detected spans: 1/)
  assert.doesNotMatch(await fs.readFile(await speechDownload.path(),'utf8'),/right\.wav/)
  const markers=p.getByRole('button',{name:'Save regions as CSV'})
  const [csv]=await Promise.all([p.waitForEvent('download'),markers.click()])
  assert.equal(csv.suggestedFilename(),'SkellDive-speech-regions.csv')
  assert.match(await fs.readFile(await csv.path(),'utf8'),/^region,start_frame,end_frame_exclusive,sample_rate_hz,start_seconds,end_seconds\r\n1,4800,9600,48000,0\.100000000,0\.200000000\r\n$/)
  await p.getByLabel('A · Reference WAV').setInputFiles({name:'silent.wav',mimeType:'audio/wav',buffer:wave(0,8000)})
  assert.equal(await markers.count(),0)
  await p.getByRole('button',{name:'Find regions in A'}).click()
  await p.getByText(/No sustained active region detected/).waitFor()
  assert.equal(await markers.count(),0)
  // A nonresponsive worker must not keep the workspace busy or publish late results.
  await p.evaluate(()=>{
   const WorkerClass=window.Worker, later=window.setTimeout
   window.Worker=class {
    postMessage(){window.lateStudioResult=()=>this.onmessage({data:{report:'Unexpected late result'}})}
    terminate(){window.studioWorkerStopped=true}
   }
   window.setTimeout=(fn,ms,...args)=>{
    if(ms===30000)window.fireStudioTimeout=fn
    return later(fn,ms,...args)
   }
   window.restoreStudioWorker=()=>{window.Worker=WorkerClass;window.setTimeout=later}
  })
  const speech=p.getByRole('button',{name:'Find regions in A'})
  await speech.click()
  await p.evaluate(()=>window.fireStudioTimeout())
  await p.getByText('Analysis took too long. Your WAV selections are still here; you can retry.').waitFor()
  assert.equal(await p.locator('#studio-cancel').isVisible(),false)
  assert.equal(await p.locator('#studio-a').evaluate(el=>el.files.length),1)
  assert.equal(await p.evaluate(()=>window.studioWorkerStopped),true)
  await p.evaluate(()=>{window.lateStudioResult();window.restoreStudioWorker()})
  assert.equal(await p.getByText('Unexpected late result').count(),0)
  assert.equal(await save.count(),0)
  await speech.click()
  await p.getByText(/No sustained active region detected/).waitFor()
  const support=p.getByText('Redact support text',{exact:true})
  await support.click()
  const source=p.locator('#privacy-text'), exact=p.locator('#privacy-exact'), reviewed=p.locator('#privacy-text-output')
  await source.fill('password: test-only-fake\nStorage AccountKey=fixture-canary;AccountName=fixture')
  await exact.fill('test-only-fake')
  await p.getByRole('button',{name:'Preview redaction'}).click()
  assert.match(await reviewed.inputValue(),/AccountKey=\[redacted\];AccountName=fixture/)
  assert.doesNotMatch(await reviewed.inputValue(),/fixture-canary|test-only-fake/)
  await support.click()
  await p.waitForFunction(()=>document.querySelector('#privacy-download-text').disabled,{},{timeout:2500})
  await support.click()
  assert.deepEqual(await Promise.all([source.inputValue(),exact.inputValue(),reviewed.inputValue()]),['','',''])
  assert.equal(await p.locator('#studio-a').evaluate(e=>e.files.length),1,'switching Studio tools keeps selected WAVs')
  await p.getByRole('button',{name:'Knowledge',exact:true}).click()
  await p.getByRole('button',{name:'Studio',exact:true}).click()
  assert.equal(await save.count(),0)
  assert.deepEqual(await p.evaluate(()=>['file','studio-a','studio-b'].map(id=>document.getElementById(id).files.length)),[0,0,0])
  await p.getByRole('button',{name:'Compare WAVs'}).click()
  await p.getByText('Choose both WAVs',{exact:true}).waitFor()
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(errors,[]);assert.deepEqual(outgoing,[])
  console.log('Chromium Studio passed: local worker WAV single and A/B, wrong-rate rejection, stale report clearing, mobile layout, no upload'+(process.env.SKELLDIVE_TEST_VST3?', and owned VST3 inspection.':'.'))
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
