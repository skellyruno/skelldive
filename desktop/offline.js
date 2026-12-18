const {spawn}=require('node:child_process')
const path=require('node:path')
const fs=require('node:fs')
const net=require('node:net')
const {randomUUID}=require('node:crypto')
const {backendEnvironment}=require('./backend')

function wave(samples){
  if(!(samples instanceof Int16Array)||!samples.length||samples.length>352000)throw Error('Invalid recording')
  const size=samples.byteLength, out=Buffer.alloc(44+size)
  out.write('RIFF');out.writeUInt32LE(size+36,4);out.write('WAVEfmt ',8)
  out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22)
  out.writeUInt32LE(16000,24);out.writeUInt32LE(32000,28)
  out.writeUInt16LE(2,32);out.writeUInt16LE(16,34)
  out.write('data',36);out.writeUInt32LE(size,40)
  Buffer.from(samples.buffer,samples.byteOffset,size).copy(out,44)
  return out
}

function prompt(turns,text){
  const part=(role,value)=>'<|im_start|>'+role+'\n'+value.replaceAll('<|','< |')+'<|im_end|>\n'
  return part('system','You are SkellDive, a friendly local chat assistant. Answer the latest question directly. Use the previous conversation. Keep replies short. You cannot see or control the computer.')+
    turns.map(([q,a])=>part('user',q.slice(0,500))+part('assistant',a.slice(0,600))).join('')+
    part('user',text)+'<|im_start|>assistant\n<think>\n\n</think>\n\n'
}

function engineSpec(dir,speech){
  const cwd=speech?path.join(dir,'voice'):dir
  const model=speech?'ggml-base-q5_1.bin':'chat.gguf'
  const exe=path.join(cwd,speech?'whisper-cli.exe':'llama-completion.exe')
  return {cwd,model,exe}
}
function usableEngineFile(info){return info.isFile()&&info.size>0}
function presentEngineFile(file){
  try{return usableEngineFile(fs.lstatSync(file))}catch{return false}
}
async function checkEngineFiles(dir){
  async function exists(file){
    try{
      const info=await fs.promises.lstat(file)
      return usableEngineFile(info)
    }catch{return false}
  }
  async function inspect(speech){
    const {cwd,model,exe}=engineSpec(dir,speech)
    const [engine,weights]=await Promise.all([exists(exe),exists(path.join(cwd,model))])
    return {engine,weights}
  }
  const [chat,voice]=await Promise.all([inspect(false),inspect(true)])
  return {chat,voice}
}

function offline(dir){
  const turns=[]
  let active
  function cancel(owner){
    if(active&&(!owner||active.owner===owner))active.stop()
  }
  function run(owner,audio,text){
    if(active)return Promise.resolve({error:'Another local request is running. Stop it first.'})
    const speech=audio!=null
    const {cwd,model,exe}=engineSpec(dir,speech)
    if(!presentEngineFile(exe)||!presentEngineFile(path.join(cwd,model)))
      return Promise.resolve({error:'Offline engine or model missing. Extract the complete portable ZIP.'})
    const input=speech?wave(audio):prompt(turns,text)
    return new Promise(resolve=>{
      let child,server,output='',timer
      const job={owner,stop:()=>finish('Stopped.')}
      active=job
      function finish(error){
        if(active!==job)return
        active=null
        clearTimeout(timer)
        if(server?.listening)server.close()
        if(child?.exitCode===null)child.kill()
        const result=output.replace(/\s*\[end of text\]\s*$/,'').trim()
        if(error||!result)return resolve({error:error||(speech?'No speech recognized.':'No answer received.')})
        if(!speech){turns.push([text,result]);if(turns.length>2)turns.shift()}
        resolve({text:result})
      }
      const failed=()=>finish('Local inference failed. Check the extracted files and CPU support.')
      timer=setTimeout(()=>finish('Local request timed out.'),90000)
      function launch(args){
        if(active!==job){server?.close();return}
        child=spawn(exe,['-m',model,'-t','4',...args],{
          cwd,windowsHide:true,env:backendEnvironment(),stdio:['pipe','pipe','ignore']})
        child.on('error',failed)
        child.stdin.on('error',()=>{})
        child.stdin.end(speech?input:undefined)
        child.stdout.setEncoding('utf8').on('data',piece=>{
          if(active!==job)return
          output+=piece
          if(output.length>16000)return failed()
          if(!speech&&!owner.isDestroyed())owner.send('offline:reply',output.replace(/\s*\[end of text\]\s*$/,'').trimStart())
        })
        child.on('close',code=>code===0?finish():failed())
      }
      if(speech)return launch(['-nt','-np','-otxt','-of','-','-bs','1','-l','auto','-f','-'])
      // llama-completion accepts a filename. Keep prompts off disk and out of argv.
      const pipe='\\\\.\\pipe\\skelldive-'+randomUUID()
      server=net.createServer(socket=>{
        socket.on('error',failed)
        if(active!==job)return socket.destroy()
        server.close()
        socket.end(input)
      })
      server.on('error',failed)
      server.listen(pipe,()=>launch(['--color','off','--no-warmup','--no-display-prompt','-no-cnv','-n','192',
        '-c','4096','--temp','0.25','--seed','42','-f',pipe]))
    })
  }
  return {run,cancel,check:()=>checkEngineFiles(dir),clear(){cancel();turns.length=0}}
}
module.exports={offline,wave,prompt}
