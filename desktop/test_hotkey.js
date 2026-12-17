const test=require('node:test')
const assert=require('node:assert/strict')
const {defaultKey,validKey,shortcutManager}=require('./hotkey')
test('hotkey replacement keeps the previous binding when registration fails',()=>{
 const registered=new Set()
 const registry={register(key){if(key.endsWith('+B'))return false;registered.add(key);return true},unregister(key){registered.delete(key)}}
 const keys=shortcutManager(registry,()=>{})
 assert.equal(keys.change(defaultKey),true)
 assert.equal(keys.change('Control+Shift+B'),false)
 assert.equal(keys.current,defaultKey)
 assert.equal(keys.change('Alt+Shift+F9'),true)
 assert.deepEqual([...registered],['Alt+Shift+F9'])
 for(const value of ['Shift+B','Super+X','Control+Alt+Delete','Alt+F4','A',null])assert.equal(validKey(value),false)
})
