const {BrowserWindow,app,screen,ipcMain,globalShortcut,Menu,Tray,nativeImage,dialog,session}=require('electron')
const fs=require('node:fs/promises')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {revealBar}=require('./bar-visibility')
const {BarBounds}=require('./bar-bounds')
const {startBackend,localPost}=require('./backend')
const {defaultKey,shortcutManager}=require('./hotkey')
const BAR=pathToFileURL(path.join(__dirname,'bar.html')).href
const runtime=app.isPackaged?path.join(path.dirname(process.execPath),'runtime'):path.dirname(__dirname)
const python=!app.isPackaged&&process.env.SKELLDIVE_DEV_PYTHON ||
  (process.platform==='win32'?path.join(runtime,'python.exe'):'python3')
const local=require('./offline').offline(path.join(runtime,'..','engines'))
// Metrics exist only for the explicitly instrumented benchmark process.
const trace=process.argv.includes('--skelldive-bench-trace')?{workspace:[]}:null
if(trace){
  app.skellCost=async()=>ep?localPost(ep,{kind:'bench-cost'}):null
  app.once('will-quit',()=>{
    try{require('node:fs').writeFileSync(path.join(app.getPath('userData'),'skell-cost.json'),JSON.stringify(trace))}catch{}
  })
}
const bounds=new BarBounds()
let backend,ep,bar,workspace,openingWorkspace,tray,quitting=false,keyReady=false
let pending,requesting=false,microphoneUntil=0

let mark
function dismissMark(){
  if(mark&&!mark.isDestroyed())mark.destroy()
  mark=null
}
async function highlight(box){
  dismissMark()
  if(!box||!['x','y','width','height'].every(k=>Number.isSafeInteger(box[k])&&Math.abs(box[k])<65536)
    ||box.width<3||box.height<3)return false
  const {x,y,width,height}=box
  const rect=screen.screenToDipRect(null,{x,y,width,height})
  const b=screen.getDisplayMatching(rect).bounds
  if(rect.x<b.x||rect.y<b.y||rect.x+rect.width>b.x+b.width||rect.y+rect.height>b.y+b.height)return false
  const shape=['box','circle','point','arrow'].includes(box.shape)?box.shape:'box'
  const target={...rect}
  if(shape==='point'||shape==='arrow'){
    target.width=target.height=Math.min(40,b.width,b.height)
    target.x=Math.max(b.x,Math.min(b.x+b.width-target.width,Math.round(rect.x+(rect.width-target.width)/2)))
    target.y=Math.max(b.y,Math.min(b.y+b.height-target.height,Math.round(rect.y+(rect.height-target.height)/2)))
  }
  const win=mark=new BrowserWindow({...target,show:false,frame:false,transparent:true,focusable:false,
    resizable:false,skipTaskbar:true,alwaysOnTop:true,hasShadow:false,webPreferences:preferences()})
  win.setIgnoreMouseEvents(true)
  win.setMenu(null)
  const css={
    box:'border-radius:6px',
    circle:'border-radius:50%',
    point:'border-radius:50%;background:radial-gradient(circle,#55ff36 18%,transparent 20%)',
    arrow:'border:none;box-shadow:none;background:#55ff36;clip-path:polygon(8% 80%,40% 48%,24% 32%,72% 32%,72% 80%,56% 64%,24% 96%)'
  }[shape]
  const html='<title>SkellDive highlight</title><style>body{margin:0;border:3px solid #55ff36;box-shadow:inset 0 0 0 2px #102915;height:100vh;box-sizing:border-box;'+css+'}</style>'
  await win.loadURL('data:text/html,'+encodeURIComponent(html))
  if(win!==mark||win.isDestroyed())return false
  win.showInactive()
  setTimeout(()=>{if(mark===win)dismissMark()},3000)
  return true
}

