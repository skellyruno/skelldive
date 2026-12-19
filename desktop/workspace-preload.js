const {contextBridge,ipcRenderer}=require('electron')

contextBridge.exposeInMainWorld('skellWorkspace',Object.freeze({
  onSettings:fn=>ipcRenderer.on('workspace:settings',()=>fn()),
  onStop:fn=>ipcRenderer.on('panel:stop',()=>fn()),
  stopAll:()=>ipcRenderer.send('panel:stop'),
  shortcut:value=>ipcRenderer.invoke('workspace:shortcut',value),
  offlineFiles:()=>ipcRenderer.invoke('offline:check'),
  chat:text=>ipcRenderer.invoke('offline:chat',text),
  onReply:fn=>ipcRenderer.on('offline:reply',(_,text)=>fn(text)),
  stopLocal:()=>ipcRenderer.send('offline:stop'),
  clearLocal:()=>ipcRenderer.send('offline:clear'),
  highlight:box=>ipcRenderer.invoke('workspace:highlight',box),
  dismissMark:()=>ipcRenderer.send('workspace:dismiss'),
  transcribe:audio=>ipcRenderer.invoke('offline:audio',audio),
  onIntake:listener=>ipcRenderer.on('workspace:intake',(_event,text)=>listener(text)),
  requestMicrophone:()=>ipcRenderer.invoke('workspace:microphone')
}))
