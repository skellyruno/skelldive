const test=require('node:test'),assert=require('node:assert/strict')
const {reviewSpeech,fixedSpeech}=require('./speech_intent')
test('LocalDive intent vocabulary previews whole utterances only',()=>{
 for(const text of ['停止','dur','arrête','रुको','止めて','simama','취소','توقف'])assert.equal(fixedSpeech(text),'stop')
 assert.equal(fixedSpeech('Please clear the screen'),'clear')
 assert.equal(fixedSpeech('Do not stop now'),null)
 assert.equal(fixedSpeech('yes'),'yes')
 assert.equal(fixedSpeech('then open Mail'),'follow-up')
})
test('address must be a whole prefix and the reviewed text is unchanged',()=>{
 assert.deepEqual(reviewSpeech('SkellDive， Can you name it "Mix A"?'),{kind:'ignore'})
 assert.deepEqual(reviewSpeech('skell dive: Can you rename it "Mix A"?'),{kind:'request',text:'Can you rename it "Mix A"?'})
 assert.deepEqual(reviewSpeech('Canopy, show the mixer'),{kind:'request',text:'show the mixer'})
 assert.equal(reviewSpeech('SkellDiver show the mixer').kind,'ignore')
})
test('stops beat holding, while quoted and negated commands are not inferred',()=>{
 assert.equal(reviewSpeech('Please stop!',{held:true}).kind,'stop')
 assert.equal(reviewSpeech('SkellDive, please stop!').kind,'stop')
 for(const q of ['SkellDive, she said click Star','SkellDive, do not click Star','SkellDive, “click Star”','chat in the room'])
  assert.equal(reviewSpeech(q).kind,'ignore')
 assert.deepEqual(reviewSpeech('chat in the room',{held:true}),{kind:'request',text:'chat in the room'})
 assert.equal(reviewSpeech('x'.repeat(2001)).kind,'ignore')
})

test('exact follow-ups require an addressed transcript and explicit simulated history',()=>{
 const opts={hasHistory:true}
 for(const word of ['Again.','the other one','Smaller!']){
  assert.equal(reviewSpeech('SkellDive, '+word).kind,'ignore')
  assert.equal(reviewSpeech(word,opts).kind,'ignore')
  assert.deepEqual(reviewSpeech('SkellDive, '+word,opts),{kind:'request',text:word})
 }
 assert.equal(reviewSpeech('SkellDive, not the other one',opts).kind,'ignore')
 assert.equal(reviewSpeech('SkellDive, “again”',opts).kind,'ignore')
 assert.equal(reviewSpeech('SkellDive, stop',opts).kind,'stop')
})
