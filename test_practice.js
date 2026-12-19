const {test}=require('node:test')
const assert=require('node:assert/strict')
const {freshBoard,compileBoard,applyBoard,runBoard}=require('./practice')
test('deterministic isolated run with named input and assertions',()=>{
 const plan=compileBoard('click Title; type {{project}}; click Star; click Color; expect Purple; expect Starred')
 const state=runBoard(plan,{project:'Skelly Master 2'})
 assert.deepEqual(state,{title:'Skelly Master 2',selected:false,starred:true,accent:true})
 assert.deepEqual(runBoard(plan,{project:'Skelly Master 2'}),state)
})
test('legacy pauses and target checks stay on the board',()=>{
 const plan=compileBoard('wait; wait for Star; click Star; expect Starred')
 assert.equal(runBoard(plan,{}).starred,true)
 assert.throws(()=>runBoard(compileBoard('wait for Purple'),{}),/Step 1/)
 assert.throws(()=>compileBoard('wait for Firefox'))
})
test('named targets bind as a single label in a 40-step Opendive plan',()=>{
 const plan=compileBoard(['click {{control}}','wait for {{state}}',...Array(38).fill('expect Starred')].join('; '))
 assert.equal(runBoard(plan,{control:'Star',state:'starred'}).starred,true)
 assert.throws(()=>runBoard(plan,{control:'Star; click Color',state:'starred'}),/Choose/)
 assert.throws(()=>compileBoard(Array(41).fill('wait').join('; ')))
})
test('input is data, not another command',()=>{
 const plan=compileBoard('click Title; type {{project}}; expect Unstarred')
 assert.equal(runBoard(plan,{project:'Skell; click Star'}).title,'Skell; click Star')
})
test('malformed, unbound, stale selection and failed expectations are rejected',()=>{
 assert.throws(()=>compileBoard('open notepad'),/Step 1/)
 assert.throws(()=>runBoard(compileBoard('click Title; type {{project}}'),{}),/Step 2/)
 assert.throws(()=>runBoard(compileBoard('type {{project}}'),{project:'Skelly'}),/Click Title/)
 assert.throws(()=>runBoard(compileBoard('expect Purple'),{}),/found unstarred \/ green/)
 const initial=freshBoard()
 assert.equal(applyBoard(initial,{kind:'click',key:'star'}).starred,true)
 assert.equal(initial.starred,false)
})

test('quoted chains are transient rehearsal only',()=>{
 const raw='click Title, then type “A; and then B” and then click Star; expect Starred'
 const plan=compileBoard(raw,{rehearsal:true})
 const result=runBoard(plan,{})
 assert.equal(result.title,'A; and then B')
 assert.equal(result.starred,true)
 assert.throws(()=>compileBoard(raw))
 for(const bad of ['click Title; type "bad','click Title; type "bad“','click Title then launch Calculator','click Title; type " "']){
   assert.throws(()=>compileBoard(bad,{rehearsal:true}))
 }
})

test('two-target arrows and clear are inert and rehearsal-only',()=>{
 const raw='draw an arrow from Title to Color; clear marks'
 const plan=compileBoard(raw,{rehearsal:true})
 assert.deepEqual(plan,[{kind:'arrow',from:'title',to:'color'},{kind:'clearMarks'}])
 assert.deepEqual(runBoard(plan,{}),freshBoard())
 assert.throws(()=>compileBoard(raw))
 assert.throws(()=>compileBoard('draw an arrow from Star to star',{rehearsal:true}))
 assert.throws(()=>compileBoard('draw an arrow from Title to a desktop window',{rehearsal:true}))
})
