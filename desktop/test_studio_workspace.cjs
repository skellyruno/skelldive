/* Run with Playwright installed and CHROMIUM_BIN pointing at Chromium.
 * Optional SKELLDIVE_TEST_VST3 points to an owned Windows VST3 binary.
 */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const path=require('node:path')
function wave(scale,frames=2048,rate=48000){
 const b=Buffer.alloc(44+frames*4)
 for(const [p,x] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])b.write(x,p)
 b.writeUInt32LE(b.length-8,4);b.writeUInt32LE(16,16);b.writeUInt16LE(3,20);b.writeUInt16LE(1,22)
 b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*4,28);b.writeUInt16LE(4,32);b.writeUInt16LE(32,34);b.writeUInt32LE(frames*4,40)
 for(let i=0;i<frames;i++)b.writeFloatLE((i%2===0?.5:-.25)*scale,44+4*i)
 return b
}
;(async()=>{
 const server=spawn(process.env.SKELLDIVE_DEV_PYTHON||'python3',['app.py','--no-browser'],{cwd:path.resolve(__dirname,'..')})
 let browser
 try{
  const url=(await new Promise((res,rej)=>{server.stdout.once('data',res);server.once('error',rej);server.once('exit',n=>rej(Error('Server exited '+n)))})).toString().trim()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN})
  const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[],outgoing=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{const u=new URL(r.url());if(u.origin!==new URL(url).origin||r.method()==='POST')outgoing.push(r.url())})
  await p.goto(url);await p.getByRole('button',{name:'Studio',exact:true}).click()
  await p.getByLabel('A · Reference WAV').setInputFiles({name:'A.wav',mimeType:'audio/wav',buffer:wave(1)})
  await p.getByLabel('B · Candidate WAV').setInputFiles({name:'B.wav',mimeType:'audio/wav',buffer:wave(.5)})
  await p.getByRole('button',{name:'Compare WAVs'}).click()
  await p.getByText(/Gain-matched residual RMS\s+−∞ dBFS/).waitFor()
  await p.getByLabel('B · Candidate WAV').setInputFiles({name:'wrong.wav',mimeType:'audio/wav',buffer:wave(.5,2048,44100)})
  assert.equal(await p.getByText(/Gain-matched residual RMS/).count(),0,'prior result must clear as soon as the input changes')
  await p.getByText('WAV selection changed').waitFor()
  await p.getByRole('button',{name:'Compare WAVs'}).click()
  await p.getByText('Export A and B at the same sample rate and channel count.').waitFor()
  await p.getByLabel('Choose WAV or VST3').setInputFiles({name:'single.wav',mimeType:'audio/wav',buffer:wave(1)})
  await p.getByText(/Sample-domain measurements only/).waitFor()
  if(process.env.SKELLDIVE_TEST_VST3){
   await p.getByLabel('Choose WAV or VST3').setInputFiles(process.env.SKELLDIVE_TEST_VST3)
   await p.getByText(/GetPluginFactory\s+local executable RVA/).waitFor()
   await p.getByText(/Static import libraries\s+/).waitFor()
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(errors,[]);assert.deepEqual(outgoing,[])
  console.log('Chromium Studio passed: local worker WAV single and A/B, wrong-rate rejection, stale report clearing, mobile layout, no upload'+(process.env.SKELLDIVE_TEST_VST3?', and owned VST3 inspection.':'.'))
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
