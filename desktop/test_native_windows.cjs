/* Exercise the exact portable SkellDive.exe on a Windows desktop. */
const { _electron } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

async function run() {
  const exe = path.resolve(process.argv[2])
  const scale = process.argv[3] || '1.25'
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'skelldive-native-'))
  const app = await _electron.launch({
    executablePath: exe, cwd:path.dirname(exe),
    args:['--user-data-dir='+profile,'--force-device-scale-factor='+scale,
      '--force-renderer-accessibility','--use-fake-device-for-media-stream']
  })
  try {
    const started=Date.now()
    const bar = await app.firstWindow({timeout:90000})
    console.log('First renderer after attachment (ms)',Date.now()-started)
    bar.setDefaultTimeout(60000)
    const barWindow = await app.browserWindow(bar)
    const errors = []
    bar.on('pageerror', error => errors.push(error.message))
    const prompt = bar.locator('#prompt')
    await prompt.fill('Skell Master crackling')
    await prompt.press('Enter')
    await bar.locator('#reply strong').first().waitFor()
    await prompt.press('Escape')
    await bar.locator('#sheet').waitFor({state:'hidden'})
    await prompt.fill('open calculator')
    await prompt.press('Enter')
    await bar.locator('#approve').waitFor()
    await bar.locator('#cancel').click()
    await bar.getByText('No action taken.').waitFor()
    if (await bar.locator('#hide').isVisible()) {
      await bar.locator('#hide').click()
      assert.equal(await barWindow.evaluate(win=>win.isVisible()),false)
      await app.evaluate(({app})=>app.emit('activate'))
      await bar.locator('#sheet').waitFor({state:'hidden'})
    }
    await prompt.fill('Find local guides for Skell Master')
    const opens = app.waitForEvent('window')
    await prompt.press('Tab')
    await bar.locator('#workspace').focus()
    await bar.locator('#workspace').press('Enter')
    const workspace = await opens
    workspace.setDefaultTimeout(60000)
    workspace.on('pageerror', error => errors.push(error.message))
    await workspace.locator('#flow-task').waitFor()
    assert.equal(await workspace.locator('#flow-task').inputValue(),'Find local guides for Skell Master')
    await workspace.getByText(/Suggested: Search Skelly guides/).waitFor()
    await workspace.locator('#quick-settings summary').click()
    const activeKey=await workspace.locator('#current-shortcut')
    await workspace.waitForFunction(()=>document.querySelector('#current-shortcut').textContent.length>0)
    const key=await activeKey.textContent()
    if(key.startsWith('Control+')){
      assert.ok(await app.evaluate(({globalShortcut},shortcut)=>globalShortcut.isRegistered(shortcut),key))
    }
    await workspace.locator('#quick-settings summary').click()
    const win = await app.browserWindow(workspace)
    await win.evaluate(window=>window.setSize(390,490))
    assert.ok(await workspace.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.ok(Math.abs(await workspace.evaluate(()=>devicePixelRatio)-Number(scale))<0.05)

    // Capture uses a synthetic Chromium input with real Windows Electron permission IPC.
    await workspace.getByText('Record a local voice note',{exact:true}).click()
    const withoutConsent = await workspace.evaluate(async()=>{
      try {
        const stream = await navigator.mediaDevices.getUserMedia({audio:true})
        stream.getTracks().forEach(track=>track.stop())
        return 'granted'
      } catch (error) { return error.name }
    })
    assert.equal(withoutConsent,'NotAllowedError')
    await workspace.evaluate(()=>{
      const original=navigator.mediaDevices.getUserMedia
      navigator.mediaDevices.getUserMedia=function(){
        this.getUserMedia=original
        return Promise.reject(new DOMException('Synthetic missing input','NotFoundError'))
      }
    })
    await workspace.locator('#voice-start').click()
    await workspace.getByText(/No microphone found/).waitFor()
    await workspace.locator('#voice-start').click()
    await workspace.getByText(/Recording locally/).waitFor({timeout:8000})
    await workspace.waitForTimeout(400)
    await workspace.locator('#voice-stop').click()
    await workspace.locator('#voice-save').waitFor()
    assert.match(await workspace.locator('#voice-save').getAttribute('href'),/^blob:http:\/\/127\.0\.0\.1:/)
    await workspace.locator('#voice-clear').click()
    await workspace.locator('#voice-playback').waitFor({state:'hidden'})
    await workspace.locator('#voice-start').click()
    await workspace.getByText(/Recording locally/).waitFor({timeout:8000})
    await workspace.keyboard.press('Escape')
    await workspace.locator('#voice-start').waitFor()
    assert.equal(await workspace.locator('#voice-stop').isDisabled(),true)

    await workspace.getByRole('button',{name:'Practice',exact:true}).click()
    await workspace.locator('#boardRecord').click()
    await workspace.locator('#boardStar').click()
    await workspace.locator('#boardCheck').click()
    await workspace.locator('#boardRecord').click()
    assert.match(await workspace.locator('#q').inputValue(),/click Star; expect starred; expect green/)
    await workspace.locator('#boardPrepare').click()
    await workspace.locator('#boardRun').click()
    await workspace.getByText(/2 board check.s. passed/).waitFor()
    await workspace.getByRole('button',{name:'Desktop',exact:true}).click()
    const target = await app.evaluateHandle(async ({BrowserWindow})=>{
      const window = new BrowserWindow({width:330,height:225,title:'Synthetic accessibility target'})
      await window.loadURL('data:text/html,<title>Synthetic accessibility target</title><button>Example control</button>')
      return window
    })
    await workspace.getByRole('button',{name:'windows',exact:true}).click()
    const row = workspace.locator('.window-row').filter({hasText:'Synthetic accessibility target'})
    await row.waitFor()
    await target.evaluate(window=>window.setTitle('Changed synthetic accessibility target'))
    await row.getByRole('button',{name:/Inspect window/}).click()
    await workspace.getByText(/Window changed.*Refresh windows/).waitFor()
    await workspace.getByRole('button',{name:'windows',exact:true}).click()
    const freshRow = workspace.locator('.window-row').filter({hasText:'Changed synthetic accessibility target'})
    await freshRow.getByRole('button',{name:/Inspect window/}).click()
    await workspace.getByText('Visible labels',{exact:true}).waitFor().catch(async error=>{
      console.error('Inspection result',await workspace.locator('#result').innerText())
      throw error
    })
    await workspace.getByText(/Example control/).waitFor()
    const label=workspace.getByLabel('Find an accessible label')
    await label.fill('point to Example control')
    const mark=app.waitForEvent('window')
    await label.press('Enter')
    const overlay=await mark
    await workspace.getByText(/Highlighted for three seconds/).waitFor()
    assert.equal(await (await app.browserWindow(overlay)).evaluate(w=>w.isFocusable()),false)
    const dismissed=overlay.waitForEvent('close')
    await workspace.keyboard.press('Escape')
    await dismissed
    await target.evaluate(window=>window.destroy())
    const closed = workspace.waitForEvent('close')
    await win.evaluate(window=>window.close())
    await closed
    const reopens = app.waitForEvent('window')
    await bar.locator('#workspace').click()
    await (await reopens).locator('#flow-task').waitFor()
    const exit = new Promise(resolve=>app.process().once('exit',resolve))
    await bar.locator('#quit').click()
    assert.equal(await exit,0)
    assert.deepEqual(errors,[])
    console.log('Portable Windows smoke passed at '+scale+': bar, keyboard, cancel, Workspace intake, microphone permission/no-device/stop/discard/interrupt, fresh/stale UIA, re-open and exit')
  } finally {
    await app.close().catch(()=>{})
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:8,retryDelay:200})
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
