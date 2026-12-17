const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('skellBar',Object.freeze({
  chat:text=>ipcRenderer.invoke('offline:chat',text),
  onReply:fn=>ipcRenderer.on('offline:reply',(_,text)=>fn(text)),
  stopLocal:()=>ipcRenderer.send('offline:stop'),
  clearLocal:()=>ipcRenderer.send('offline:clear'),
  onKey:listener=>ipcRenderer.on('bar:key',(_,key)=>listener(key)),
  options:()=>ipcRenderer.invoke('bar:options'),
  ask:(text)=>ipcRenderer.invoke('bar:ask',text),
  confirm:(review)=>ipcRenderer.invoke('bar:confirm',review),
  cancel:(review)=>ipcRenderer.invoke('bar:cancel',review),
  fit:(width,height)=>ipcRenderer.send('bar:fit',width,height),
  workspace:(task)=>ipcRenderer.invoke('bar:workspace',task),
  onHide:(listener)=>ipcRenderer.on('bar:hidden',()=>listener()),
  hide:()=>ipcRenderer.send('bar:hide'),
  quit:()=>ipcRenderer.send('bar:quit')
}))
