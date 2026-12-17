const {contextBridge,ipcRenderer}=require('electron')

contextBridge.exposeInMainWorld('skellWorkspace',Object.freeze({
  onIntake:listener=>ipcRenderer.on('workspace:intake',(_event,text)=>listener(text))
}))
