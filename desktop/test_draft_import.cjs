/* Requires Playwright and a compatible Chromium. No real desktop action is invoked. */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const path=require('node:path')
const fs=require('node:fs')
function makeWave(){
 const frames=24000, b=Buffer.alloc(44+frames*2)
 for(const [p,x] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])b.write(x,p)
 b.writeUInt32LE(b.length-8,4); b.writeUInt32LE(16,16)
 b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(48000,24);b.writeUInt32LE(96000,28)
 b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.writeUInt32LE(frames*2,40)
 for(let i=4800;i<14400;i++)b.writeInt16LE(i%2===0?8192:-8192,44+2*i)
 return b
}
;(async()=>{
 const server=spawn(process.env.SKELLDIVE_DEV_PYTHON||'python3',['app.py','--no-browser'],{cwd:path.resolve(__dirname,'..')})
 let browser
 try{
  const url=(await new Promise((res,rej)=>{server.stdout.once('data',res);server.once('error',rej);server.once('exit',c=>rej(Error('Server exited '+c)))})).toString().trim()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:process.env.CHROMIUM_SINGLE_PROCESS?['--no-sandbox','--single-process','--no-zygote']:[]})
  const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[],posts=[]
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(r.method()==='POST')posts.push(r.postData())})
  await p.goto(url)
  const task=p.getByLabel('What do you want to do?')
  await task.fill('review workflow files from the drafts')
  await p.getByRole('button',{name:'Suggest a tool'}).click()
  await p.getByText(/Suggested: Rehearse or import steps.*Review draft workflow files/).waitFor({timeout:2500})
  assert.equal(await p.locator('#board').isVisible(),false)
  await p.getByRole('button',{name:/^Rehearse or import steps/}).click()
  assert.equal(await p.locator('#board-library-title').evaluate(el=>el===document.activeElement),true)
  assert.equal(await p.locator('#legacy-workflows').evaluate(el=>el.files.length),0)
  assert.equal(await p.getByLabel('Request',{exact:true}).inputValue(),'')
  const before=posts.length
  const file=p.getByLabel('Review draft workflow files')
  await file.setInputFiles({name:'workflows.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({Vocal:['click Title','type {{project}}','click Star','expect Starred'],Private:['type do not show this string']}))})
  await p.getByText(/1 file\(s\): 1 ready.*1 unsupported/).waitFor()
  assert.equal(await p.getByText('do not show this string').count(),0)
  await p.getByText('Why some entries were skipped',{exact:true}).click()
  await p.getByText('File 1, workflow 2: Step 1 is not supported in Practice.',{exact:true}).waitFor()
  assert.equal(await p.locator('#legacy-issue-list').getByText(/Private|passphrase|do not show/).count(),0)
  // The decoder must not silently replace a corrupt byte in a workflow name.
  const malformed=Buffer.concat([Buffer.from('{"Vocal'),Buffer.from([0xff]),Buffer.from('":["click Star"]}')])
  const bom=Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),Buffer.from(JSON.stringify({Vocal:['click Title','type {{project}}','click Star','expect Starred']}))])
  await file.setInputFiles([
   {name:'broken.json',mimeType:'application/json',buffer:malformed},
   {name:'bom.json',mimeType:'application/json',buffer:bom}
  ])
  await p.getByText(/2 file\(s\): 1 ready.*1 unreadable/).waitFor()
  await p.getByText('Why some entries were skipped',{exact:true}).click()
  await p.getByText('File 1: invalid UTF-8. Re-export this draft as UTF-8 JSON.',{exact:true}).waitFor()
  assert.deepEqual(await p.getByLabel('Reviewed draft workflow').locator('option').allTextContents(),['None selected','Vocal'])
  await p.getByLabel('Reviewed draft workflow').selectOption({label:'Vocal'})
  await p.getByRole('button',{name:'Load for practice'}).click()
  await p.getByRole('button',{name:'Prepare board run'}).click()
  await p.getByLabel('project',{exact:true}).fill('Local test')
  await p.getByRole('button',{name:'Run on board'}).click()
  await p.getByText('1 board check(s) passed. No desktop action taken.').waitFor()
  assert.ok(posts.slice(before).every(raw=>['templates-list','ping'].includes(JSON.parse(raw).kind)))
  const draftFile=(name,data)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  await file.setInputFiles([
   draftFile('opensky.json',{Vocal:['click Title','type {{project}}'],Color:['click Color','expect Purple']}),
   draftFile('opendive.json',{version:1,workflows:[
    {name:'Vocal',lines:['click Title','type {{project}}']},
    {name:'Color',lines:['expect Green']},
    {name:'Skip launch',lines:['open calculator']}
   ]})
  ])
  await p.getByText(/2 file\(s\): 3 ready.*1 duplicate.*1 renamed.*1 unsupported/).waitFor()
  p.on('dialog',d=>d.accept())
  const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Download combined library'}).click()])
  const payload=JSON.parse(fs.readFileSync(await download.path(),'utf8'))
  assert.deepEqual(payload.workflows.map(x=>x.name),['Vocal','Color','Color (2)'])
  assert.equal(JSON.stringify(payload).includes('calculator'),false)
  await file.setInputFiles(draftFile('combined.json',payload))
  await p.getByText(/1 file\(s\): 3 ready.*0 duplicate/).waitFor()
  assert.equal(await p.locator('#legacy-issues').isVisible(),false)
  assert.equal(await p.locator('#legacy-issue-list li').count(),0)
  // A response to saving the first review cannot relabel the replacement review.
  let completeImport, captured, markHeld
  const importHeld=new Promise(resolve=>{markHeld=resolve})
  await p.route('**/*',async route=>{
   const body=route.request().postDataJSON()
   if(body?.kind!=='templates-import'){await route.continue();return}
   captured=body.entries.map(entry=>entry.name)
   await new Promise(resolve=>{completeImport=resolve;markHeld()})
   await route.fulfill({json:{items:[],batch:{added:3,duplicates:0,conflicts:0}}})
  })
  await p.getByRole('button',{name:'Save all compatible'}).click()
  await importHeld
  await file.setInputFiles(draftFile('replacement.json',{Fresh:['click Star','expect Starred']}))
  const newReview=p.getByText(/1 file\(s\): 1 ready.*Nothing saved or executed/)
  await newReview.waitFor()
  assert.deepEqual(captured,['Vocal','Color','Color (2)'])
  completeImport()
  await p.waitForFunction(()=>!document.querySelector('#legacy-save-ready').disabled)
  assert.equal(await newReview.isVisible(),true,'late save leaves the new review summary intact')
  assert.equal(await p.getByLabel('Reviewed draft workflow').locator('option').last().textContent(),'Fresh')
  await p.getByText('3 saved · 0 already present · 0 name conflict(s). Nothing was run or overwritten.').waitFor()
  await p.unroute('**/*')
  const unicodeName='a'.repeat(43)+'🩻abc'
  await file.setInputFiles([
   draftFile('first.json',{[unicodeName]:['click Title']}),
   draftFile('second.json',{[unicodeName]:['click Star']})
  ])
  await p.getByText(/2 file\(s\): 2 ready.*1 renamed/).waitFor()
  const [unicodeExport]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Download combined library'}).click()])
  const portable=JSON.parse(fs.readFileSync(await unicodeExport.path(),'utf8'))
  assert.deepEqual(portable.workflows.map(x=>x.name),[unicodeName,'a'.repeat(43)+' (2)'])
  await file.setInputFiles(draftFile('unicode-round-trip.json',portable))
  await p.getByText(/1 file\(s\): 2 ready.*0 unsupported/).waitFor()
  await file.setInputFiles(draftFile('key-names.json',{workflows:['click Star'],version:['expect Green']}))
  await p.getByText(/1 file\(s\): 2 ready.*0 unreadable/).waitFor()
  const keys=await p.getByLabel('Reviewed draft workflow').locator('option').allTextContents()
  assert.deepEqual(keys,['None selected','workflows','version'])
  const request=p.getByLabel('Request',{exact:true})
  const load=p.getByLabel('Load steps',{exact:true})
  await request.fill('click Title; type keep me')
  await load.setInputFiles(draftFile('invalid.json',{version:1,steps:['x'.repeat(351)]}))
  await p.getByText('Invalid steps file').waitFor()
  assert.equal(await request.inputValue(),'click Title; type keep me')
  await p.evaluate(()=>{
   const original=File.prototype.text
   File.prototype.text=function(){
    if(this.name!=='slow.json')return original.call(this)
    return new Promise(resolve=>{window.finishSlowSteps=()=>original.call(this).then(resolve)})
   }
  })
  await load.setInputFiles(draftFile('slow.json',{version:1,steps:['click Star']}))
  await request.fill('click Color')
  await p.evaluate(async()=>{
   await window.finishSlowSteps()
   await new Promise(r=>setTimeout(r,0))
  })
  assert.equal(await request.inputValue(),'click Color')
  await load.setInputFiles(draftFile('valid.json',{version:1,steps:['click Title','type confirmed']}))
  await p.getByText('Review imported steps').waitFor()
  assert.equal(await request.inputValue(),'click Title; type confirmed')
  assert.ok(posts.slice(before).every(raw=>['templates-list','ping','templates-import'].includes(JSON.parse(raw).kind)))
  await p.getByRole('button',{name:'Back to workflow'}).click()
  await task.fill('preview a voice transcript: private example')
  await p.getByRole('button',{name:/^Rehearse or import steps/}).click()
  assert.equal(await p.locator('#speech-review-panel').evaluate(el=>el.open),true)
  assert.equal(await p.locator('#speech-text').inputValue(),'')
  const transcript=p.getByLabel('Transcript text')
  const history=p.getByLabel('Simulate a previous conversation turn')
  const classify=p.locator('#speech-review')
  await transcript.fill('SkellDive, the other one')
  await classify.click()
  await p.getByText('Ignored by the draft’s transcript rule.').waitFor()
  await history.check()
  await classify.click()
  await p.getByText('Would request review: the other one').waitFor()

  assert.ok(posts.slice(before).every(raw=>['templates-list','ping','templates-import'].includes(JSON.parse(raw).kind)))
  // The first save may complete after the user has started the next draft.
  await p.getByRole('button',{name:'Practice',exact:true}).click()
  let finishSave,saveStarted
  const saving=new Promise(resolve=>{saveStarted=resolve})
  await p.route('**/*',async route=>{
   if(route.request().postDataJSON()?.kind!=='templates-save'){await route.continue();return}
   await new Promise(resolve=>{finishSave=resolve;saveStarted()})
   await route.fulfill({json:{items:[{id:'first',name:'First review',source:'click Star'}]}})
  })
  const name=p.getByLabel('Template name')
  await request.fill('click Star')
  await name.fill('First review')
  await p.getByRole('button',{name:'Save template',exact:true}).click()
  await saving
  await request.fill('click Color')
  await name.fill('Next review')
  await p.getByRole('button',{name:'Prepare board run'}).click()
  finishSave()
  await p.locator('#boardSaved option').filter({hasText:'First review'}).waitFor({state:'attached'})
  assert.equal(await name.inputValue(),'Next review')
  assert.equal(await request.inputValue(),'click Color')
  await p.getByText('1 steps ready for local simulation.',{exact:true}).waitFor()
  await p.unroute('**/*')
  await p.getByRole('button',{name:'Studio',exact:true}).click()
  assert.equal(await p.locator('#legacy-pick option').count(),1)
  assert.equal(await history.isChecked(),false)
  await p.getByLabel('A · Reference WAV').setInputFiles({name:'regions.wav',mimeType:'audio/wav',buffer:makeWave()})
  await p.getByRole('button',{name:'Find regions in A'}).click()
  await p.getByText(/0\.100 s to 0\.300 s/).waitFor()
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.equal(posts.filter(raw=>JSON.parse(raw).kind==='templates-import').length,1)
  assert.deepEqual(errors,[])
  console.log('Chromium passed: legacy workflow review, named-field simulation and private fixed-window markers; only the confirmed batch reached the mocked local save route.')
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
