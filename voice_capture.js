// decodeAudioData resamples but keeps the file's channels. Preserve speech on either side.
function voiceNotePcm16(audio) {
  const first = audio.getChannelData(0)
  const pcm = new Int16Array(first.length)
  const sample16 = x => Math.max(-32768, Math.min(32767, Math.round(x * 32768)))
  if (audio.numberOfChannels === 1) {
    for (let i = 0; i < pcm.length; i++) pcm[i] = sample16(first[i])
    return pcm
  }
  const channels = Array.from({length: audio.numberOfChannels}, (_, i) => audio.getChannelData(i))
  for (let i = 0; i < pcm.length; i++) {
    let sum = 0
    for (const channel of channels) sum += channel[i]
    pcm[i] = sample16(sum / channels.length)
  }
  return pcm
}

/* The desktop host grants a short, audio-only permission after Record. */
function voiceCapture() {
  const panel = document.getElementById('voice-note')
  const host = window.skellWorkspace
  if (!host || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return () => {}
  const start = document.getElementById('voice-start')
  const device = document.getElementById('voice-device')
  // Like LocalDive's explicit refresh, this only lists inputs; it opens no stream.
  const deviceStatus = document.getElementById('voice-devices-status')
  let deviceScan=0, unavailable=''
  async function refreshInputs(){
    const scan=++deviceScan
    deviceStatus.textContent='Checking available inputs…'
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      if(scan!==deviceScan||!panel.open)return
      const saved=device.value
      const inputs=devices.filter(d=>d.kind==='audioinput'&&d.deviceId&&d.deviceId!=='default')
      device.replaceChildren(new Option('Default microphone',''))
      for(const d of inputs)device.add(new Option(d.label||'Input '+device.length,d.deviceId))
      unavailable=saved&&!inputs.some(d=>d.deviceId===saved)?saved:''
      if(unavailable)device.add(new Option('Previous input (unavailable)',unavailable))
      device.value=saved
      deviceStatus.textContent=unavailable?'Selected input unavailable. Choose another or refresh after reconnecting.':
        (inputs.length?'Recording inputs updated.':'No named inputs visible. Default microphone is still an option.')
    }catch{
      if(scan===deviceScan&&panel.open)deviceStatus.textContent='Could not refresh inputs. Existing selection is unchanged.'
    }
  }
  document.getElementById('voice-refresh').onclick=()=>{if(!active)return refreshInputs()}
  device.onchange=()=>{deviceStatus.textContent=device.value&&device.value===unavailable?'Selected input unavailable. Choose another or refresh after reconnecting.':''}
  panel.addEventListener('toggle',()=>{if(panel.open)refreshInputs()})
  const stop = document.getElementById('voice-stop')
  const clear = document.getElementById('voice-clear')
  const status = document.getElementById('voice-status')
  const playback = document.getElementById('voice-playback')
  const save = document.getElementById('voice-save')
  const inputFile=document.getElementById('voice-import')
  inputFile.onchange=()=>{
    const file=inputFile.files[0]
    inputFile.value=''
    if(!file)return
    if(active){status.textContent='Stop or discard the recording before selecting a file.';return}
    if(!/\.(wav|webm)$/i.test(file.name)||!file.size||file.size>4194304){
      status.textContent='Choose a WAV or WebM up to 4 MiB.'
      return
    }
    forgetAudio()
    recording=file
    url=URL.createObjectURL(file)
    playback.src=url
    playback.hidden=transcribe.hidden=false
    status.textContent='Local file selected. Listen or transcribe offline.'
  }
  const transcribe = document.getElementById('voice-transcribe')
  let active, url, decoding, recording
  transcribe.onclick = async () => {
    const source = url
    if (!source || decoding) return
    decoding = source
    transcribe.disabled = start.disabled = true
    status.textContent = 'Transcribing offline… Discard to cancel.'
    try {
      const bytes = await recording.arrayBuffer()
      if (url !== source) return
      const context = new OfflineAudioContext(1, 1, 16000)
      const audio = await context.decodeAudioData(bytes)
      if (url !== source) return
      if(audio.length>352000){status.textContent='Choose a clip up to 20 seconds.';return}
      const pcm = voiceNotePcm16(audio)
      const result = await host.transcribe(pcm)
      if (url !== source) return
      if (result.error) { status.textContent = result.error; return }
      const field = document.getElementById('flow-task')
      const draft = [field.value.trim(), result.text.trim()].filter(Boolean).join(' ')
      if (draft.length > field.maxLength) {
        status.textContent = 'Request too long. Shorten it and retry.'
        return
      }
      field.value = draft
      field.dispatchEvent(new Event('input'))
      field.focus()
      status.textContent = 'Review the transcript above. Nothing has been submitted.'
    } catch {
      if (url === source) status.textContent = 'Could not transcribe. Try a new recording.'
    } finally {
      if (decoding === source) {
        decoding = null
        transcribe.disabled = start.disabled = false
      }
    }
  }
  panel.hidden = false

  function forgetAudio() {
    if (decoding) {host.stopLocal();start.disabled=false}
    decoding = null
    transcribe.hidden = true
    transcribe.disabled = false
    if (!url) return
    playback.pause()
    playback.removeAttribute('src')
    playback.load()
    URL.revokeObjectURL(url)
    recording = url = null
    playback.hidden = save.hidden = true
    save.removeAttribute('href')
  }
  // OpenSkydive VoiceMeter. Display only, never used as an automatic start trigger.
  const level=document.getElementById('voice-level')
  function monitor(job){
    if(!window.AudioContext)return
    const ctx=job.context=new AudioContext()
    const analyser=ctx.createAnalyser()
    analyser.fftSize=1024
    ctx.createMediaStreamSource(job.stream).connect(analyser)
    const buffer=new Float32Array(analyser.fftSize)
    level.hidden=false
    job.meter=setInterval(()=>{
      analyser.getFloatTimeDomainData(buffer)
      const rms=Math.sqrt(buffer.reduce((sum,v)=>sum+v*v,0)/buffer.length)
      level.value=Math.max(0,Math.min(1,(20*Math.log10(Math.max(rms,.0001))+56)/46))
    },50)
  }
  function release(job) {
    clearInterval(job.meter)
    if(job.context){
      job.context.close().catch(()=>{})
      job.context=null
      level.hidden=true
      level.value=0
    }
    clearTimeout(job.timer)
    job.stream?.getTracks().forEach(track => track.stop())
    if (job.recorder?.state === 'recording') job.recorder.stop()
  }
  function clearCapture(message = 'Ready.') {
    deviceScan++;deviceStatus.textContent=''
    const job = active
    active = null
    if (job) release(job)
    forgetAudio()
    device.disabled = start.disabled = false
    stop.disabled = true
    status.textContent = message
  }
  function finish() {
    if (!active?.recorder) {
      clearCapture('Microphone request canceled.')
      return
    }
    status.textContent = 'Finishing the local recording…'
    stop.disabled = true
    release(active)
  }
  start.onclick = async () => {
    if(device.value&&device.value===unavailable){
      status.textContent='Choose an available input before recording.'
      return
    }
    forgetAudio()
    const job = { chunks: [] }
    active = job
    device.disabled = start.disabled = true
    stop.disabled = false
    status.textContent = 'Requesting microphone access…'
    job.timer = setTimeout(() => clearCapture('Microphone request expired.'), 15000)
    try {
      if (!await host.requestMicrophone()) throw new DOMException('Permission denied', 'NotAllowedError')
      if (active !== job) return
      job.stream = await navigator.mediaDevices.getUserMedia({ audio: device.value ? {deviceId:{exact:device.value}} : true, video: false })
      if (active !== job) { release(job); return }
      if(!document.hasFocus()){clearCapture('Return to Workspace before recording.');return}
      refreshInputs()
      const recorder = new MediaRecorder(job.stream, { mimeType: 'audio/webm;codecs=opus' })
      job.recorder = recorder
      recorder.ondataavailable = ({ data }) => { if (active === job && data.size) job.chunks.push(data) }
      recorder.onstop = () => {
        if (active !== job) return
        active = null
        release(job)
        device.disabled = start.disabled = false
        if (!job.chunks.length) { status.textContent = 'Nothing was recorded.'; return }
        recording = new Blob(job.chunks, { type: 'audio/webm' })
        url = URL.createObjectURL(recording)
        playback.src = save.href = url
        playback.hidden = save.hidden = false
        transcribe.hidden = !host.transcribe
        status.textContent = 'Recording stopped. Listen, save, or discard.'
      }
      recorder.onerror = () => { if (active === job) clearCapture('Recording was interrupted.') }
      for (const track of job.stream.getTracks()) track.onended = () => {
        if (active === job) clearCapture('The microphone disconnected. Start a new recording.')
      }
      clearTimeout(job.timer)
      recorder.start()
      try{monitor(job)}catch{}
      job.timer = setTimeout(finish, 20000)
      status.textContent = 'Recording locally. Stops automatically after 20 seconds.'
      stop.focus()
    } catch (error) {
      if (active !== job) return
      clearCapture(error.name === 'NotAllowedError' ? 'Microphone access denied. Check Windows microphone privacy settings.' :
        error.name === 'NotFoundError' ? 'No microphone found. Connect an input device and try again.' :
        'The microphone could not open. Check the device and try again.')
    }
  }
  stop.onclick = finish
  clear.onclick = () => { clearCapture('Recording discarded.'); start.focus() }
  panel.addEventListener('toggle', () => { if (!panel.open) clearCapture() })
  window.addEventListener('blur', () => { if (active?.recorder) clearCapture('Recording stopped when Workspace lost focus.') })
  window.addEventListener('pagehide', () => clearCapture())
  return clearCapture
}
