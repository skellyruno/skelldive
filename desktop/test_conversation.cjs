// Run on a clean portable build with an optional upstream 16 kHz speech WAV.
const {_electron}=require('playwright-core')
const path=require('node:path')
const os=require('node:os')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const exe=path.resolve(process.argv[2])
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'skell-chat-'))
async function run(){
  const args=['--user-data-dir='+profile,'--use-fake-device-for-media-stream']
  // Device permission and live stop are exercised separately by test_native_windows.
  const app=await _electron.launch({executablePath:exe,cwd:path.dirname(exe),args,timeout:60000})
  try{
    const bar=await app.firstWindow({timeout:90000})
    const errors=[]
    bar.on('pageerror',e=>errors.push(e.message))
    const prompt=bar.locator('#prompt')
    await prompt.fill('hi')
    await prompt.press('Enter')
    await bar.locator('#go:enabled').waitFor({timeout:100000})
    const greeting=await bar.locator('#reply').innerText()
    console.log('Bar',greeting)
    assert.match(greeting,/\b(hi|hello|hey|assist|help)\b/i)
    assert.equal(await bar.locator('#chat-mode').getAttribute('aria-pressed'),'true')
    await prompt.press('Escape')
    assert.equal(await bar.locator('#chat-mode').getAttribute('aria-pressed'),'false')
    await prompt.fill('')
    const opened=app.waitForEvent('window')
    await bar.locator('#workspace').click()
    const page=await opened
    page.on('pageerror',e=>errors.push(e.message))
    const task=page.locator('#flow-task')
    for(const q of ['My name is Sam. Say hello to me.','What is my name?']){
      await task.fill(q)
      const started=Date.now()
      await task.press('Enter')
      await page.locator('#flow-chat:enabled').waitFor({timeout:100000})
      const answer=await page.locator('#flow-answer').innerText()
      console.log('Reply',Date.now()-started,answer)
      assert.match(answer,/\bSam\b/i)
      if(q==='What is my name?')assert.doesNotMatch(answer,/\?/)
    }
    await task.fill('Tell me a story.')
    await task.press('Enter')
    await page.locator('#flow-stop').click()
    await page.getByText('Reply stopped.').waitFor()
    await page.locator('#flow-forget').click()
    if(process.argv[3]){
      await (await app.browserWindow(page)).evaluate(win=>{win.show();win.focus()})
      await page.locator('#voice-note summary').click()
      await page.locator('#voice-import').setInputFiles(path.resolve(process.argv[3]))
      const started=Date.now()
      await page.locator('#voice-transcribe').click()
      await page.locator('#voice-transcribe:enabled').waitFor({timeout:100000})
      console.log('Transcript',Date.now()-started,await page.locator('#voice-status').innerText(),await task.inputValue())
      assert.match(await task.inputValue(),/country|Americans/i)
      await task.fill('Manually revised')
      assert.equal(await page.locator('#flow-conversation').isHidden(),true)
    }
    assert.deepEqual(errors,[])
  }finally{
    await app.close().catch(()=>{})
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:8,retryDelay:200})
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
