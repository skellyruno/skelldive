const {test}=require('node:test')
const assert=require('node:assert/strict')
const {annotationCallout,annotationOverlap}=require('./practice_annotation')
test('stand clear of board controls at all four corners',()=>{
 const board={x:20,y:35,width:370,height:160}
 for(const x of [27,330])for(const y of [42,146]){
  const anchor={x,y,width:41,height:35}
  const f=annotationCallout(board,{width:120,height:30},anchor,[anchor])
  assert.equal(f.clear,true);assert.equal(annotationOverlap(f,anchor),0)
  assert.ok(f.x>=board.x&&f.y>=board.y&&f.x+f.width<=390&&f.y+f.height<=195)
 }
})
test('crowded layout reports fallback rather than safe space',()=>{
 const board={x:0,y:0,width:58,height:48}
 assert.equal(annotationCallout(board,{width:120,height:30},board,[board]).clear,false)
 assert.equal(annotationCallout({...board,width:0},{width:10,height:10}),null)
})
