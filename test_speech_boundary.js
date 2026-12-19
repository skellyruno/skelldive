const {test}=require('node:test'),a=require('node:assert/strict')
const {SpeechBoundary,speechRegions,speechRegionCsv}=require('./speech_boundary')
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

test('window RMS measures brief sound without counting it as a region',()=>{
 const r=speechRegions({rate:1000,frames:300,data:0,stride:1,read:i=>i<10?.5:0})
 a.equal(r.count,0);a.equal(r.spanSeconds,0);a.equal(r.peakRms,.5)
})
test('span totals include every endpoint even when rendered region rows are capped',()=>{
 const r=speechRegions({rate:1000,frames:220*200,data:0,stride:1,read:i=>i%220<50?.125:0})
 a.equal(r.count,200);a.equal(r.regions.length,200);a.equal(r.clipped,false)
 const more=speechRegions({rate:1000,frames:220*205,data:0,stride:1,read:i=>i%220<50?.125:0})
 a.equal(more.count,205);a.equal(more.regions.length,200);a.equal(more.clipped,true)
 a.ok(Math.abs(more.spanSeconds-10.25)<1e-9)
})

test('CSV keeps absolute frame positions, with a clearly exclusive end',()=>{
 const rate=44100, csv=speechRegionCsv([{start:401/rate,end:2468/rate}],rate).trim().split('\r\n')
 a.deepEqual(csv,['region,start_frame,end_frame_exclusive,sample_rate_hz,start_seconds,end_seconds',
  '1,401,2468,44100,0.009092971,0.055963719'])
})

test('validated stereo PCM fast path preserves all region results and reader errors',()=>{
 const w={rate:1000,frames:379,data:2,stride:4,channels:2,sampleBytes:2,read:p=>
   p<200||p>730?0:(p%4===0?.125:-.0625)}
 a.deepEqual(speechRegions({...w,float:false}),speechRegions({...w,float:true}))
 a.throws(()=>speechRegions({...w,float:false,read:()=>{throw Error('WAV contains nonzero sample padding.')}}),/padding/)
})
