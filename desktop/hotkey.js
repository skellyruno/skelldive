// Windows subset of Opensky hotkey validation and Freefall ShortcutRecorder.
const defaultKey='Control+Shift+Space'
function validKey(value){
  return typeof value==='string'&&/^(?:Control\+Shift|Control\+Alt|Alt\+Shift)\+(?:Space|[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(value)
}
function shortcutManager(registry,toggle){
  let active=null
  function change(key){
    if(!validKey(key))return false
    if(key===active)return true
    try{
      if(!registry.register(key,toggle))return false
    }catch{return false}
    if(active)registry.unregister(active)
    active=key
    return true
  }
  return {change,get current(){return active}}
}
module.exports={defaultKey,validKey,shortcutManager}
