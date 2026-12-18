const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const source=fs.readFileSync(path.join(__dirname,'voice_capture.js'),'utf8')
const pcm=vm.runInNewContext(source+'\nvoiceNotePcm16')
function encode(...channels){
  const data=channels.map(channel=>Float32Array.from(channel))
  return Array.from(pcm({numberOfChannels:data.length,getChannelData:i=>data[i]}))
}
test('mono keeps rounding and signed PCM16 clipping',()=>{
  assert.deepEqual(encode([-2,-1,-.5,0,.5,1,2]),[-32768,-32768,-16384,0,16384,32767,32767])
})
test('voice on either stereo side survives equally',()=>{
  assert.deepEqual(encode([0,0,0],[.5,-.5,1]),[8192,-8192,16384])
  assert.deepEqual(encode([.5,-.5,1],[0,0,0]),[8192,-8192,16384])
})
test('matching channels preserve gain and a multichannel sum does not clip silently',()=>{
  assert.deepEqual(encode([.5,-1],[.5,-1]),[16384,-32768])
  assert.deepEqual(encode([0],[0],[.75]),[8192])
})
