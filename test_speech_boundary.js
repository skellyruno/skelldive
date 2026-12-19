const {test}=require('node:test'),a=require('node:assert/strict')
const {SpeechBoundary,speechRegions}=require('./speech_boundary')
function voice(seconds,rms,state){let end=0,events=[];for(let i=0;i<seconds*100;i++){
 end+=.01
 const e=state.observe(rms(i),.01,end);if(e)events.push(e)
 }return events}
test('a single click does not open a segment and short syllables stay open',()=>{
 a.deepEqual(voice(.3,i=>i===0?.8:0,new SpeechBoundary()),[])
 const edges=voice(.6,i=>i<20&&i!==7?.2:0,new SpeechBoundary())
 a.equal(edges.length,2);a.equal(edges[0].edge,'began');a.equal(edges[1].edge,'ended')
 a.ok(Math.abs(edges[0].time)<1e-12);a.ok(Math.abs(edges[1].time-.2)<1e-10)
})
test('uses WAV sample timing rather than observer clock and closes at EOF',()=>{
 const w={rate:1000,frames:150,data:0,stride:1,read:i=>i<50?0:.1}
 const result=speechRegions(w)
 a.equal(result.regions.length,1)
 a.ok(Math.abs(result.regions[0].start-.05)<1e-10);a.ok(Math.abs(result.regions[0].end-.15)<1e-10)
})
test('rejects non-finite samples rather than marking a region',()=>{
 a.throws(()=>speechRegions({rate:1000,frames:1,data:0,stride:1,read:()=>NaN}),/non-finite/)
})

test('stereo finds either channel and does not cancel opposite-polarity speech',()=>{
 const fixture=read=>({rate:1000,frames:150,data:0,stride:2,channels:2,sampleBytes:1,read})
 for(const w of [fixture(i=>i>=100&&i%2===1?.1:0),fixture(i=>i>=100?(i%2===1?.1:-.1):0)]){
  const r=speechRegions(w)
  a.equal(r.regions.length,1)
  a.ok(Math.abs(r.regions[0].start-.05)<1e-10)
  a.ok(Math.abs(r.regions[0].end-.15)<1e-10)
 }
 a.throws(()=>speechRegions(fixture(i=>i===1?NaN:0)),/non-finite/)
})
