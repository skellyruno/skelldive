const {test}=require('node:test')
const assert=require('node:assert/strict')
const {verifyPractice}=require('./practice_verify')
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
