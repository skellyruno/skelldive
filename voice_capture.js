/* The desktop host grants a short, audio-only permission after Record. */
function voiceCapture() {
  const panel = document.getElementById('voice-note')
  const host = window.skellWorkspace
  if (!host || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return () => {}
  const start = document.getElementById('voice-start')
  const stop = document.getElementById('voice-stop')
  const clear = document.getElementById('voice-clear')
  const status = document.getElementById('voice-status')
  const playback = document.getElementById('voice-playback')
  const save = document.getElementById('voice-save')
  let active, url
  panel.hidden = false

  function forgetAudio() {
    if (!url) return
    playback.pause()
    playback.removeAttribute('src')
    playback.load()
    URL.revokeObjectURL(url)
    url = null
    playback.hidden = save.hidden = true
    save.removeAttribute('href')
  }
  function release(job) {
    clearTimeout(job.timer)
    job.stream?.getTracks().forEach(track => track.stop())
    if (job.recorder?.state === 'recording') job.recorder.stop()
  }
  function clearCapture(message = 'Ready.') {
    const job = active
    active = null
    if (job) release(job)
    forgetAudio()
    start.disabled = false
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
    forgetAudio()
    const job = { chunks: [] }
    active = job
    start.disabled = true
    stop.disabled = false
    status.textContent = 'Requesting microphone access…'
    job.timer = setTimeout(() => clearCapture('Microphone request expired.'), 15000)
    try {
      if (!await host.requestMicrophone()) throw new DOMException('Permission denied', 'NotAllowedError')
      if (active !== job) return
      job.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      if (active !== job) { release(job); return }
      const recorder = new MediaRecorder(job.stream, { mimeType: 'audio/webm;codecs=opus' })
      job.recorder = recorder
      recorder.ondataavailable = ({ data }) => { if (active === job && data.size) job.chunks.push(data) }
      recorder.onstop = () => {
        if (active !== job) return
        active = null
        release(job)
        start.disabled = false
        if (!job.chunks.length) { status.textContent = 'Nothing was recorded.'; return }
        url = URL.createObjectURL(new Blob(job.chunks, { type: 'audio/webm' }))
        playback.src = save.href = url
        playback.hidden = save.hidden = false
        status.textContent = 'Recording stopped. Listen, save, or discard.'
      }
      recorder.onerror = () => { if (active === job) clearCapture('Recording was interrupted.') }
      for (const track of job.stream.getTracks()) track.onended = () => {
        if (active === job) clearCapture('The microphone disconnected. Start a new recording.')
      }
      clearTimeout(job.timer)
      recorder.start()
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
  window.addEventListener('blur', () => { if (active?.recorder?.state === 'recording') clearCapture('Recording stopped when Workspace lost focus.') })
  window.addEventListener('pagehide', () => clearCapture())
  return clearCapture
}
