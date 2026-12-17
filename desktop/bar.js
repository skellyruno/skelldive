const $=id=>document.getElementById(id)
const bar=$('bar'), input=$('prompt'), sheet=$('sheet'), reply=$('reply'), api=window.skellBar
let chatting=false
api?.onReply?.(text=>{if(chatting)announce(text)})
let review=null, busy=false, serial=0, reviewTimer=null
const fit=()=>{if(api)api.fit(432,Math.ceil(bar.getBoundingClientRect().height)+1)}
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
  announce('Working locally…')
  try{const result=await work();if(id===serial)display(result);else if(result?.review)await api.cancel(result.review)}
  catch{if(id===serial)announce('The local service did not respond. Reopen SkellDive if it stopped.')}
  finally{busy=false;$('go').disabled=false;$('approve').disabled=false;fit()}
}
$('command').onsubmit=e=>{e.preventDefault();const q=input.value.trim();if(q)send(async()=>{await clearReview();const current=serial
  const result=await api.ask(q)
  if(current!==serial)return result
  if(!api.chat||result?.hits?.length!==0||sheet.hidden)return result
  chatting=true
  announce('Thinking locally…')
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
document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeResult()}})
if(api){
  api.onHide?.(()=>{closeResult();input.value=''})
  api.options().then(opts=>{
    if(!opts)return
    $('emblem').src=opts.emblem;$('hide').hidden=!opts.canHide
    $('mode').textContent=opts.keyReady?'LOCAL · CTRL+SHIFT+SPACE':'LOCAL · SKELLDIVE'
    fit()
  }).catch(()=>{})
}