function locked(win,allowed){
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',(ev,url)=>{if(!allowed(url))ev.preventDefault()})
  win.webContents.on('will-redirect',(ev)=>ev.preventDefault())
  win.webContents.on('will-attach-webview',(ev)=>ev.preventDefault())
}
function preferences(preload){
  return {nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,
    ...(preload?{preload:path.join(__dirname,preload)}:{})}
}
function trusted(e){
  return bar&&!bar.isDestroyed()&&e.sender===bar.webContents&&
    e.senderFrame===bar.webContents.mainFrame&&e.senderFrame.url===BAR
}
function workspaceMain(event){
  return workspace&&!workspace.isDestroyed()&&event.sender===workspace.webContents&&
    event.senderFrame===workspace.webContents.mainFrame&&new URL(event.senderFrame.url).origin===ep?.origin
}
let barMicUntil=0
function microphoneAllowed(contents){
  if(bar&&!bar.isDestroyed()&&contents===bar.webContents)
    return contents.getURL()===BAR&&bar.isFocused()&&bar.isVisible()&&Date.now()<barMicUntil
  return workspace&&!workspace.isDestroyed()&&contents===workspace.webContents&&
    workspace.isFocused()&&Date.now()<microphoneUntil
}
function fit(w,h){
  if(!bar||bar.isDestroyed()||!Number.isFinite(w)||!Number.isFinite(h))return
  bar.setBounds(bounds.fit(screen,bar.getBounds(),{width:w,height:h}))
}
function reveal(){
  revealBar(bar,fit)
  if(bar&&!bar.isDestroyed())bar.webContents.send('bar:open')
}
function stopPanel(){
  microphoneUntil=barMicUntil=0
  cancelCurrent()
  local.cancel()
  dismissMark()
  for(const win of [workspace,bar]){
    if(win&&!win.isDestroyed())win.webContents.send('panel:stop')
  }
}
async function showSettings(){
  await openWorkspace()
  if(workspace&&!workspace.isDestroyed())workspace.webContents.send('workspace:settings')
}
function hideBar(){
  if(!bar||bar.isDestroyed())return
  barMicUntil=0
  cancelCurrent()
  local.clear()
  bar.webContents.send('bar:hidden')
  bar.hide()
}
function service(){
  if(quitting)throw Error('SkellDive is closing.')
  if(backend)return backend.endpoint
  const child=startBackend({runtime,python,trace,onExit:code=>{
    if(quitting||backend!==child)return
    backend=null;ep=null;pending=null
    if(code===0)app.quit()
    else if(workspace&&!workspace.isDestroyed())workspace.destroy()
  }})
  backend=child
  const endpoint=child.endpoint.then(value=>{ep=value;return value},async error=>{
    await child.stop()
    if(backend===child)backend=null
    throw error
  })
  child.endpoint=endpoint
  return endpoint
}
async function openWorkspace(task=''){
  if(!openingWorkspace&&(!workspace||workspace.isDestroyed())){
    openingWorkspace=(async()=>{
      const endpoint=await service()
      if(quitting)return
      const opening=performance.now()
      const win=new BrowserWindow({width:1080,height:760,minWidth:355,minHeight:450,show:false,
        title:'SkellDive Workspace',backgroundColor:'#080c0a',webPreferences:preferences('workspace-preload.js')})
      workspace=win
      const owner=win.webContents
      owner.once('destroyed',()=>{dismissMark();local.clear()})
      locked(win,url=>{try{return new URL(url).origin===endpoint.origin}catch{return false}})
      win.on('closed',()=>{if(workspace===win)workspace=null})
      try{
        const loading=performance.now()
        await win.loadURL(endpoint.origin+'/#'+endpoint.token)
        if(trace)trace.workspace.push({constructMs:loading-opening,loadMs:performance.now()-loading})
      }
      catch(error){if(!win.isDestroyed())win.destroy();throw error}
    })().finally(()=>{openingWorkspace=null})
  }
  await openingWorkspace
  if(quitting||!workspace||workspace.isDestroyed())return
  if(task)workspace.webContents.send('workspace:intake',task)
  workspace.show()
  workspace.focus()
}

async function cancelCurrent(){
  if(!pending||!ep)return
  const previous=pending;pending=null
  await localPost(ep,{kind:'cancel',confirm:previous}).catch(()=>{})
}

