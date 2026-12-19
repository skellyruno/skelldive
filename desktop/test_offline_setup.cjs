/* Chromium verifies UI states with a mocked Electron bridge, not inference. */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process'),path=require('node:path')
function voiceWave(){
 const b=Buffer.alloc(32044)
 for(const [offset,label] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])b.write(label,offset)
 b.writeUInt32LE(b.length-8,4);b.writeUInt32LE(16,16)
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28)
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.writeUInt32LE(b.length-44,40)
 return b
}
;(async()=>{
 const proc=spawn(process.env.SKELLDIVE_DEV_PYTHON||'python3',['app.py','--test'],{cwd:path.resolve(__dirname,'..')})
 let browser
 try{
  const url=(await new Promise((res,rej)=>{proc.stdout.once('data',res);proc.once('error',rej);proc.once('exit',n=>rej(Error('Server stopped '+n)))})).toString().trim()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:process.env.CHROMIUM_SINGLE_PROCESS?['--no-sandbox','--single-process','--no-zygote']:[]})
  const page=await browser.newPage({viewport:{width:390,height:844}})
  const errors=[],posts=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.method()==='POST')posts.push(r.postDataJSON())})
  await page.goto(url)
  assert.equal(await page.locator('#offline-files-panel').isVisible(),false)
  await page.addInitScript(()=>{
   let checks=0
   window.testInputs=[{kind:'audioinput',deviceId:'interface',label:'Studio interface'}]
   window.micRequests=0
   window.stopRequests=0
   window.spoken=[]
   window.voiceCancels=0
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
   Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{name:'Local',lang:'en',voiceURI:'local',localService:true},{name:'Remote',lang:'en',voiceURI:'remote',localService:false}],
    addEventListener(){},speak(utterance){window.spoken.push(utterance)},cancel(){window.voiceCancels++}
   }})
   navigator.mediaDevices.enumerateDevices=async()=>window.testInputs
   window.skellWorkspace={onIntake(){},onReply(){},clearLocal(){},async chat(){return {text:'Fixture response'}},requestMicrophone(){window.micRequests++;return false},stopLocal(){window.stopRequests++},
    transcribe(){
      if(window.finishTranscript)return Promise.resolve({text:'replacement transcript'})
      return new Promise(resolve=>{window.finishTranscript=resolve})
    },offlineFiles(){
    if(++checks===3)return Promise.reject(Error('fixture denied'))
    const present={engine:true,weights:true}
    return Promise.resolve({chat:present,voice:checks===1?{engine:true,weights:false}:present})
   }}
  })
  await page.reload()
  await page.getByText('Offline chat and voice setup',{exact:true}).click()
  const button=page.getByRole('button',{name:'Check bundled files'})
  await button.click()
  await page.getByText('Chat: engine and model files present.',{exact:true}).waitFor()
  await page.getByText('Voice: model file missing.',{exact:true}).waitFor()
  await page.getByText(/Extract the full Windows portable ZIP/).waitFor()
  await button.click()
  await page.getByText(/File presence only. Model integrity/).waitFor()
  await button.click()
  await page.getByText('Bundled file check unavailable.',{exact:true}).waitFor()
  await page.getByText('Chat: not checked.',{exact:true}).waitFor()
  await page.getByLabel('What do you want to do?').fill('keep this request')
  await page.getByRole('button',{name:'Try Practice without setup'}).press('Enter')
  assert.equal(await page.locator('#board').isVisible(),true)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'boardShowHint')
  assert.equal(await page.locator('#boardCoach').isVisible(),false)
  assert.equal(await page.evaluate(()=>window.micRequests),0)
  await page.getByRole('button',{name:'Show coach hint'}).press('Enter')
  await page.locator('#boardCoach').waitFor()
  await page.getByRole('button',{name:'Back to workflow'}).click()
  assert.equal(await page.getByLabel('What do you want to do?').inputValue(),'keep this request')
  await page.getByLabel('What do you want to do?').fill('')
  await page.getByText('Record a local voice note',{exact:true}).click()
  const input=page.getByLabel('Recording device')
  await input.selectOption('interface')
  await page.evaluate(()=>{window.testInputs=[{kind:'audioinput',deviceId:'other',label:'Other microphone'}]})
  await page.getByRole('button',{name:'Refresh inputs'}).click()
  await page.getByText(/Selected input unavailable/).waitFor()
  assert.equal(await input.inputValue(),'interface')
  await page.getByRole('button',{name:'Record microphone'}).click()
  await page.getByText('Choose an available input before recording.').waitFor()
  assert.equal(await page.evaluate(()=>window.micRequests),0)
  await page.evaluate(()=>{window.testInputs=[{kind:'audioinput',deviceId:'interface',label:'Studio interface'}]})
  await page.getByRole('button',{name:'Refresh inputs'}).click()
  await page.getByText('Recording inputs updated.').waitFor()
  assert.equal(await input.inputValue(),'interface')
  assert.equal(await page.evaluate(()=>window.micRequests),0)
  const pick=page.locator('#voice-import'),transcribe=page.getByRole('button',{name:'Transcribe offline'})
  const clip=name=>({name:name+'.wav',mimeType:'audio/wav',buffer:voiceWave()})
  await pick.setInputFiles(clip('first'))
  await transcribe.click()
  await page.waitForFunction(()=>!!window.finishTranscript)
  await pick.setInputFiles(clip('second'))
  assert.equal(await page.evaluate(()=>window.stopRequests),1)
  await page.evaluate(()=>window.finishTranscript({text:'stale transcript'}))
  await transcribe.click()
  await page.getByText(/Review the transcript above/).waitFor()
  assert.equal(await page.getByLabel('What do you want to do?').inputValue(),'replacement transcript')
  await page.locator('#flow-chat').click()
  const read=page.locator('#flow-read')
  await page.getByText('Fixture response',{exact:true}).waitFor()
  assert.deepEqual(await page.locator('#flow-voice option').allTextContents(),['Local · en'])
  await read.click()
  assert.equal(await read.textContent(),'Stop reading')
  await read.click() // cancel a queued utterance before its start event
  assert.equal(await read.textContent(),'Read aloud')
  await read.click()
  await page.evaluate(()=>window.spoken[0].onerror())
  assert.equal(await read.textContent(),'Stop reading','older cancellation cannot reset a newer utterance')
  assert.ok(await page.evaluate(()=>window.spoken.every(u=>u.voice.localService)))
  await page.getByRole('button',{name:'Clear chat'}).click()
  assert.equal(await read.textContent(),'Read aloud')
  assert.equal(await page.evaluate(()=>window.voiceCancels),2)
  assert.deepEqual(errors,[])
  assert.deepEqual(posts.filter(raw=>raw.kind!=='ping'),[{kind:'templates-list'}])
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  console.log('Chromium: desktop-only inventory, partial ZIP help, all-present boundary, retry error, no model requests.')
 }finally{await browser?.close();proc.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
