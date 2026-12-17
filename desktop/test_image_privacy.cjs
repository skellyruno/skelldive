/* Integration test using a synthetic PNG; requires Playwright + Chromium. */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const {spawn}=require('node:child_process')
const path=require('node:path')
;(async()=>{
 const proc=spawn(process.env.SKELLDIVE_DEV_PYTHON||'python3',['app.py','--no-browser'],{cwd:path.resolve(__dirname,'..')})
 let browser
 try{
   const url=(await new Promise((res,rej)=>{proc.stdout.once('data',res);proc.once('error',rej);proc.once('exit',n=>rej(Error('Server stopped '+n)))})).toString().trim()
   browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN})
   const p=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true})
   const errors=[],posts=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.on('request',r=>{if(r.method()==='POST')posts.push(r.postData())})
   await p.goto(url);await p.getByRole('button',{name:'Studio',exact:true}).click()
   await p.getByText('Redact a support screenshot',{exact:true}).click()
   const input=await p.evaluate(()=>{
     const c=document.createElement('canvas');c.width=100;c.height=60
     const ctx=c.getContext('2d');ctx.fillStyle='rgb(219,26,61)';ctx.fillRect(0,0,100,60)
     return c.toDataURL().split(',')[1]
   })
   await p.getByLabel('Choose screenshot').setInputFiles({name:'original.png',mimeType:'image/png',buffer:Buffer.from(input,'base64')})
   await p.getByText(/100 × 60/).waitFor()
   await p.locator('#privacy-x').fill('20');await p.locator('#privacy-y').fill('15')
   await p.locator('#privacy-width').fill('10');await p.locator('#privacy-height').fill('12')
   await p.getByRole('button',{name:'Black out region'}).click()
   await p.getByText(/1 blacked-out region/).waitFor()
   const downloading=p.waitForEvent('download')
   await p.getByRole('button',{name:'Save redacted PNG'}).click()
   const d=await downloading
   assert.equal(d.suggestedFilename(),'SkellDive-redacted.png')
   const b=(await fs.readFile(await d.path())).toString('base64')
   const pixels=await p.evaluate(async v=>{
    const binary=Uint8Array.from(atob(v),c=>c.charCodeAt(0))
    const bitmap=await createImageBitmap(new Blob([binary],{type:'image/png'}))
    const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height
    const t=c.getContext('2d');t.drawImage(bitmap,0,0);bitmap.close()
    return [c.width,c.height,[...t.getImageData(20,15,1,1).data],[...t.getImageData(0,0,1,1).data]]
   },b)
   assert.deepEqual(pixels,[100,60,[0,0,0,255],[219,26,61,255]])
   await p.getByRole('button',{name:'Undo region'}).click()
   assert.equal(await p.getByRole('button',{name:'Save redacted PNG'}).isDisabled(),true)
   await p.getByRole('button',{name:'Knowledge',exact:true}).click()
   await p.getByRole('button',{name:'Studio',exact:true}).click()
   assert.equal(await p.locator('#privacy-canvas').isVisible(),false)
   assert.ok(posts.every(raw=>JSON.parse(raw).kind==='ping'))
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   assert.deepEqual(errors,[])
   console.log('Chromium passed: real local PNG export, exact opaque blackout and unchanged surrounding pixels, undo, clear-on-leave, no upload.')
 }finally{await browser?.close();proc.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
