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

test('discarding an imported voice clip during read skips decode and transcription',async()=>{
  let resolveRead
  const bytes=new Promise(resolve=>{resolveRead=resolve})
  const elements=new Map()
  const getElementById=id=>{
    if(!elements.has(id))elements.set(id,{addEventListener(){},removeAttribute(){},
      pause(){},load(){},focus(){}})
    return elements.get(id)
  }
  let decodes=0,transcriptions=0,revoked=0
  const document={getElementById}
  const host={stopLocal(){},transcribe(){transcriptions++}}
  vm.runInNewContext(source+'\nvoiceCapture()',{
    document,window:{skellWorkspace:host,MediaRecorder:()=>{},addEventListener(){}},
    navigator:{mediaDevices:{getUserMedia(){}}},
    URL:{createObjectURL:()=> 'blob:fixture',revokeObjectURL(){revoked++}},
    OfflineAudioContext:class {decodeAudioData(){decodes++;return {length:0}}}
  })
  const input=getElementById('voice-import')
  input.files=[{name:'example.wav',size:45,arrayBuffer:()=>bytes}]
  input.onchange()
  const request=getElementById('voice-transcribe').onclick()
  getElementById('voice-clear').onclick()
  resolveRead(new ArrayBuffer(45))
  await request
  assert.equal(decodes,0)
  assert.equal(transcriptions,0)
  assert.equal(revoked,1)
  assert.equal(getElementById('voice-start').disabled,false)
  assert.equal(getElementById('voice-status').textContent,'Recording discarded.')
})

test('manual input refresh never records and retains missing selected input without fallback',async()=>{
  const nodes=new Map(), listeners={}
  function getElementById(id){
    if(!nodes.has(id))nodes.set(id,{value:'',options:[],open:true,focus(){},
      addEventListener(name,fn){(listeners[id]??={})[name]=[...(listeners[id]?.[name]??[]),fn]},
      replaceChildren(...options){this.options=options;this.value=options[0]?.value||''},
      add(option){this.options.push(option)}
    })
    return nodes.get(id)
  }
  const pending=[]
  let permissions=0, recordings=0
  vm.runInNewContext(source+'\nvoiceCapture()',{
    document:{getElementById},
    window:{skellWorkspace:{requestMicrophone(){permissions++}},MediaRecorder:()=>{},addEventListener(){}},
    navigator:{mediaDevices:{getUserMedia(){recordings++},enumerateDevices(){return new Promise(resolve=>pending.push(resolve))}}},
    Option:function(text,value){this.text=text;this.value=value}
  })
  const refresh=getElementById('voice-refresh').onclick, device=getElementById('voice-device')
  assert.equal(typeof refresh,'function')
  let updating=refresh()
  pending.shift()([{kind:'audioinput',deviceId:'interface',label:'Interface'},{kind:'videoinput',deviceId:'camera',label:'Camera'}])
  await updating
  device.value='interface'
  updating=refresh()
  pending.shift()([{kind:'audioinput',deviceId:'laptop',label:'Laptop mic'}])
  await updating
  assert.equal(device.value,'interface')
  assert.match(getElementById('voice-devices-status').textContent,/unavailable/i)
  await getElementById('voice-start').onclick()
  assert.equal(permissions,0);assert.equal(recordings,0)
  updating=refresh()
  getElementById('voice-note').open=false
  for(const callback of listeners['voice-note'].toggle)callback()
  pending.shift()([{kind:'audioinput',deviceId:'stale',label:'Stale'}])
  await updating
  assert.ok(!device.options.some(o=>o.value==='stale'))
})

test('selecting a new voice file during transcription discards the old result',async()=>{
  let finishOld
  const oldResult=new Promise(resolve=>{finishOld=resolve}), nodes=new Map()
  const getElementById=id=>{
    if(!nodes.has(id))nodes.set(id,{addEventListener(){},removeAttribute(){},pause(){},load(){},
      focus(){},dispatchEvent(){},value:'',maxLength:2000})
    return nodes.get(id)
  }
  let transcriptions=0,stops=0,nextUrl=0
  const host={stopLocal(){stops++},transcribe(){
    return ++transcriptions===1?oldResult:{text:'new result'}
  }}
  vm.runInNewContext(source+'\nvoiceCapture()',{
    document:{getElementById}, window:{skellWorkspace:host,MediaRecorder:()=>{},addEventListener(){}},
    navigator:{mediaDevices:{getUserMedia(){}}},
    URL:{createObjectURL:()=> 'blob:'+ ++nextUrl,revokeObjectURL(){}},
    OfflineAudioContext:class {decodeAudioData(){return {length:2,numberOfChannels:1,getChannelData:()=>Float32Array.of(0,.5)}}},
    Event:class {}
  })
  const input=getElementById('voice-import'), transcribe=getElementById('voice-transcribe')
  const select=name=>{
    input.files=[{name,size:45,arrayBuffer:async()=>new ArrayBuffer(45)}]
    input.onchange()
  }
  select('old.wav')
  const first=transcribe.onclick()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(transcriptions,1)
  select('replacement.wav')
  assert.equal(stops,1)
  assert.equal(getElementById('voice-start').disabled,false)
  finishOld({text:'stale result'})
  await first
  assert.equal(getElementById('flow-task').value,'')
  await transcribe.onclick()
  assert.equal(getElementById('flow-task').value,'new result')
})
