const {test} = require('node:test')
const assert = require('node:assert/strict')
const {analyzeWave, waveReport, compareWaves} = require('./studio')
function chunk(id, body) {
  const out = Buffer.alloc(8 + body.length + (body.length & 1))
  out.write(id, 0); out.writeUInt32LE(body.length, 4); body.copy(out, 8); return out
}
function wav(samples, {format=1, channels=1, bits=16, extended=false, reorder=false, validBits=bits}={}) {
  const fmt = Buffer.alloc(extended ? 40 : 16), bytes = bits/8, rate=48000
  fmt.writeUInt16LE(extended ? 0xfffe : format, 0);fmt.writeUInt16LE(channels, 2)
  fmt.writeUInt32LE(rate, 4);fmt.writeUInt32LE(rate*bytes*channels, 8)
  fmt.writeUInt16LE(bytes*channels, 12);fmt.writeUInt16LE(bits, 14)
  if(extended){fmt.writeUInt16LE(22,16);fmt.writeUInt16LE(validBits,18);fmt.writeUInt16LE(format,24);Buffer.from('00001000800000aa00389b71','hex').copy(fmt,28)}
  const data = Buffer.alloc(samples.length*bytes)
  samples.forEach((x,i)=>format===3?data.writeFloatLE(x,i*bytes):data.writeIntLE(x,i*bytes,bytes))
  const chunks = [chunk('fmt ',fmt),chunk('JUNK',Buffer.from([3])),chunk('data',data)]
  if(reorder)chunks.reverse()
  const b = Buffer.concat([Buffer.from('RIFF0000WAVE'),...chunks]);b.writeUInt32LE(b.length-8,4);return b
}
const ab = b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
test('mono endpoints count once with exact RMS and DC',()=>{
  const w=analyzeWave(ab(wav([-32768,0,16384])))
  assert.equal(w.fullScale,1);assert.equal(w.peak,1);assert.equal(w.dc[0],-1/6)
  assert.equal(w.rms,Math.sqrt(1.25/3));assert.equal(w.correlation,null)
})
test('anti-phase stereo and polarity',()=>{
  const w=analyzeWave(ab(wav([100,-100,-100,100],{channels:2})))
  assert.equal(w.correlation,-1);assert.equal(w.balance,0)
  assert.deepEqual(w.dc,[0,0])
})
test('PCM 24/32, odd padding, reordered chunks',()=>{
  for(const bits of [24,32]){
    const w=analyzeWave(ab(wav([-(2**(bits-1))],{bits,reorder:true})))
    assert.equal(w.peak,1);assert.equal(w.fullScale,1);assert.equal(w.dc[0],-1)
  }
})
test('float over-range stays visible, including extensible GUID',()=>{
  for(const extended of [false,true]){
    const f=ab(wav([1.25,-0.25],{format:3,bits:32,extended}))
    const w=analyzeWave(f)
    assert.equal(w.peak,1.25); assert.equal(w.fullScale,1);assert.match(waveReport(f),/1\.94 dBFS/)
  }
})
test('silence and invalid data',()=>{
  const w=analyzeWave(ab(wav([0,0],{channels:2})))
  assert.equal(w.rms,0);assert.equal(w.crest,null);assert.equal(w.balance,null)
  assert.throws(()=>analyzeWave(ab(wav([NaN],{format:3,bits:32}))))
  assert.throws(()=>analyzeWave(ab(wav([0]).subarray(0,-1))))
  const broken=wav([0]);broken.writeUInt16LE(8,32)
  assert.throws(()=>analyzeWave(ab(broken)))
})

test('extensible padded PCM measures declared precision and matches equivalent samples',()=>{
  for(const [bits,validBits] of [[24,20],[32,24]]){
    const max=2**(validBits-1), pad=2**(bits-validBits)
    const values=[-max,max-1,max-2,max/2,0]
    const padded=ab(wav(values.map(x=>x*pad),{bits,validBits,extended:true}))
    const equivalent=ab(wav(values.map(x=>x/max),{format:3,bits:32}))
    const w=analyzeWave(padded)
    assert.equal(w.peak,1)
    assert.equal(w.fullScale,2)
    assert.equal(w.validBits,validBits)
    assert.match(waveReport(padded),new RegExp(validBits+'-bit PCM in '+bits+'-bit storage'))
    const result=compareWaves(padded,equivalent)
    assert.equal(result.differenceRms,0)
    assert.equal(result.matchedDifferenceRms,0)
  }
})
test('extensible PCM rejects impossible precision and nonzero padding',()=>{
  for(const validBits of [0,33]){
    assert.throws(()=>analyzeWave(ab(wav([0],{bits:32,validBits,extended:true}))),/Unsupported WAV/)
  }
  assert.throws(()=>analyzeWave(ab(wav([-255],{bits:32,validBits:24,extended:true}))),/padding/)
  assert.throws(()=>analyzeWave(ab(wav([0],{format:3,bits:32,validBits:24,extended:true}))),/Unsupported WAV/)
})

test('mono scan matches the corresponding channel of duplicated stereo across encodings',()=>{
 for(const opts of [{bits:16},{bits:24},{bits:32},{bits:32,extended:true,validBits:24},{format:3,bits:32}]){
  const samples=opts.format===3?[1.25,-.5,0,.125,-.25]:[-(2**(opts.bits-1)),512,-256,0,256]
  const mono=analyzeWave(ab(wav(samples,opts)))
  const stereo=analyzeWave(ab(wav(samples.flatMap(x=>[x,x]),{...opts,channels:2})))
  for(const key of ['peak','rms','crest','frames']) assert.equal(mono[key],stereo[key])
  assert.equal(mono.dc[0],stereo.dc[0])
  assert.equal(mono.channelPeaks[0],stereo.channelPeaks[0])
  assert.equal(2*mono.fullScale,stereo.fullScale)
 }
})
