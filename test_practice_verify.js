const {test}=require('node:test')
const assert=require('node:assert/strict')
const {verifyPractice,practiceCheckOrder,practiceEvidence}=require('./practice_verify')
const board={title:'private title',selected:false,starred:false,accent:false}

test('claims no success for a mutating workflow with no observable change or assertion',()=>{
  assert.deepEqual(verifyPractice(board,board),{status:'unverified',changed:[],assertions:0})
})
test('a verified assertion can establish completion even if the board is unchanged',()=>{
  assert.deepEqual(verifyPractice(board,board,{assertions:1}),{status:'assertions-passed',changed:[],assertions:1})
})
test('reports changed field names, not title values',()=>{
  assert.deepEqual(verifyPractice(board,{...board,title:'another private title',starred:true}),
    {status:'changed',changed:['title','starred'],assertions:0})
  assert.equal(verifyPractice(board,{}, {assertions:2}).status,'unverified')
})

test('distinguishes checks before and after the final board action',()=>{
  const expect={kind:'expect'},wait={kind:'wait'},click={kind:'target',verb:'click'}
  assert.deepEqual(practiceCheckOrder([expect,click,wait]),{assertions:1,mutating:true,changedAfterCheck:true})
  assert.deepEqual(practiceCheckOrder([click,{kind:'target',verb:'wait for'},wait]),{assertions:1,mutating:true,changedAfterCheck:false})
  assert.deepEqual(practiceCheckOrder([wait,expect,wait]),{assertions:1,mutating:false,changedAfterCheck:false})
  assert.deepEqual(practiceCheckOrder([click]),{assertions:0,mutating:true,changedAfterCheck:false})
})

test('completed evidence counts only final-state checks and never includes field values',()=>{
 const expect={kind:'expect'},click={kind:'click'},previous={kind:'target',verb:'wait for'},mark={kind:'arrow'}
 const result=verifyPractice(board,{...board,title:'never expose this title',starred:true},{assertions:2})
 assert.equal(practiceEvidence([previous,click,expect,{kind:'wait'}],result),'Final state changes: title text, star. Checks at final state: 1 of 2.')
 assert.equal(practiceEvidence([previous,expect,mark],result),'Final state changes: title text, star. Checks at final state: 0 of 2.')
})
