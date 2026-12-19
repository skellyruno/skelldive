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
   const header='level page_num block_num par_num line_num word_num left top width height conf text'
   const tsv=[header.split(' '),[1,1,0,0,0,0,0,0,100,60,-1,''],
      [5,1,1,1,1,1,10,8,9,6,91,'marker'],[5,1,1,1,1,2,47,8,9,6,92,'marker']]
     .map(row=>row.join('\t')).join('\n')
   await p.locator('#privacy-tsv').setInputFiles({name:'invalid.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.concat([Buffer.from(tsv),Buffer.from([0xff])])})
   await p.getByText('Choose a valid UTF-8 Tesseract TSV.').waitFor()
   assert.equal(await p.locator('#privacy-find').isDisabled(),true)
   await p.locator('#privacy-tsv').setInputFiles({name:'fixture.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),Buffer.from(tsv)])})
   await p.getByText(/Text search is ready/).waitFor()
   await p.locator('#privacy-query').fill('marker')
   await p.locator('#privacy-query').press('Enter')
   const batch=p.getByRole('button',{name:'Black out all 2 shown matches'})
   await batch.waitFor()
   assert.equal(await p.locator('#privacy-save').isDisabled(),true)
   const readPatches=()=>p.locator('#privacy-canvas').evaluate(el=>[10,47,84].map(x=>[...el.getContext('2d').getImageData(x,8,1,1).data]))
   const original=[219,26,61,255],black=[0,0,0,255]
   assert.deepEqual(await readPatches(),[original,original,original])
   const first=p.getByRole('button',{name:'Black out match 1 at 10, 8'})
   await first.focus()
   assert.equal(await p.locator('#privacy-save').isDisabled(),true)
   const outline=await p.locator('#privacy-canvas').evaluate(el=>[...el.getContext('2d').getImageData(14,8,1,1).data])
   assert.deepEqual(outline,[255,212,101,255],'keyboard focus shows a non-destructive outline')
   await first.click()
   await p.getByRole('button',{name:'Undo region'}).click()
   await batch.waitFor()
   await batch.click()
   assert.deepEqual(await readPatches(),[black,black,original])
   await p.getByRole('button',{name:'Undo 2 regions'}).click()
   assert.deepEqual(await readPatches(),[original,original,original])
   assert.equal(await p.locator('#privacy-save').isDisabled(),true)
   await batch.click()
   await p.locator('#privacy-query').fill('different')
   await p.getByRole('button',{name:'Undo 2 regions'}).click()
   assert.equal(await batch.count(),0,'undo cannot resurrect a superseded search')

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
   const screenshot={name:'original.png',mimeType:'image/png',buffer:Buffer.from(input,'base64')}
   // Hold the PNG header read so collapsing the tool races against pending input.
   await p.evaluate(()=>{
     const read=Blob.prototype.arrayBuffer
     const decode=window.createImageBitmap
     window.redactionDecodes=0
     Blob.prototype.arrayBuffer=function(){
       if(this.size!==33)return read.call(this)
       Blob.prototype.arrayBuffer=read
       return new Promise(resolve=>{window.releasePngHeader=async()=>{resolve(await read.call(this))}})
     }
     window.createImageBitmap=(...args)=>{window.redactionDecodes++;return decode(...args)}
   })
   await p.getByLabel('Choose screenshot').setInputFiles(screenshot)
   await p.waitForFunction(()=>!!window.releasePngHeader)
   await p.getByText('Redact a support screenshot',{exact:true}).click()
   await p.waitForFunction(()=>!document.querySelector('#privacy-panel').open)
   await p.evaluate(async()=>{await window.releasePngHeader();await new Promise(requestAnimationFrame)})
   assert.equal(await p.evaluate(()=>window.redactionDecodes),0,'abandoned source never reaches PNG decode')
   await p.getByText('Redact a support screenshot',{exact:true}).click()
   assert.equal(await p.locator('#privacy-file').evaluate(el=>el.files.length),0)
   assert.equal(await p.locator('#privacy-canvas').isVisible(),false)
   assert.equal(await p.locator('#privacy-save').isDisabled(),true)
   await p.getByLabel('Choose screenshot').setInputFiles(screenshot)
   await p.getByText(/100 × 60/).waitFor()
   await p.locator('#privacy-x').fill('20');await p.locator('#privacy-y').fill('15')
   await p.locator('#privacy-width').fill('10');await p.locator('#privacy-height').fill('12')
   await p.getByRole('button',{name:'Black out region'}).click()
   await p.evaluate(()=>{
     window.terminatedPngWorkers=0
     window.Worker=class {
       postMessage({kind,file,boxes,size}){
         if(kind!=='blackout'||!(file instanceof File)||boxes.length!==1||size.width!==100)throw Error('Unexpected worker input')
         window.finishPngExport=()=>this.onmessage({data:{png:new Blob(['late'],{type:'image/png'})}})
       }
       terminate(){window.terminatedPngWorkers++}
     }
     const create=URL.createObjectURL
     window.lateExports=0
     URL.createObjectURL=(...args)=>{window.lateExports++;return create(...args)}
   })
   await p.getByRole('button',{name:'Save redacted PNG'}).click()
   await p.getByText('Preparing redacted PNG locally…').waitFor()
   await p.getByRole('button',{name:'Cancel PNG export'}).click()
   assert.equal(await p.evaluate(()=>{window.finishPngExport();return window.lateExports}),0)
   assert.equal(await p.evaluate(()=>window.terminatedPngWorkers),1)
   assert.equal(await p.getByRole('button',{name:'Save redacted PNG'}).isEnabled(),true)
   await p.getByRole('button',{name:'Save redacted PNG'}).click()
   await p.getByText('Redact a support screenshot',{exact:true}).click()
   await p.waitForFunction(()=>document.querySelector('#privacy-canvas').hidden)
   assert.equal(await p.evaluate(()=>{window.finishPngExport();return window.lateExports}),0)
   assert.equal(await p.evaluate(()=>window.terminatedPngWorkers),2)
   await p.getByText('Redact a support screenshot',{exact:true}).click()
   await p.getByText('No screenshot selected.',{exact:true}).waitFor()
   assert.ok(posts.every(raw=>JSON.parse(raw).kind==='ping'))
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   assert.deepEqual(errors,[])
   console.log('Chromium passed: real worker PNG export, exact opaque blackout and unchanged surrounding pixels, undo, clear on collapse or navigation, stale decode skipped, cancellation blocks late downloads, no upload.')
 }finally{await browser?.close();proc.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
