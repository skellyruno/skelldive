/* Chromium verifies UI states with a mocked Electron bridge, not inference. */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process'),path=require('node:path')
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
   navigator.mediaDevices.enumerateDevices=async()=>window.testInputs
   window.skellWorkspace={onIntake(){},requestMicrophone(){window.micRequests++;return false},offlineFiles(){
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
  assert.deepEqual(errors,[])
  assert.ok(posts.every(raw=>raw.kind==='ping'))
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  console.log('Chromium: desktop-only inventory, partial ZIP help, all-present boundary, retry error, no model requests.')
 }finally{await browser?.close();proc.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
