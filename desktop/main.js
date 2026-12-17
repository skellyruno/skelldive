const {BrowserWindow,app,screen,ipcMain,globalShortcut,Menu,Tray,nativeImage,dialog,session}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {BarBounds}=require('./bar-bounds')
const {startBackend,localPost}=require('./backend')
const KEY='Control+Shift+Space'
const BAR=pathToFileURL(path.join(__dirname,'bar.html')).href
const BASE=app.isPackaged?path.dirname(process.execPath):path.dirname(__dirname)
const adjacent=path.join(path.dirname(process.execPath),'runtime')
const runtime=fs.existsSync(path.join(adjacent,'app.py'))?adjacent:BASE
const python=process.platform==='win32'?path.join(runtime,'python.exe'):(process.env.SKELLDIVE_DEV_PYTHON||'python3')
const bounds=new BarBounds()
let backend,ep,bar,workspace,tray,beat,quitting=false,keyReady=false
let pending,requesting=false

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
function fit(w,h){
  if(!bar||bar.isDestroyed()||!Number.isFinite(w)||!Number.isFinite(h))return
  bar.setBounds(bounds.fit(screen,bar.getBounds(),{width:w,height:h}))
}
function reveal(){
  if(!bar||bar.isDestroyed())return
  const b=bar.getBounds();fit(b.width,b.height);bar.show();bar.focus()
}
function openWorkspace(){
  if(!ep)return
  if(workspace&&!workspace.isDestroyed()){workspace.show();workspace.focus();return}
  workspace=new BrowserWindow({width:1080,height:760,minWidth:355,minHeight:450,
    title:'SkellDive Workspace',backgroundColor:'#080c0a',webPreferences:preferences()})
  locked(workspace,(url)=>{try{return new URL(url).origin===ep.origin}catch{return false}})
  workspace.on('closed',()=>{workspace=null})
  workspace.loadURL(ep.origin+'/#'+ep.token).catch(()=>{
    if(!quitting)dialog.showErrorBox('SkellDive','The local workspace could not load.')
  })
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
 app.on('before-quit',()=>{quitting=true;clearInterval(beat);globalShortcut.unregisterAll();backend?.stop()})
 app.whenReady().then(async()=>{
  if(process.platform==='win32')app.setAppUserModelId('uno.skelly.skelldive')
  const emblem=fs.readFileSync(path.join(runtime,'emblem.b64'),'utf8').trim()
  const icon=nativeImage.createFromBuffer(Buffer.from(emblem,'base64'))
  session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false))
  session.defaultSession.setPermissionCheckHandler(()=>false)
  backend=startBackend({runtime,python,onExit:()=>{if(!quitting)app.quit()}})
  ep=await backend.endpoint
  bar=new BrowserWindow({...bounds.place(screen.getPrimaryDisplay().workArea,null,{width:432,height:48}),
    frame:false,transparent:true,alwaysOnTop:true,resizable:false,show:false,icon,
    webPreferences:preferences('preload.js')})
  locked(bar,(url)=>url===BAR)
  bar.once('ready-to-show',reveal)
  try{
    tray=new Tray(icon.resize({width:16,height:16}))
    tray.setToolTip('SkellDive')
    tray.setContextMenu(Menu.buildFromTemplate([
      {label:'Show floating bar',click:reveal},{label:'Open workspace',click:openWorkspace},
      {type:'separator'},{label:'Quit SkellDive',click:()=>app.quit()}
    ]))
    tray.on('click',reveal)
  }catch{tray=null}
  try{keyReady=globalShortcut.register(KEY,()=>bar.isVisible()?bar.hide():reveal())}catch{}
  for(const name of ['display-added','display-removed','display-metrics-changed']){
    screen.on(name,()=>{if(bar&&!bar.isDestroyed()){const b=bar.getBounds();fit(b.width,b.height)}})
  }
  ipcMain.handle('bar:options',e=>trusted(e)?{keyReady,canHide:!!tray||keyReady,emblem:'data:image/png;base64,'+emblem}:null)
  ipcMain.handle('bar:ask',async(e,q)=>{
    if(!trusted(e)||typeof q!=='string'||!q.trim()||q.length>2000||requesting)return null
    requesting=true
    try{
      await cancelCurrent()
      const result=await localPost(ep,{kind:'ask',q})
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
  ipcMain.on('bar:workspace',e=>{if(trusted(e))openWorkspace()})
  ipcMain.on('bar:hide',e=>{if(trusted(e)&&(tray||keyReady)){cancelCurrent();bar.hide()}})
  ipcMain.on('bar:quit',e=>{if(trusted(e))app.quit()})
  beat=setInterval(()=>localPost(ep,{kind:'ping'}).catch(()=>{}),25000);beat.unref()
  await bar.loadFile(path.join(__dirname,'bar.html'))
 }).catch(err=>{dialog.showErrorBox('SkellDive',err.message);app.quit()})
}
