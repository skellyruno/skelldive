/* OpenSkydive panel dictation. A user gesture owns exactly one short recording.
   No voice result can call ask, confirm or chat. */
function barVoice({api,bar,input,fit,announce,closeResult,blocked}){
  const byId=id=>document.getElementById(id)
  const panel=byId('listening'), status=byId('mic-state'), stop=byId('mic-stop')
  const canvas=byId('mic-meter'), pen=canvas.getContext('2d')
  let job=null
  function release(j){
    clearTimeout(j.timer)
    clearInterval(j.level)
    if(j.recorder?.state==='recording')j.recorder.stop()
    j.stream?.getTracks().forEach(t=>t.stop())
    if(j.context){j.context.close().catch(()=>{});j.context=null}
    api?.closeMicrophone?.()
  }
  function end(j,message){
    if(job!==j)return
    job=null
    release(j)
    panel.hidden=true
    bar.dataset.view='open'
    fit()
    if(message)announce(message)
    input.focus()
  }
  function abort(){
    if(!job)return
    if(job.decoding)api.stopLocal()
    end(job,'')
  }
  function meter(j){
    const context=j.context=new AudioContext()
    const analyser=context.createAnalyser()
    analyser.fftSize=1024
    context.createMediaStreamSource(j.stream).connect(analyser)
    const samples=new Float32Array(analyser.fftSize)
    const levels=new Float32Array(16)
    pen.fillStyle='#8aff6d'
    j.level=setInterval(()=>{
      analyser.getFloatTimeDomainData(samples)
      const rms=Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length)
      levels.copyWithin(0,1)
      levels[15]=Math.min(1,Math.max(0,(20*Math.log10(Math.max(.0001,rms))+56)/46))
      pen.clearRect(0,0,84,26)
      levels.forEach((value,i)=>pen.fillRect(2+i*5,12-11*value,3,2+22*value))
    },50)
  }
  async function transcribe(j){
    if(j!==job)return
    release(j)
    if(!j.finished||!j.chunks.length){end(j,'No audio captured. Try again.');return}
    j.decoding=true
    stop.hidden=true
    canvas.hidden=true
    status.textContent='Transcribing offline…'
    try{
      const bytes=await new Blob(j.chunks).arrayBuffer()
      const clip=await new OfflineAudioContext(1,1,16000).decodeAudioData(bytes)
      if(job!==j)return
      if(clip.length>352000)throw Error()
      const pcm=new Int16Array(clip.length)
      const channels=Array.from({length:clip.numberOfChannels},(_,i)=>clip.getChannelData(i))
      for(let i=0;i<pcm.length;i++){
        let total=0
        for(const c of channels)total+=c[i]
        pcm[i]=Math.min(32767,Math.max(-32768,Math.round(total*32768/channels.length)))
      }
      const result=await api.transcribe(pcm)
      if(job!==j)return
      if(result.error){end(j,result.error);return}
      const draft=[input.value.trim(),result.text.trim()].filter(Boolean).join(' ')
      if(draft.length>input.maxLength){end(j,'Draft full. Copy the transcript below.\n'+result.text);return}
      input.value=draft
      end(j,'Review your words above. Enter submits, Escape dismisses.')
    }catch{end(j,'Transcription unavailable. Check the local engine files in Workspace.')}
  }
  function finish(){
    if(!job||job.finished)return
    if(!job.recorder){abort();return}
    job.finished=true
    status.textContent='Finishing…'
    stop.disabled=true
    release(job)
  }
  async function start(held=false){
    if(!api?.requestMicrophone||job||blocked())return
    closeResult()
    const j=job={held,chunks:[]}
    bar.dataset.view='voice'
    panel.hidden=stop.hidden=stop.disabled=canvas.hidden=false
    pen.clearRect(0,0,84,26)
    status.textContent='Requesting mic…'
    fit()
    stop.focus()
    j.timer=setTimeout(()=>end(j,'Microphone request expired.'),15000)
    try{
      const granted=await api.requestMicrophone()
      if(job!==j)return
      if(!granted)throw Error()
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false})
      if(job!==j){stream.getTracks().forEach(t=>t.stop());return}
      j.stream=stream
      api.closeMicrophone()
      if(!document.hasFocus()){abort();return}
      const recorder=j.recorder=new MediaRecorder(stream,{mimeType:'audio/webm;codecs=opus'})
      recorder.ondataavailable=e=>{if(job===j&&e.data.size)j.chunks.push(e.data)}
      recorder.onstop=()=>transcribe(j)
      recorder.onerror=()=>end(j,'Recording interrupted.')
      for(const track of stream.getTracks())track.onended=()=>end(j,'Microphone disconnected.')
      recorder.start()
      clearTimeout(j.timer)
      j.timer=setTimeout(finish,20000)
      status.textContent=held?'Listening · hold V':'Listening · 20s max'
      try{meter(j)}catch{canvas.hidden=true}
    }catch(e){
      end(j,e.name==='NotFoundError'?'No microphone found.':'Cannot record. Check microphone permission and device.')
    }
  }
  stop.onclick=finish
  byId('mic-discard').onclick=abort
  window.addEventListener('blur',abort)
  window.addEventListener('pagehide',abort)
  return {start,finish,abort,get active(){return !!job},get held(){return !!job?.held}}
}
