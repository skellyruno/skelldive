// Draft 1's non-activating Windows reveal; no capture or focus polling.
function revealBar(win,fit,{initial=false,platform=process.platform}={}){
 if(!win||win.isDestroyed())return
 const bounds=win.getBounds()
 fit(bounds.width,bounds.height)
 if(initial&&platform==='win32'){
   if(!win.isVisible())win.showInactive()
   return
 }
 win.show()
 win.focus()
}
module.exports={revealBar}
