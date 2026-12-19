/* Browser roundtrip on synthetic PNGs; requires Playwright and Chromium. */
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process'),path=require('node:path'),fs=require('node:fs/promises')
;(async()=>{
 const proc=spawn(process.env.SKELLDIVE_DEV_PYTHON||'python3',['app.py','--no-browser'],{cwd:path.resolve(__dirname,'..')})
 let browser
 try{
  const url=(await new Promise((res,rej)=>{proc.stdout.once('data',res);proc.once('error',rej);proc.once('exit',n=>rej(Error('Server stopped '+n)))})).toString().trim()
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:process.env.CHROMIUM_SINGLE_PROCESS?['--no-sandbox','--single-process','--no-zygote']:[]})
  const p=await browser.newPage({viewport:{width:390,height:844}})
  const errors=[],posts=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(r.method()==='POST')posts.push(r.postData())})
  await p.goto(url);await p.getByRole('button',{name:'Studio',exact:true}).click()
  await p.getByText('Compare two screenshots',{exact:true}).click()
  const images=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=20;c.height=10
   const ctx=c.getContext('2d'),png=()=>c.toDataURL().split(',')[1]
   ctx.fillStyle='#000';ctx.fillRect(0,0,20,10);const a=png()
   ctx.fillStyle='#060606';ctx.fillRect(0,0,1,1)
   ctx.fillStyle='#fff';ctx.fillRect(2,4,3,2);const b=png()
   ctx.fillStyle='#000';ctx.fillRect(0,0,20,10)
   ctx.fillStyle='#fff';ctx.fillRect(12,1,1,8);const caret=png()
   c.width=19;return [a,b,png(),caret]
  })
  const file=i=>({name:'test.png',mimeType:'image/png',buffer:Buffer.from(images[i],'base64')})
  const a=p.getByLabel('Before PNG'),b=p.getByLabel('After PNG'),compare=p.getByRole('button',{name:'Compare screenshots'})
  await a.setInputFiles(file(0));await b.setInputFiles(file(1))
  await compare.click()
  await p.getByText('6 of 200 pixels changed (3.00%). Changed region: x 2, y 4, 3 × 2.').waitFor()
  const save=p.getByRole('button',{name:'Save pixel comparison'})
  const [download]=await Promise.all([p.waitForEvent('download'),save.click()])
  assert.equal(download.suggestedFilename(),'SkellDive-pixel-comparison.json')
  assert.deepEqual(JSON.parse(await fs.readFile(await download.path(),'utf8')),{
   schema:1,threshold:12,selection:null,changedPixels:6,comparedPixels:200,
   changeBounds:{x:2,y:4,width:3,height:2},possibleCaret:false,
   scope:'Selected PNG pixels only; not action verification'
  })
  await p.getByLabel(/Ignore small color differences/).uncheck()
  assert.equal(await save.count(),0)
  await compare.click()
  await p.getByText('7 of 200 pixels changed (3.50%). Changed region: x 0, y 0, 5 × 6.').waitFor()
  const region=p.getByLabel('Compare only a region')
  await region.check()
  for(const [key,value] of Object.entries({x:'2',y:'4',width:'3',height:'2'}))await p.locator('#still-'+key).fill(value)
  await compare.click()
  await p.getByText('6 of 6 pixels changed (100.00%) in the selected region. Changed region: x 2, y 4, 3 × 2.').waitFor()
  await p.locator('#still-width').fill('30')
  await compare.click()
  await p.getByText(/whole-pixel region entirely inside/).waitFor()
  await region.uncheck()
  await b.setInputFiles(file(3));await compare.click()
  await p.getByText('8 of 200 pixels changed (4.00%). Changed region: x 12, y 1, 1 × 8. The change may be a text caret; all pixels are included.').waitFor()
  await b.setInputFiles(file(1))
  const workerRoute='**/studio_worker.js'
  await p.route(workerRoute,async route=>{
   const response=await route.fetch()
   await route.fulfill({response,body:(await response.text())+
    '\nconst runStill=onmessage;onmessage=(event)=>setTimeout(()=>runStill(event),1000);'})
  })
  await compare.click()
  await p.getByRole('button',{name:'Cancel comparison'}).click()
  assert.equal(await compare.isEnabled(),true)
  await p.getByText('Comparison canceled. Both screenshots remain selected.').waitFor()
  assert.equal(await save.count(),0)
  await p.unroute(workerRoute)
  await b.setInputFiles(file(2));await compare.click()
  await p.getByText(/Choose PNGs with the same dimensions/).waitFor()
  await p.getByRole('button',{name:'Knowledge',exact:true}).click()
  await p.getByRole('button',{name:'Studio',exact:true}).click()
  assert.equal(await a.inputValue(),'')
  assert.equal(await b.inputValue(),'')
  assert.equal(await compare.isDisabled(),true)
  assert.ok(posts.every(raw=>JSON.parse(raw).kind==='ping'))
  assert.deepEqual(errors,[])
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  console.log('Passed: independent real PNGs, noise toggle, worker cancellation, size mismatch, clear-on-leave and no upload.')
 }finally{await browser?.close();proc.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