if(!app.requestSingleInstanceLock())app.quit()
else{
 app.on('second-instance',reveal)
 app.on('activate',reveal)
 app.on('window-all-closed',()=>app.quit())
 app.on('before-quit',event=>{
   if(quitting)return
   quitting=true
   local.clear()
   globalShortcut.unregisterAll()
   if(backend){
     event.preventDefault()
     backend.stop().finally(()=>app.quit())
   }
 })
 app.whenReady().then(async()=>{
  if(process.platform==='win32')app.setAppUserModelId('uno.skelly.skelldive')
  const emblem=(await fs.readFile(path.join(runtime,'emblem.b64'),'utf8')).trim()
  const icon=nativeImage.createFromBuffer(Buffer.from(emblem,'base64'))
  session.defaultSession.setPermissionRequestHandler((contents,permission,callback,details)=>{
    callback(permission==='media'&&details.isMainFrame&&details.mediaTypes?.length===1&&
      details.mediaTypes[0]==='audio'&&Boolean(microphoneAllowed(contents)))
  })
  session.defaultSession.setPermissionCheckHandler((contents,permission,origin,details)=>
    permission==='media'&&(origin===ep?.origin||contents===bar?.webContents)&&details.mediaType==='audio'&&Boolean(microphoneAllowed(contents)))
  ipcMain.handle('workspace:highlight',(e,box)=>workspaceMain(e)&&highlight(box))
  ipcMain.on('workspace:dismiss',e=>{if(workspaceMain(e))dismissMark()})
  ipcMain.handle('offline:check',e=>workspaceMain(e)?local.check():null)
  ipcMain.handle('offline:chat',(e,text)=>{
    if((trusted(e)||workspaceMain(e))&&typeof text==='string'&&text.trim()&&text.length<=2000)
      return local.run(e.sender,null,text)
    return {error:'Enter up to 2,000 characters.'}
  })
  ipcMain.handle('offline:audio',(e,audio)=>{
    if((workspaceMain(e)&&workspace.isFocused())||(trusted(e)&&bar.isFocused()))return local.run(e.sender,audio)
    return {error:'Return to Workspace and try again.'}
  })
  ipcMain.on('offline:stop',e=>local.cancel(e.sender))
  ipcMain.on('offline:clear',e=>{if(trusted(e)||workspaceMain(e))local.clear()})
  ipcMain.on('panel:stop',e=>{if(trusted(e)||workspaceMain(e))stopPanel()})
  ipcMain.handle('bar:settings',e=>{if(trusted(e))return showSettings()})
  ipcMain.handle('bar:microphone',e=>{
    if(!trusted(e)||!bar.isFocused()||!bar.isVisible())return false
    barMicUntil=Date.now()+15000
    return true
  })
  ipcMain.on('bar:mic-closed',e=>{if(trusted(e))barMicUntil=0})
  ipcMain.on('bar:prepare',e=>{if(trusted(e)&&app.isPackaged&&!quitting)service().catch(()=>{})})
  ipcMain.handle('workspace:microphone',event=>{
    if(!workspaceMain(event)||!workspace.isFocused())return false
    microphoneUntil=Date.now()+15000
    return true
  })
  bar=new BrowserWindow({...bounds.place(screen.getPrimaryDisplay().workArea,null,{width:48,height:48}),
    frame:false,transparent:true,alwaysOnTop:true,resizable:false,show:false,icon,
    webPreferences:preferences('preload.js')})
  locked(bar,(url)=>url===BAR)
  bar.on('blur',()=>{barMicUntil=0})
  bar.once('ready-to-show',()=>{
    revealBar(bar,fit,{initial:true})
    // The idle icon needs no Python process. Warm on expansion.
  })
  try{
    tray=new Tray(icon.resize({width:16,height:16}))
    tray.setToolTip('SkellDive')
    const displays=()=>screen.getAllDisplays().map((display,index)=>({
      label:display.label||'Display '+(index+1),
      click:()=>{
        const current=screen.getAllDisplays().find(d=>d.id===display.id)||screen.getPrimaryDisplay()
        bar.setBounds(bounds.place(current.workArea,null,bar.getBounds()))
        reveal()
      }
    }))
    const refreshTray=()=>tray.setContextMenu(Menu.buildFromTemplate([
      {label:'Stop work and microphone',click:stopPanel},
      {label:'Settings',click:()=>showSettings().catch(()=>{})},
      {label:'Move bar to display',submenu:displays()},
      {label:'Show floating bar',click:reveal},{label:'Open workspace',click:()=>{
        openWorkspace().catch(()=>{if(!quitting)dialog.showErrorBox('SkellDive','The local workspace could not load.')})
      }},
      {type:'separator'},{label:'Quit SkellDive',click:()=>app.quit()}
    ]))
    refreshTray()
    for(const name of ['display-added','display-removed','display-metrics-changed'])screen.on(name,refreshTray)
    tray.on('click',reveal)
  }catch{tray=null}
  const keys=shortcutManager(globalShortcut,()=>bar.isVisible()?hideBar():reveal())
  const preference=path.join(app.getPath('userData'),'floating-shortcut.txt')
  let saved
  try{saved=(await fs.readFile(preference,'utf8')).trim()}catch{}
  keyReady=keys.change(saved)||keys.change(defaultKey)
  let changingKey=false
  ipcMain.handle('workspace:shortcut',async(e,value)=>{
    if(!workspaceMain(e))return null
    if(value===undefined)return {key:keys.current}
    if(!workspace.isFocused()||changingKey||!keys.change(value))
      return {key:keys.current,message:'Shortcut unavailable. Try another combination.'}
    changingKey=keyReady=true
    bar.webContents.send('bar:key',keys.current)
    try{
      await fs.writeFile(preference+'.tmp',keys.current,'utf8')
      await fs.rename(preference+'.tmp',preference)
      return {key:keys.current,message:'Shortcut saved on this computer.'}
    }catch{return {key:keys.current,message:'Shortcut active for this session only.'}}
    finally{changingKey=false}
  })
  for(const name of ['display-added','display-removed','display-metrics-changed']){
    screen.on(name,()=>{dismissMark();if(bar&&!bar.isDestroyed()){const b=bar.getBounds();fit(b.width,b.height)}})
  }
  ipcMain.handle('bar:options',e=>trusted(e)?{keyReady,key:keys.current,canHide:!!tray||keyReady,emblem:'data:image/png;base64,'+emblem}:null)
  ipcMain.handle('bar:ask',async(e,q)=>{
    if(!trusted(e)||typeof q!=='string'||!q.trim()||q.length>2000||requesting)return null
    requesting=true
    try{
      await cancelCurrent()
      const result=await localPost(await service(),{kind:'ask',q})
      pending=typeof result?.review==='string'?result.review:null
      return result
    }finally{requesting=false}
  })
  ipcMain.handle('bar:confirm',async(e,review)=>{
    if(!trusted(e)||typeof review!=='string'||review!==pending||requesting)return null
    pending=null;requesting=true
    try{return await localPost(ep,{kind:'ask',confirm:review})}finally{requesting=false}
  })
  ipcMain.handle('bar:cancel',async(e,review)=>{
    if(trusted(e)&&review===pending&&!requesting)await cancelCurrent()
  })
  ipcMain.on('bar:fit',(e,w,h)=>{if(trusted(e))fit(w,h)})
  ipcMain.handle('bar:workspace',(e,task)=>{
    if(trusted(e)&&typeof task==='string'&&task.length<=2000)return openWorkspace(task)
  })
  ipcMain.on('bar:hide',e=>{if(trusted(e)&&(tray||keyReady))hideBar()})
  ipcMain.on('bar:quit',e=>{if(trusted(e))app.quit()})
  await bar.loadFile(path.join(__dirname,'bar.html'))
 }).catch(err=>{dialog.showErrorBox('SkellDive',err.message);app.quit()})
}
