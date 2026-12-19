// Synthetic only. Supply a reviewed prior copy of studio.js to compare.
const path=require('node:path')
if(process.argv.length!==3)throw Error('Usage: node benchmarks/studio/leading_silence.cjs path/to/prior/studio.cjs')
const base=require(path.resolve(process.argv[2])).compareWaves
const next=require('../../studio').compareWaves
const assert=require('node:assert/strict')
const frames=48000*32, fs=frames*2
function wav(leading,gain,jitter){
 const out=new ArrayBuffer(44+fs*4), d=new DataView(out)
 for(const [at,label] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let i=0;i<4;i++)d.setUint8(at+i,label.charCodeAt(i))
 d.setUint32(4,out.byteLength-8,true);d.setUint32(16,16,true);d.setUint16(20,3,true);d.setUint16(22,2,true)
 d.setUint32(24,48000,true);d.setUint32(28,384000,true);d.setUint16(32,8,true);d.setUint16(34,32,true);d.setUint32(40,fs*4,true)
 const a=new Float32Array(out,44)
 for(let i=leading;i<fs;i++)a[i]=(((i%127)-63)*gain)/128+((jitter&&i%43===0)?1/65536:0)
 return out
}
for(const [label,leading,gain,jitter] of [['aligned +6dB with silence',48000*4,0.5,false],['unaltered timing, different take',48000*4,0.51,true],['+6dB no silence',0,0.5,false]]){
 const x=wav(leading,1,false), y=wav(leading,gain,jitter)
 assert.deepEqual(next(x,y),base(x,y))
 for(const f of [base,next])for(let i=0;i<4;i++)f(x,y)
 const t=[[],[]]
 for(let i=0;i<14;i++)for(const k of (i%2?[0,1]:[1,0])){
  const start=performance.now();[base,next][k](x,y);t[k].push(performance.now()-start)
 }
 const median=xs=>xs.sort((a,b)=>a-b).slice(6,8).reduce((a,b)=>a+b)/2
 console.log(label,t.map(median))
}
