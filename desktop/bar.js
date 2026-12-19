const $=id=>document.getElementById(id)
const bar=$('bar'), input=$('prompt'), sheet=$('sheet'), reply=$('reply'), api=window.skellBar
let chatting=false,chatOnly=false
function setChatMode(enabled){
  chatOnly=Boolean(enabled&&api?.chat)
  $('chat-mode').setAttribute('aria-pressed',String(chatOnly))
  $('chat-mode').textContent=chatOnly?'Leave chat':'Chat only'
  input.placeholder=chatOnly?'Chat locally…':'Ask SkellDive…'
  $('go').textContent=chatOnly?'Chat':'Ask'
}
$('chat-mode').hidden=!api?.chat
$('chat-mode').onclick=()=>{
  if(busy)return
  setChatMode(!chatOnly)
  clearReview(chatOnly?'Chat only. Desktop commands stay text.':'Guides and reviewed commands enabled.')
  input.select()
}
input.addEventListener('keydown',e=>{
  if(e.ctrlKey&&e.key==='Enter'&&api?.chat&&!busy){
    e.preventDefault()
    setChatMode(true)
    $('command').requestSubmit()
  }
})
api?.onReply?.(text=>{if(chatting)announce(text)})
let review=null, busy=false, serial=0, reviewTimer=null
const fit=()=>{
  const view=bar.dataset.view
  api?.fit(view==='icon'?48:view==='voice'?332:464,view==='icon'?48:Math.ceil(bar.getBoundingClientRect().height)+1)
}
function expand(){
  if(bar.dataset.view==='voice')return
  bar.dataset.view='open'
  api?.prepare?.()
  fit()
  input.focus()
}
$('launcher').onclick=expand
api?.onOpen?.(expand)
function fold(){
  voice.abort()
  closeResult()
  setChatMode(false)
  bar.dataset.view='icon'
  fit()
  $('launcher').focus()
}
$('fold').onclick=fold
const voice=barVoice({api,bar,input,fit,announce,closeResult,blocked:()=>busy||Boolean(review)})
$('mic').hidden=!api?.requestMicrophone
$('mic').onclick=()=>voice.start()
let escapeTime=-Infinity
new ResizeObserver(fit).observe(bar)
function announce(message){
  reply.textContent=message;sheet.hidden=false;requestAnimationFrame(fit)
}
function setReview(token){
  clearTimeout(reviewTimer)
  review=typeof token==='string'?token:null
  $('review').hidden=!review
  if(review)reviewTimer=setTimeout(()=>clearReview('Review expired. Ask again.'),20000)
}
async function clearReview(message=''){
  const token=review;setReview(null)
  if(message)announce(message)
  if(token)await api.cancel(token).catch(()=>{})
}
function display(result){
  if(!result){announce('No result. Try again.');return}
  announce(typeof result.text==='string'?result.text:'SkellDive')
  if(Array.isArray(result.hits)){
    reply.replaceChildren()
    if(!result.hits.length)reply.textContent='No matching guide.'
    for(const hit of result.hits.slice(0,3)){
      if(!Array.isArray(hit))continue
      const h=document.createElement('strong'),p=document.createElement('p')
      h.textContent=String(hit[0]);p.textContent=String(hit[1]);reply.append(h,p)
    }
  }
  if(Array.isArray(result.controls)){
    reply.textContent='Open Workspace for the reviewed list of visible controls.'
  }
  setReview(result.review)
  if(review)requestAnimationFrame(()=>$('approve').focus())
}
async function send(work){
  if(busy)return
  const id=++serial
  busy=true;$('go').disabled=true;$('approve').disabled=true
  announce('Working…')
  try{const result=await work();if(id===serial)display(result);else if(result?.review)await api.cancel(result.review)}
  catch{if(id===serial)announce('The local service did not respond. Reopen SkellDive if it stopped.')}
  finally{busy=false;$('go').disabled=false;$('approve').disabled=false;fit()}
}
$('command').onsubmit=e=>{e.preventDefault();const q=input.value.trim();if(q)send(async()=>{await clearReview();const current=serial
  const result=chatOnly?{hits:[]}:await api.ask(q)
  if(current!==serial)return result
  if(!api.chat||result?.hits?.length!==0||sheet.hidden)return result
  chatting=true
  setChatMode(true)
  announce('Thinking…')
  try{
    const answer=await api.chat(q)
    return {text:answer.text||answer.error}
  }finally{chatting=false}})}
$('approve').onclick=()=>{if(review&&!busy){const token=review;setReview(null);send(()=>api.confirm(token))}}
$('cancel').onclick=()=>{clearReview('No action taken.');input.focus()}
function closeResult(){++serial;chatting=false;api?.stopLocal?.();reply.replaceChildren();clearReview();sheet.hidden=true;input.focus();requestAnimationFrame(fit)}
$('close').onclick=closeResult
$('workspace').onclick=async()=>{
  closeResult()
  const button=$('workspace')
  button.disabled=true
  announce('Opening Workspace…')
  try{await api.workspace(input.value.trim());sheet.hidden=true}
  catch{announce('Workspace could not open. Try again or check the portable package.')}
  finally{button.disabled=false;fit()}
}
$('hide').onclick=()=>{closeResult();api.hide()}
$('quit').onclick=()=>api.quit()
document.addEventListener('keydown',e=>{
  if(e.isComposing||e.repeat)return
  if(e.key==='Escape'){
    e.preventDefault()
    const now=performance.now()
    if(now-escapeTime<1000){
      escapeTime=-Infinity
      api?.stopAll?.()
      fold()
      if(!$('hide').hidden)api.hide()
    }else{
      escapeTime=now
      if(voice.active)voice.abort()
      else if(!sheet.hidden){closeResult();setChatMode(false)}
      else fold()
    }
  }else if(e.ctrlKey&&e.code==='Comma'){
    e.preventDefault();voice.abort()
    api?.settings?.().catch(()=>{expand();announce('Workspace settings unavailable.')})
  }else if(e.ctrlKey&&e.code==='KeyW'){
    e.preventDefault();fold();if(!$('hide').hidden)api.hide()
  }else if(e.ctrlKey&&e.shiftKey&&e.code==='KeyM'){
    e.preventDefault();bar.dataset.view==='icon'?expand():fold()
  }else if(e.ctrlKey&&e.altKey&&e.code==='KeyV'){
    e.preventDefault();voice.start(true)
  }else if(e.ctrlKey&&!e.altKey&&e.code==='KeyD'){
    e.preventDefault();voice.active?voice.finish():voice.start()
  }
})
document.addEventListener('keyup',e=>{if(e.code==='KeyV'&&voice.held)voice.finish()})
if(api){
  api.onStop?.(()=>{voice.abort();closeResult();setChatMode(false)})
  api.onHide?.(()=>{fold();input.value=''})
  function showKey(key){
    $('mode').textContent=key?'LOCAL · '+key.replace('Control','Ctrl').toUpperCase():'LOCAL · SKELLDIVE'
    if(key)$('hide').hidden=false
  }
  api.onKey?.(showKey)
  api.options().then(opts=>{
    if(!opts)return
    $('launcher-mark').src=$('listening-mark').src=$('emblem').src=opts.emblem;$('hide').hidden=!opts.canHide
    showKey(opts.keyReady?(opts.key||'Control+Shift+Space'):null)
    fit()
  }).catch(()=>{})
}
