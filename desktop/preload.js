const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('skellBar',Object.freeze({
  options:()=>ipcRenderer.invoke('bar:options'),
  ask:(text)=>ipcRenderer.invoke('bar:ask',text),
  confirm:(review)=>ipcRenderer.invoke('bar:confirm',review),
  cancel:(review)=>ipcRenderer.invoke('bar:cancel',review),
  fit:(width,height)=>ipcRenderer.send('bar:fit',width,height),
  workspace:()=>ipcRenderer.send('bar:workspace'),
  hide:()=>ipcRenderer.send('bar:hide'),
  quit:()=>ipcRenderer.send('bar:quit')
}))
