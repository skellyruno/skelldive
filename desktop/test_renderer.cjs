/* Run with Playwright installed locally and CHROMIUM_BIN pointing at a compatible Chromium. */
const { chromium }=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs')
const {startBackend,localPost}=require('./backend')
;(async()=>{
 const runtime=path.resolve(__dirname,'..')
 const backend=startBackend({runtime,python:process.env.SKELLDIVE_DEV_PYTHON||'python3'})
 let browser
 try{
   const ep=await backend.endpoint
   const emblem='data:image/png;base64,'+fs.readFileSync(path.join(runtime,'emblem.b64'),'utf8').trim()
   const fits=[];let workspaces=0,confirmations=0
   browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN})
   const p=await browser.newPage({viewport:{width:432,height:420}})
   await p.exposeFunction('testBar',async(operation,arg)=>{
     if(operation==='ask')return localPost(ep,{kind:'ask',q:arg})
     if(operation==='confirm'){confirmations++;return localPost(ep,{kind:'ask',confirm:arg})}
     if(operation==='cancel')return localPost(ep,{kind:'cancel',confirm:arg})
     if(operation==='workspace')workspaces++
     if(operation==='fit')fits.push(arg)
     if(operation==='options')return {keyReady:true,canHide:true,emblem}
   })
   await p.addInitScript(()=>{window.skellBar={
     options:()=>testBar('options'),ask:q=>testBar('ask',q),confirm:r=>testBar('confirm',r),
     cancel:r=>testBar('cancel',r),workspace:()=>testBar('workspace'),fit:(w,h)=>testBar('fit',[w,h])
   }})
   const errors=[];p.on('pageerror',e=>errors.push(e.message))
   await p.goto(pathToFileURL(path.join(__dirname,'bar.html')).href)
   const launcher=p.getByRole('button',{name:'Open SkellDive',exact:true})
   const prompt=p.getByRole('textbox',{name:'Ask SkellDive'})
   await launcher.waitFor()
   assert.equal(await prompt.isVisible(),false,'startup is collapsed')
   await launcher.click()
   await prompt.waitFor()
   assert.equal(await prompt.evaluate(el=>el===document.activeElement),true,'expanding focuses the prompt')
   const ask=async q=>{
     await p.getByRole('textbox',{name:'Ask SkellDive'}).fill(q)
     await p.getByRole('button',{name:'Search guides and local commands'}).click()
   }
   await ask('Skell Master crackling')
   await p.locator('#reply strong').first().waitFor()
   assert.ok(fits.some(([,h])=>h>48))
   await ask('open calculator')
   await p.getByRole('button',{name:'Confirm',exact:true}).waitFor()
   await p.getByRole('button',{name:'Cancel',exact:true}).click()
   assert.equal(confirmations,0)
   await p.getByText('No action taken.').waitFor()
   await p.getByRole('button',{name:'Open workspace'}).click()
   assert.equal(workspaces,1)
   await p.locator('#sheet').waitFor({state:'hidden'})
   await p.keyboard.press('Control+Shift+m')
   await launcher.waitFor()
   assert.equal(await prompt.isVisible(),false)
   assert.deepEqual(errors,[])
   console.log('Chromium renderer passed (mock IPC bridge, real local service): search, fit, explicit review/cancel, Workspace button.')
 }finally{await browser?.close();await backend.stop()}
})().catch(e=>{console.error(e);process.exitCode=1})
