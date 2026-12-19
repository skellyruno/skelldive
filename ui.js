const $=id=>document.getElementById(id), token=location.hash.slice(1)||sessionStorage.getItem('dive'), output=$('result'), field=$('q')
if(token)sessionStorage.setItem('dive',token)
history.replaceState(null,'','/')
const contextWindow=new ContextWindow()
const clearVoice=voiceCapture()
let tab=5, generation=0, request, currentReview, reviewTimer, studioJob, studioTimer, studioResultKind, generationJob
const tabs=[
 ['SKELL KNOWLEDGE','What are you working on?','Search the bundled Skelly guides and your local notes. Choose Local AI for a generated answer.','Search','Try “Skell Master crackling”',['Skell Master crackling','Skell Preset','SkellForge','Windows VST3 release','reload']],
 ['DESKTOP AGENT','Inspect your workspace','List windows, then choose Inspect or Review focus. Typed commands still work. Screen modes send frames to your local Ollama vision model. Voice also needs local Whisper. Live runs require console approval.','Review','Enter a command or screen task',['windows','apps','open VST3','open notepad','open calculator','shortcuts','support report']],
 ['SIMULATOR','Rehearse a workflow','Separate steps with semicolons. Practice shows planned commands on a simulated display. No input is sent.','Simulate','scroll down; click; type hello',['scroll down; click; type hello','press control+s','open notepad; type Skelly','zoom in']],
 ['STUDIO TOOLS','Check a file locally','Measure WAV peak, RMS, DC offset, crest factor and stereo balance or inspect a Windows VST3 binary and calculate its SHA-256. Inside a bundle, select the binary in Contents / x86_64-win. Files stay in this tab.','','',[]],
 ['LOCAL INFERENCE','Ask SkellDive','Use a locally installed Ollama model. Relevant notes and recent turns go to the local server. Choose an offline model. Generated text cannot operate your PC.','Ask','Ask about a Skelly project…',['How do I test Skellay tails?','Plan a SkellNative CPU benchmark']],
 ['ONE SKELLDIVE WORKFLOW','Start here','One place to move from your request to a checked result. Use only the tools your task needs.','','',[]]
]
function btn(text,fn,parent=output){let b=document.createElement('button');b.textContent=text;b.onclick=fn;parent.append(b);return b}
function card(title,text=''){let a=document.createElement('article'),h=document.createElement('h3'),p=document.createElement('div');h.textContent=title;p.textContent=text;a.append(h,p);output.append(a);return p}
function post(body,signal,keepalive=false){return fetch('/api',{method:'POST',headers:{'X-Dive':token,'Content-Type':'application/json'},body:JSON.stringify(body),signal,keepalive}).then(r=>{if(!r.ok)throw Error();return r})}
let localChat = false, reading
function stopReading(){
 if(!reading)return
 reading=null
 $('flow-read').textContent='Read aloud'
 window.speechSynthesis.cancel()
}
function stopRequest(){
 if(localChat){
   localChat=false
   window.skellWorkspace.stopLocal()
   $('flow-stop').hidden=true
   $('flow-chat').disabled=false
   $('flow-answer').textContent='Reply stopped.'
 }
 stopReading()
 request?.abort()
 if(generationJob)post({kind:'cancel-generation',job:generationJob},undefined,true).catch(()=>{})
 generationJob=null
 $('request-cancel').hidden=true
}
function clearReview(){
 clearTimeout(reviewTimer)
 if(currentReview)post({kind:'cancel',confirm:currentReview},undefined,true).catch(()=>{})
 currentReview=null
}
function reset(){window.skellWorkspace?.dismissMark?.();generation++;stopRequest();stopStudio();studioResultKind=null;output.replaceChildren();field.value='';$('go').disabled=false;$('status').textContent='● LOCAL';clearReview()}
function dismiss(){
 const draft=field.value
 const active=Boolean(currentReview || generationJob || studioJob || !$('request-cancel').hidden)
 reset();field.value=draft
 if(active)card('Canceled')
}
window.addEventListener('pagehide',()=>{clearReview();stopRequest()})
function choose(i){
 if(tab===5&&i!==5){clearVoice();closeNotes()}
 if(tab===3&&i!==3)clearStudioInputs()
 if(tab===2&&i!==2){discardSteps();clearBoardPlan();clearLegacyReview();clearSpeechReview();closeCoach();clearBoardArrow();$('board-template-filter').value=''}reset();tab=i;const [t,h,d,g,p,cs]=tabs[i]
 for(let [id,v] of Object.entries({tag:t,heading:h,desc:d,go:g}))$(id).textContent=v
 document.querySelectorAll('nav button').forEach((b,j)=>{const active=(j===0?5:j-1)===i;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})
 $('unified-workflow').hidden=i!==5;$('flow-return').hidden=i===5
 $('flow-step').textContent=i===5?'':'Review and finish: '+WORKFLOW_TOOLS.find(t=>t.tab===i).title
 $('board').hidden=i!==2;if(i===2){renderBoardTemplates();loadBoardTemplates()};$('work').hidden=i!==2;$('setup').hidden=i!==1&&i!==4;$('mode').hidden=i!==1;$('studio').hidden=i!==3;document.querySelector('form').hidden=i===3||i===5;field.placeholder=p;$('chips').replaceChildren()
 for(const c of cs)btn(c,()=>{field.value=c;if(i===1)$('mode').value='ask';if(i===4)field.focus();else send()},$('chips'))
}
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>choose(i===0?5:i-1))
async function send(confirm,snapshot){
 const input=field.value.trim(), kind=tab===4?'chat':tab===1?$('mode').value:tab===0?'guides':'ask'
 if(!input&&!kind.includes('voice')&&!confirm)return
 if(!['ask','chat','guides'].includes(kind)&&!window.confirm('Start '+kind+' in a separate console? Screen frames go to Ollama, voice to local Whisper. Close sensitive windows first. Esc twice stops live input.'))return
 if(confirm)currentReview=null
 const started=performance.now()
 reset();field.value=input;const id=generation;request=new AbortController();$('go').disabled=true;$('status').textContent='WORKING'
 $('request-cancel').hidden=Boolean(confirm)
 if(kind==='chat')generationJob=crypto.randomUUID()
 try{
 let q=tab===2?'practice '+input:input
 let r=await post({q,kind,confirm,snapshot,job:generationJob||undefined,history:tab===4?contextWindow.messages():[],model:$('model').value.trim()},request.signal)
 if(id!==generation)return
 if(r.headers.get('Content-Type').startsWith('text/plain')){
 let p=card('SkellDive'),reader=r.body.pipeThrough(new TextDecoderStream()).getReader()
 while(true){let {done,value}=await reader.read();if(done)break;p.append(value)}
 if(generation===id)contextWindow.append(input,p.textContent);return
 }
 let a=await r.json();if(id!==generation)return
 if(Array.isArray(a.windows)&&tab===1){
 const list=card('Visible windows',a.windows.length?'Choose a window. Focus always opens a second confirmation.':a.text)
 for(const [i,label] of a.windows.entries()){
   const row=document.createElement('div'),name=document.createElement('span');row.className='row window-row';name.textContent=(i+1)+'. '+label;row.append(name);list.append(row)
   for(const [verb,caption] of [['inspect','Inspect'],['focus','Review focus']]){
     const b=btn(caption,()=>{if(id!==generation)return;$('mode').value='ask';field.value=verb+' '+(i+1);send(undefined,a.snapshot)},row)
     b.setAttribute('aria-label',caption+' window '+(i+1))
   }
 }
 }
 else if(a.hits){if(kind==='guides')rememberRequest('Guides',input,started,a.hits.length?'References found':'No reference found');if(!a.hits.length)card('No matching guide','Try another keyword or add a section to personal.md.');for(const [title,text] of a.hits)card(title,text)}
 else if(a.controls)showLabels(a,q,id)
 else if(a.local_report==='support-metadata'&&tab===1&&kind==='ask'&&typeof a.text==='string'){
   const preview=card('Local support report',a.text)
   const parent=preview.parentElement
   const note=document.createElement('p')
   note.textContent='Runtime facts only. Review before sharing. Nothing has been sent.'
   parent.append(note)
   btn('Save support report',()=>{
     if(id!==generation||!parent.isConnected)return
     const url=URL.createObjectURL(new Blob([a.text+'\n'],{type:'application/json'}))
     const link=document.createElement('a')
     link.href=url;link.download='SkellDive-support-report.json';link.click()
     setTimeout(()=>URL.revokeObjectURL(url),3000)
   },parent)
 }
 else card(a.review?'Confirm within 20 seconds':tab===2?'Practice':'SkellDive',a.text)
 if(a.review){
   currentReview=a.review
   const approval=btn('Confirm',()=>{if(currentReview===a.review)send(a.review)})
   const cancel=btn('Cancel',dismiss)
   reviewTimer=setTimeout(()=>{
     clearReview();approval.disabled=cancel.disabled=true
     $('status').textContent='REVIEW EXPIRED'
   },20000)
   $('status').textContent='AWAITING CONFIRMATION'
 }
 if(tab===2){field.value=input;let k=shortcut(input.toLowerCase(),'win32');if(k)card('Shortcut reference',JSON.stringify(k))}
 }catch(e){if(id===generation)card('Disconnected','Reopen SkellDive.exe to start a fresh session.')}
 finally{if(id===generation){$('go').disabled=false;$('request-cancel').hidden=true;generationJob=null;if(!currentReview)$('status').textContent='● LOCAL'}}
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();send()}
$('clear').onclick=()=>{closeNotes();discardSteps();forgetChat();$('flow-task').value='';clearFlowSuggestion();clearStudioInputs();clearVoice();contextWindow.clear();reset();boardState=freshBoard();closeCoach();clearBoardArrow();clearBoardPlan();clearLegacyReview();clearSpeechReview();$('board-template-filter').value='';displayBoard()}
$('quit').onclick=async()=>{reset();clearInterval(heartbeat);await post({kind:'quit'});document.querySelector('main').textContent='SkellDive closed. Separate agent consoles remain independent.'}
$('request-cancel').onclick=dismiss
let lastEscape=-Infinity
function stopPanelWork(){
 discardSteps()
 clearVoice()
 dismiss()
 window.skellWorkspace?.dismissMark?.()
}
function showSettings(){
 if($('quick-settings').hidden)return
 if(tab!==5)choose(5)
 $('quick-settings').open=true
 $('key-record').focus()
}
window.skellWorkspace?.onStop?.(stopPanelWork)
window.skellWorkspace?.onSettings?.(showSettings)
document.onkeydown=e=>{
 if(e.repeat||e.isComposing)return
 if(e.key==='Escape'){
   stopPanelWork()
   const now=performance.now()
   if(now-lastEscape<1000){lastEscape=-Infinity;window.skellWorkspace?.stopAll?.()}
   else lastEscape=now
 }
 if(e.ctrlKey&&e.code==='Comma'){e.preventDefault();showSettings()}
}
const heartbeat=window.skellWorkspace?null:setInterval(()=>post({kind:'ping'}).catch(()=>$('status').textContent='OFFLINE'),30000)
choose(5)
let boardState=freshBoard(), preparedBoard=null, showHint=false, coachStep=0, boardArrow=null
function drawBoardArrow(){
 const svg=$('boardArrow')
 let points=null,area
 if(boardArrow&&!$('board').hidden){
  const ids={title:'boardSelect',star:'boardStar',color:'boardColor'}
  area=$('boardCanvas').getBoundingClientRect()
  if(area.width&&area.height){
   const localRect=key=>{
    const r=$(ids[key]).getBoundingClientRect()
    return {x:r.left-area.left,y:r.top-area.top,width:r.width,height:r.height}
   }
   points=annotationConnector(localRect(boardArrow.from),localRect(boardArrow.to))
  }
 }
 svg.style.display=points?'':'none'
 if(!points)return
 svg.setAttribute('viewBox','0 0 '+area.width+' '+area.height)
 const line=svg.querySelector('line')
 for(const [i,key] of ['x1','y1','x2','y2'].entries())line.setAttribute(key,points[i])
}
function clearBoardArrow(){boardArrow=null;drawBoardArrow()}
function displayBoard(){
 $('boardTitle').textContent=boardState.title;$('board').classList.toggle('purple',boardState.accent)
 $('boardSelect').setAttribute('aria-pressed',String(boardState.selected));$('boardStar').setAttribute('aria-pressed',String(boardState.starred));$('boardColor').setAttribute('aria-pressed',String(boardState.accent));renderHint();drawBoardArrow()
}
function renderHint(){
 const hint=$('boardHint'),canvas=$('boardCanvas')
 hint.hidden=$('boardCoach').hidden=!showHint
 if(!showHint||$('board').hidden)return
 const cards=[
   ['boardSelect','Select the practice title',boardState.selected],
   ['boardStar','Star the practice note',boardState.starred],
   ['boardColor','Turn the board purple',boardState.accent]
 ]
 const [id,copy,done]=cards[coachStep]
 const target=$(id)
 hint.textContent=copy
 $('coachProgress').textContent='Coach step '+(coachStep+1)+' of '+cards.length+(done?' · done':'')
 $('coachBack').disabled=coachStep===0
 $('coachNext').textContent=done?(coachStep===cards.length-1?'Finish coach':'Next hint'):'Skip hint'
 hint.classList.remove('fallback')
 const rect=(e)=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}}
 const region=rect(canvas)
 const obstacles=['boardTitle','boardSelect','boardStar','boardColor','boardReset','boardShowHint'].map(id=>rect($(id)))
 const placed=annotationCallout(region,{width:hint.offsetWidth,height:hint.offsetHeight},rect(target),obstacles)
 if(placed?.clear){hint.style.left=(placed.x-region.x)+'px';hint.style.top=(placed.y-region.y)+'px'}
 else{hint.classList.add('fallback')}
}
function closeCoach(){
 showHint=false;coachStep=0
 $('boardShowHint').setAttribute('aria-pressed','false')
 $('boardShowHint').textContent='Show coach hint'
 renderHint()
}
$('boardShowHint').onclick=()=>{
 if(showHint){closeCoach();return}
 showHint=true;coachStep=0;$('boardShowHint').setAttribute('aria-pressed','true')
 $('boardShowHint').textContent='Hide coach hint';renderHint()
}
$('coachBack').onclick=()=>{if(showHint&&coachStep>0){coachStep--;renderHint();if(coachStep===0)$('coachNext').focus()}}
$('coachNext').onclick=()=>{
 if(!showHint)return
 if(coachStep===2){closeCoach();$('boardShowHint').focus();return}
 coachStep++;renderHint()
}
new ResizeObserver(()=>{renderHint();drawBoardArrow()}).observe($('boardCanvas'))
// A recorder confined to Practice. Never hooks system input or stores values.
let recordingSteps=null
function updateRecording(){
 const active=recordingSteps!==null
 $('boardRecord').textContent=active?'Finish recording':'Record board clicks'
 $('boardRecord').setAttribute('aria-pressed',String(active))
 $('boardCheck').hidden=$('boardUndo').hidden=!active
 $('boardRecording').textContent=active?'Recording board only · '+recordingSteps.length+'/40 · '+recordingSteps.join('; '):''
}
function discardSteps(){recordingSteps=null;updateRecording()}
$('boardRecord').onclick=()=>{
 if(!recordingSteps){
   recordingSteps=[]
   boardState=freshBoard()
   clearBoardArrow()
   clearBoardPlan()
   displayBoard()
 }else{
   if(recordingSteps.length){
     if(field.value.trim()&&!window.confirm('Replace the current Practice draft with these steps?'))return
     field.value=recordingSteps.join('; ')
     clearBoardPlan()
     field.focus()
   }
   recordingSteps=null
 }
 updateRecording()
}
$('boardCheck').onclick=()=>{
 if(recordingSteps.length>38){$('boardStatus').textContent='Two free steps needed.';return}
 recordingSteps.push(boardState.starred?'expect starred':'expect unstarred',boardState.accent?'expect purple':'expect green')
 updateRecording()
}
$('boardUndo').onclick=()=>{
 recordingSteps.pop()
 boardState=recordingSteps.length?runBoard(compileBoard(recordingSteps.join('; ')),{}):freshBoard()
 displayBoard()
 updateRecording()
}
for(const k of ['Title','Star','Color'])$('board'+(k==='Title'?'Select':k)).onclick=()=>{
 if(recordingSteps){
   if(recordingSteps.length>=40){$('boardStatus').textContent='Finish or undo a step first.';return}
   recordingSteps.push('click '+k)
   updateRecording()
 }
 clearBoardEvidence();boardState=applyBoard(boardState,{kind:'click',key:k.toLowerCase()});displayBoard()}
function clearBoardEvidence(){const note=$('boardEvidence');note.textContent='';note.hidden=true}
function clearBoardPlan(){clearBoardEvidence();preparedBoard=null;$('boardRun').hidden=true;$('boardFields').replaceChildren();$('boardStatus').textContent=''}
$('boardReset').onclick=()=>{discardSteps();boardState=freshBoard();closeCoach();clearBoardArrow();clearBoardPlan();clearLegacyReview();clearSpeechReview();$('board-template-filter').value='';displayBoard()}
$('boardDemo').onclick=()=>{field.value=demoWorkflow;clearBoardPlan();field.focus()}
field.addEventListener('input',clearBoardPlan)
$('boardFields').addEventListener('input',clearBoardEvidence)
$('boardPrepare').onclick=()=>{
 clearBoardPlan()
 try{
  const plan=compileBoard(field.value,{rehearsal:true});preparedBoard={plan,source:field.value}
  for(const k of new Set(plan.map(s=>s.field).filter(Boolean))){
    const label=document.createElement('label'),input=document.createElement('input');label.textContent=k+' ';input.maxLength=60
    if(plan.some(step=>step.kind==='target'&&step.field===k))input.placeholder='Board label, e.g. Star';input.dataset.field=k;label.append(input);$('boardFields').append(label)
  }
  $('boardRun').hidden=false;$('boardStatus').textContent=plan.length+' steps ready for local simulation.'
  $('boardFields').querySelector('input')?.focus()
 }catch(e){$('boardStatus').textContent=e.message}
}
$('boardRun').onclick=()=>{
 clearBoardEvidence()
 if(!preparedBoard||field.value!==preparedBoard.source){clearBoardPlan();$('boardStatus').textContent='Prepare again after editing the steps.';return}
 const inputs=Object.fromEntries([...$('boardFields').querySelectorAll('input')].map(i=>[i.dataset.field,i.value]))
 try{
  if(recordingSteps)throw Error('Finish recording first.')
  const plan=preparedBoard.plan
  let elapsed=0
  let pendingArrow=null,marksEdited=false
  boardState=runBoard(plan,inputs,step=>{
    if(step.kind==='wait')elapsed+=400
    if(step.kind==='arrow'){pendingArrow=step;marksEdited=true}
    if(step.kind==='clearMarks'){pendingArrow=null;marksEdited=true}
  })
  boardArrow=pendingArrow
  displayBoard()
  const checks=practiceCheckOrder(plan)
  const result=verifyPractice(freshBoard(),boardState,checks)
  const note=$('boardEvidence');note.textContent=practiceEvidence(plan,result);note.hidden=false
  const message=result.status==='assertions-passed'
    ? result.assertions+' board check(s) passed.'
    : result.status==='changed'?'Verified board changes: '+result.changed.join(', ')+'.':marksEdited?(boardArrow?'Practice arrow shown.':'Practice marks cleared.'):'No board change verified.'
  $('boardStatus').textContent=message+(checks.changedAfterCheck?' No check ran after the final board action.':'')+(elapsed?' Simulated wait '+elapsed+' ms.':'')+' No desktop action taken.'
 }
 catch(e){$('boardStatus').textContent=e.message+' No desktop action taken.'}
}
let legacyReview=[],legacyGeneration=0
function clearLegacyReview(){
 legacyGeneration++;legacyReview=[]
 $('legacy-pick').replaceChildren(new Option('None selected',''))
 $('legacy-pick-label').hidden=true;$('legacy-load').hidden=true;$('legacy-load').disabled=true
 $('legacy-save-ready').hidden=true;$('legacy-save-ready').disabled=true
 $('legacy-export-combined').hidden=true;$('legacy-export-combined').disabled=true
 $('legacy-status').textContent=''
 $('legacy-issues').hidden=true;$('legacy-issues').open=false
 $('legacy-issue-list').replaceChildren()
 $('legacy-issue-more').hidden=true;$('legacy-issue-more').textContent=''
}
$('legacy-workflows').onchange=async e=>{
 const files=[...e.target.files];e.target.value='';if(!files.length)return
 clearLegacyReview();const current=legacyGeneration
 if(files.length>16){$('legacy-status').textContent='Choose up to 16 workflow files at a time.';return}
 const reviews=[],issues=[]
 const maxIssues=20
 let invalid=0,issueCount=0
 const issue=text=>{issueCount++;if(issues.length<maxIssues)issues.push(text)}
 for(const [fileIndex,file] of files.entries()){
  try{
   if(file.size>65536){invalid++;issue('File '+(fileIndex+1)+': exceeds 64 KiB.');continue}
   const bytes=await file.arrayBuffer()
   if(current!==legacyGeneration||tab!==2)return
   let raw
   try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
   catch{invalid++;issue('File '+(fileIndex+1)+': invalid UTF-8. Re-export this draft as UTF-8 JSON.');continue}
   const review=reviewLegacyPractice(JSON.parse(raw),compileBoard,{allowDuplicateNames:true})
   reviews.push(review)
   review.entries.forEach((entry,i)=>{
    if(entry.issue)issue('File '+(fileIndex+1)+', workflow '+(i+1)+': '+entry.issue+'.')
   })
  }catch{invalid++;issue('File '+(fileIndex+1)+': unreadable or unsupported workflow format.')}
  if(current!==legacyGeneration||tab!==2)return
 }
 const merged=combinePracticeReviews(reviews)
 legacyReview=merged.entries
 $('legacy-status').textContent=files.length+' file(s): '+legacyReview.length+' ready · '+merged.duplicates+' duplicate(s) · '+merged.renamed+' renamed · '+merged.unsupported+' unsupported · '+invalid+' unreadable.'
  +(merged.overflow?' '+merged.overflow+' over the 64-template limit; those are not included.':'')
  +' Nothing saved or executed.'
 $('legacy-issues').hidden=!issueCount
 for(const description of issues){
  const row=document.createElement('li');row.textContent=description;$('legacy-issue-list').append(row)
 }
 if(issueCount>maxIssues){
  $('legacy-issue-more').hidden=false
  $('legacy-issue-more').textContent=(issueCount-maxIssues)+' more skipped entries. Review smaller batches for details.'
 }
 for(const [i,e] of legacyReview.entries())$('legacy-pick').append(new Option(e.name,String(i)))
 $('legacy-pick-label').hidden=!legacyReview.length;$('legacy-load').hidden=!legacyReview.length
 $('legacy-save-ready').hidden=!legacyReview.length;$('legacy-export-combined').hidden=!legacyReview.length;templateButtons()
}
$('legacy-pick').onchange=()=>{$('legacy-load').disabled=$('legacy-pick').value===''}
$('legacy-load').onclick=()=>{
 const selected=$('legacy-pick').value
 if(selected==='')return
 const loaded=legacyReview[Number(selected)];if(!loaded)return
 clearBoardPlan();field.value=loaded.source;$('boardSaveName').value=loaded.name
 $('boardStatus').textContent='Draft steps loaded into Practice. Prepare to inspect the simulation or save a local copy.'
 field.focus()
}
let boardTemplates=[], templateBusy=false, templateGeneration=0
function templateButtons(){
 const selected=$('boardSaved').value
 $('boardSave').disabled=templateBusy
 $('boardLoad').disabled=templateBusy||!selected
 $('boardDelete').disabled=templateBusy||!selected
 $('legacy-save-ready').disabled=templateBusy||!legacyReview.length
 $('legacy-export-combined').disabled=templateBusy||!legacyReview.length
 $('board-export-templates').disabled=templateBusy||!boardTemplates.length
}
function renderBoardTemplates(){
 const saved=$('boardSaved'), chosen=saved.value
 const key=$('board-template-filter').value.trim().toLowerCase()
 const shown=boardTemplates.filter(e=>!key||e.name.toLowerCase().includes(key))
 saved.replaceChildren(new Option(shown.length===boardTemplates.length?'None selected':shown.length+' of '+boardTemplates.length+' shown',''),
  ...shown.map(e=>new Option(e.name,e.id)))
 if(shown.some(e=>e.id===chosen))saved.value=chosen
 templateButtons()
}
$('board-template-filter').oninput=renderBoardTemplates
async function loadBoardTemplates(kind='templates-list', data={}){
 if(templateBusy)return
 const mine=++templateGeneration, reviewAtRequest=legacyGeneration, viewAtRequest=generation
 if(kind!=='templates-list'){templateBusy=true;templateButtons()}
 try{
  const result=await (await post({kind,...data})).json()
  if(mine!==templateGeneration || tab!==2)return
  if(result.error||!Array.isArray(result.items))throw Error(result.error||'Local templates unavailable.')
  boardTemplates=result.items
  renderBoardTemplates()
  if(kind==='templates-save'){
   if(viewAtRequest!==generation||$('boardSaveName').value!==data.name||field.value!==data.source)return
   $('boardSaveName').value=''
   $('boardStatus').textContent='Template saved locally. No entered values were saved.'
  }
  if(kind==='templates-delete')$('boardStatus').textContent='Template deleted.'
  if(kind==='templates-import'){
   const {added,duplicates,conflicts}=result.batch
   if(reviewAtRequest===legacyGeneration)$('legacy-status').textContent='Reviewed the compatible batch. Unsupported entries stay in the original file.'
   $('boardStatus').textContent=added+' saved · '+duplicates+' already present · '+conflicts+' name conflict(s). Nothing was run or overwritten.'
  }
 }catch(e){if(mine===templateGeneration&&tab===2&&viewAtRequest===generation&&(kind!=='templates-save'||($('boardSaveName').value===data.name&&field.value===data.source)))$('boardStatus').textContent=e.message||'Local templates unavailable.'}
 finally{if(kind!=='templates-list')templateBusy=false;templateButtons()}
}
$('legacy-save-ready').onclick=()=>{
 if(!legacyReview.length||templateBusy)return
 const entries=legacyReview.map(({name,source})=>({name,source}))
 if(window.confirm('Save '+entries.length+' compatible template(s) locally? Existing names won’t be overwritten.'))
  loadBoardTemplates('templates-import',{entries})
}
function downloadPracticeLibrary(entries){
 if(templateBusy||!entries.length)return
 if(!window.confirm('Download template names and steps as plain text JSON? Entered field values aren’t included.'))return
 const url=URL.createObjectURL(new Blob([JSON.stringify(practiceExport(entries),null,2)],{type:'application/json'}))
 const link=document.createElement('a')
 link.href=url;link.download='SkellDive-practice-templates.json';link.click()
 setTimeout(()=>URL.revokeObjectURL(url),3000)
}
$('board-export-templates').onclick=()=>downloadPracticeLibrary(boardTemplates)
$('legacy-export-combined').onclick=()=>downloadPracticeLibrary(legacyReview)
$('boardSaved').onchange=templateButtons
$('boardSave').onclick=()=>{
 try{compileBoard(field.value);if(!$('boardSaveName').value.trim())throw Error('Enter a template name.');loadBoardTemplates('templates-save',{name:$('boardSaveName').value,source:field.value})}
 catch(e){$('boardStatus').textContent=e.message}
}
$('boardLoad').onclick=()=>{
 const entry=boardTemplates.find(e=>e.id===$('boardSaved').value);if(!entry)return
 clearBoardPlan();field.value=entry.source;$('boardStatus').textContent='Template loaded. Prepare to preview the steps.';field.focus()
}
$('boardDelete').onclick=()=>{
 const entry=boardTemplates.find(e=>e.id===$('boardSaved').value)
 if(entry&&window.confirm('Delete local template “'+entry.name+'”?'))loadBoardTemplates('templates-delete',{id:entry.id})
}
function clearStudioInputs(){
 for(const id of ['file','studio-a','studio-b'])$(id).value=''
 window.clearSkellImagePrivacy?.();window.clearSkellStillComparison?.();clearSupportText()
}
function stopStudio(){
 clearTimeout(studioTimer);studioTimer=null
 if(studioJob){studioJob.terminate();studioJob=null}
 $('studio-cancel').hidden=true
}
function runStudio(kind,files){
 reset()
 studioResultKind=kind
 const id=generation
 const label=kind==='pair'?'WAV comparison':kind==='speech'?'Speech regions':/\.vst3$/i.test(files[0].name)?'VST3 static inspection':'WAV analysis'
 const title=kind==='pair'?'WAV comparison: A vs B':kind==='speech'?'Speech regions in A':files[0].name
 $('studio-cancel').hidden=false
 $('status').textContent='ANALYZING'
 const current=card(title,'Analyzing locally…')
 try{
  const worker=new Worker('/studio_worker.js')
  studioJob=worker
  const done=(text,exportable=false,regionsCsv=null,capped=false)=>{
   if(id!==generation || studioJob!==worker)return
   current.textContent=text;stopStudio();$('status').textContent='● LOCAL'
   const save=(name,contents,type)=>{
    if(id!==generation||tab!==3)return
    const url=URL.createObjectURL(new Blob([contents],{type})),link=document.createElement('a')
    link.href=url;link.download=name;link.click()
    setTimeout(()=>URL.revokeObjectURL(url),3000)
   }
   if(exportable&&typeof text==='string'&&text)btn('Save analysis report',()=>{
    save('SkellDive-'+label.replaceAll(' ','-')+'.txt','SkellDive '+label+'\n\n'+text+'\n','text/plain;charset=utf-8')
   },current.parentElement)
   if(exportable&&kind==='speech'&&typeof regionsCsv==='string'&&regionsCsv)btn(capped?'Save first 200 regions as CSV':'Save regions as CSV',()=>{
    save('SkellDive-speech-regions.csv',regionsCsv,'text/csv;charset=utf-8')
   },current.parentElement)
  }
  worker.onmessage=({data})=>done(data.error||data.report,!data.error,data.regionsCsv,data.regionsCapped)
  worker.onerror=()=>done('The local analysis worker stopped unexpectedly.')
  worker.onmessageerror=()=>done('Could not read the local analysis result.')
  studioTimer=setTimeout(()=>done(kind==='pair'||kind==='speech'
    ?'Analysis took too long. Your WAV selections are still here; you can retry.'
    :'Analysis took too long. Select the file again to retry.'),30000)
  worker.postMessage({kind,files})
 }catch{current.textContent='Local analysis is unavailable in this browser.';stopStudio();$('status').textContent='● LOCAL'}
}
$('studio-cancel').onclick=()=>{reset();card('Analysis canceled','No files were uploaded.')}
$('file').onchange=e=>{
 const f=e.target.files[0];e.target.value=''
 if(f)runStudio('single',[f])
}
function studioSelectionChanged(reference){
 if(studioResultKind!=='pair'&&!(reference&&studioResultKind==='speech'))return
 reset()
 card('WAV selection changed','Run the analysis again for the current selection.')
}
$('studio-a').onchange=()=>studioSelectionChanged(true)
$('studio-b').onchange=()=>studioSelectionChanged(false)
$('studio-speech').onclick=()=>{
 const a=$('studio-a').files[0]
 if(a)runStudio('speech',[a])
 else{reset();card('Choose reference WAV A','Region timing uses the selected file only.');$('studio-a').focus()}
}
$('studio-compare').onclick=()=>{
 const a=$('studio-a').files[0],b=$('studio-b').files[0]
 if(a&&b)runStudio('pair',[a,b])
 else{reset();card(a?'Choose candidate WAV B':b?'Choose reference WAV A':'Choose both WAVs','Use matching A and B exports from the same start point.');$(a?'studio-b':'studio-a').focus()}
}
$('detect').onclick=async()=>{
 const button=$('detect'), note=$('model-check'), field=$('model')
 button.disabled=true
 note.textContent='Checking the local model list…'
 $('installed').replaceChildren()
 try{
  const {status,models}=await (await post({kind:'models'})).json()
  if(status==='listed'&&Array.isArray(models)&&models.length){
   $('installed').replaceChildren(...models.map(m=>new Option(m,m)))
   if(!field.value.trim())field.value=models[0]
   note.textContent=models.length+' local model(s) listed. Generation not checked.'
  }else if(status==='empty')note.textContent='Ollama is reachable, but no local models were listed.'
  else if(status==='unreachable')note.textContent='Could not reach Ollama on this computer. Open it and try again.'
  else note.textContent='Ollama did not return a usable model list.'
 }catch{note.textContent='Could not check models: SkellDive’s local service did not respond.'}
 finally{button.disabled=false}
}
function workflow(value=field.value){
 let steps=value.split(';').map(v=>v.trim())
 if(!steps.length||steps.length>12||steps.some(s=>!s||s.length>350)||value.length>1900)throw Error()
 return steps
}
$('save').onclick=()=>{
 try{
 let data={version:1,steps:workflow()}
 if(!window.confirm('Export the visible steps as plain text? Omit private data.'))return
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='SkellDive-steps.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }catch{card('Enter 1–12 steps','Use semicolons between steps and keep each under 350 characters.')}
}
let stepsImport=0
$('import').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return
 const id=++stepsImport, current=generation, original=field.value
 const isCurrent=()=>id===stepsImport&&current===generation&&tab===2&&field.value===original
 try{
  if(f.size>12000)throw Error()
  const data=JSON.parse(await f.text())
  if(!isCurrent())return
  if(data.version!==1||!Array.isArray(data.steps)||!data.steps.every(s=>typeof s==='string'&&!/[;\p{Cc}\p{Cf}]/u.test(s)))throw Error()
  const imported=workflow(data.steps.join('; ')).join('; ')
  reset();clearBoardPlan();field.value=imported;card('Review imported steps',imported)
 }catch{
  if(isCurrent()){
   const previous=output.querySelector('[data-steps-import-error]')
   previous?.remove()
   const message=card('Invalid steps file','The current draft was kept.')
   message.parentElement.dataset.stepsImportError=''
  }
 }
}
$('handoff').onclick=()=>{
 try{let q=workflow().join('; ');choose(1);$('mode').value='screen';field.value=q;field.focus()}
 catch{card('Enter 1–12 steps before review.')}
}

function clearSpeechReview(){
 $('speech-text').value='';$('speech-review-mode').value='address';$('speech-review-history').checked=false;$('speech-review-result').textContent=''
}
$('speech-text').oninput=$('speech-review-mode').onchange=$('speech-review-history').onchange=()=>$('speech-review-result').textContent=''
$('speech-review').onclick=()=>{
 const fixed=fixedSpeech($('speech-text').value)
 if(fixed){
   const label={stop:'Stop phrase',clear:'Clear drawings',new:'New conversation',yes:'Affirmative',no:'Negative','follow-up':'Follow-up request'}[fixed]
   $('speech-review-result').textContent=label+'. Preview only. No approval or action.'
   return
 }
 const result=reviewSpeech($('speech-text').value,{held:$('speech-review-mode').value==='held',hasHistory:$('speech-review-history').checked})
 $('speech-review-result').textContent=result.kind==='stop'?'Stop phrase. Nothing was running or stopped.':
   result.kind==='request'?'Would request review: '+result.text:'Ignored by the draft’s transcript rule.'
}

function invalidateSupportText(){
 $('privacy-text-output').value=''
 $('privacy-download-text').disabled=true
 $('privacy-text-status').textContent=''
}
function clearSupportText(){
 $('privacy-text').value='';$('privacy-exact').value='';invalidateSupportText()
}
const supportPanel=$('text-privacy-panel')
supportPanel.addEventListener('toggle',()=>{if(!supportPanel.open)clearSupportText()})
$('privacy-clear-text').onclick=clearSupportText
$('privacy-text').oninput=$('privacy-exact').oninput=invalidateSupportText
$('privacy-preview-text').onclick=()=>{
 invalidateSupportText()
 const original=$('privacy-text').value
 if(!original.trim()){$('privacy-text-status').textContent='Paste text to review first.';return}
 try{
  const result=redactSupportText(original,$('privacy-exact').value)
  $('privacy-text-output').value=result.text
  $('privacy-text-status').textContent=(result.count?result.count+' redaction match(es).':'No matching patterns found.')+' Review for anything the rules missed.'
  $('privacy-download-text').disabled=false
 }catch(err){$('privacy-text-status').textContent=err.message}
}
$('privacy-download-text').onclick=()=>{
 if(!supportPanel.open||$('privacy-download-text').disabled)return
 const url=URL.createObjectURL(new Blob([$('privacy-text-output').value],{type:'text/plain;charset=utf-8'}))
 const link=document.createElement('a')
 link.href=url;link.download='SkellDive-reviewed-support.txt';link.click()
 setTimeout(()=>URL.revokeObjectURL(url),3000)
}

function clearFlowSuggestion(){
 $('flow-route').textContent='Choose a tool below or ask for a suggestion. Nothing starts until you choose.'
 for(const b of $('flow-tools').children)b.removeAttribute('aria-current')
}
for(const tool of WORKFLOW_TOOLS){
 const b=document.createElement('button'),name=document.createElement('b'),help=document.createElement('span')
 b.type='button';b.dataset.flowTool=tool.id;name.textContent=tool.title;help.textContent=tool.help;b.append(name,help)
 b.onclick=()=>{
  const draft=$('flow-task').value.trim()
  choose(tool.tab)
  // Only open the suggested review panel after the user chooses Studio.
  if(tool.tab===3){
   const panel=recommendStudioPanel(draft)
   if(panel){
    for(const entry of STUDIO_PANELS)$(entry.id).open=entry.id===panel.id
    const target=$(panel.id)
    ;(target.querySelector('summary')||target).focus()
   }
  }
  if(tool.tab===2){
   const target=recommendPracticeDestination(draft)
   if(target){
    const element=$(target.id)
    if(element.tagName==='DETAILS'){element.open=true;element.querySelector('summary').focus()}
    else{$('speech-review-panel').open=false;element.focus()}
   }
  }
  // Do not prefill text into Studio or the Practice command simulator.
  if([0,4].includes(tool.tab)){field.value=draft;field.focus()}
  if(tool.tab===1){
   $('mode').value='ask'
   const target=recommendDesktopDestination(draft)
   if(target)field.value=target.command
   field.focus()
  }
 }
 $('flow-tools').append(b)
}
$('flow-back').onclick=()=>{choose(5);$('flow-task').focus()}
$('flow-task').oninput=clearFlowSuggestion
$('flow-suggest').onclick=()=>{
 clearFlowSuggestion()
 if(!$('flow-task').value.trim()){$('flow-route').textContent='Enter what you want to do first.';return}
 const item=recommendWorkflow($('flow-task').value)
 const panel=item.id==='studio'?recommendStudioPanel($('flow-task').value):item.id==='practice'?recommendPracticeDestination($('flow-task').value):item.id==='desktop'?recommendDesktopDestination($('flow-task').value):null
 $('flow-route').textContent='Suggested: '+item.title+'. '+(panel?panel.title+'.':item.help)+' Choose it below when you’re ready.'
 $('flow-tools').querySelector('[data-flow-tool="'+item.id+'"]').setAttribute('aria-current','true')
}
$('flow-task').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('flow-suggest').click()}}
window.skellWorkspace?.onIntake(task=>{
 if(typeof task!=='string'||task.length>2000)return
 choose(5)
 $('flow-task').value=task
 $('flow-suggest').click()
 $('flow-task').focus()
})
// Freefall notes are local user data. Reading or saving never starts a task.
let notesVersion=0
function closeNotes(){
 notesVersion++
 $('app-notes').open=false
 $('notes-list').replaceChildren()
 $('notes-name').value=$('notes-line').value=$('notes-status').textContent=''
 $('notes-add').disabled=false
}
async function updateNotes(kind,app,line,replacement){
 if($('notes-add').disabled&&kind!=='notes-list')return
 const version=++notesVersion
 const status=$('notes-status')
 $('notes-add').disabled=true
 try{
   const result=await (await post({kind,app,line,replacement})).json()
   if(version!==notesVersion)return
   if(result.error){status.textContent=result.error;return}
   const list=$('notes-list')
   list.replaceChildren()
   for(const [name,lines] of Object.entries(result.notes)){
     const title=document.createElement('h3')
     title.textContent=name
     list.append(title)
     for(const note of lines){
       const row=document.createElement('div')
       row.className='row window-row'
       row.textContent=note
       btn('Add to draft',()=>{
         const task=$('flow-task')
         const draft=[task.value.trim(),name+' — '+note].filter(Boolean).join(' ')
         if(draft.length>task.maxLength){status.textContent='Shorten the draft first.';return}
         task.value=draft
         clearFlowSuggestion()
         task.focus()
       },row)
       const edit=btn('Edit note',()=>{
         const field=document.createElement('input')
         field.maxLength=200
         field.value=note
         field.setAttribute('aria-label','Replacement note for '+name)
         const actions=[...row.children]
         for(const control of actions)control.hidden=true
         row.append(field)
         const save=btn('Save edit',()=>updateNotes('notes-edit-line',name,note,field.value),row)
         const cancel=btn('Cancel edit',()=>{
           field.remove();save.remove();cancel.remove()
           for(const control of actions)control.hidden=false
           edit.focus()
         },row)
         field.focus()
       },row)
       edit.setAttribute('aria-label','Edit note from '+name+': '+note)
       const remove=btn('Remove note',()=>{
         if(window.confirm('Remove this note from '+name+'?'))updateNotes('notes-remove-line',name,note)
       },row)
       remove.setAttribute('aria-label','Remove note from '+name+': '+note)
       list.append(row)
     }
     btn('Forget notes for '+name,()=>{
       if(window.confirm('Delete all notes for '+name+'?'))updateNotes('notes-remove',name)
     },list)
   }
   if(kind==='notes-add'&&$('notes-line').value===line)$('notes-line').value=''
   status.textContent=list.childElementCount?'Saved on this computer.':'No saved notes.'
 }catch{if(version===notesVersion)status.textContent='Local notes unavailable.'}
 finally{if(version===notesVersion)$('notes-add').disabled=false}
}
$('app-notes').ontoggle=()=>{if($('app-notes').open)updateNotes('notes-list');else closeNotes()}
$('notes-add').onclick=()=>updateNotes('notes-add',$('notes-name').value,$('notes-line').value)

const recent=[]
function renderRecent(){
 const filter=$('task-filter').value.normalize('NFKC').trim().toLowerCase()
 const list=$('task-list')
 list.replaceChildren()
 for(const {tool,text,time,outcome,elapsed} of recent){
   if(!text.normalize('NFKC').toLowerCase().includes(filter))continue
   const row=document.createElement('div')
   row.className='row window-row'
   const label=document.createElement('span')
   label.textContent=time+' · '+tool+' · '+text
   const detail=document.createElement('small')
   detail.textContent=outcome+' · '+(elapsed<1000?elapsed+' ms':(elapsed/1000).toFixed(1)+' s')
   row.append(label,detail)
   btn('Restore draft',()=>{
     const task=$('flow-task')
     if(task.value.trim()&&!window.confirm('Replace your current draft?'))return
     task.value=text
     clearFlowSuggestion()
     task.focus()
   },row)
   list.append(row)
 }
 if(!list.childElementCount)list.textContent='No matching requests.'
}
function rememberRequest(tool,text,started,outcome){
 const elapsed=Math.max(0,Math.round(performance.now()-started))
 recent.unshift({tool,text,time:new Date().toLocaleTimeString(),outcome,elapsed})
 recent.splice(20)
 renderRecent()
}
function clearRecent(){
 recent.length=0
 $('task-filter').value=''
 renderRecent()
}
$('task-forget').onclick=clearRecent
$('task-filter').oninput=renderRecent
$('recent-tasks').ontoggle=renderRecent
if(window.skellWorkspace?.offlineFiles){
 const check=$('offline-files-check'), note=$('offline-files-note')
 const describe=entry=>entry.engine&&entry.weights?'engine and model files present':
   entry.engine?'model file missing':entry.weights?'engine file missing':'engine and model files missing'
 $('offline-files-panel').hidden=false
 $('offline-files-skip').onclick=()=>{
  choose(2)
  $('boardShowHint').focus()
 }
 check.onclick=async()=>{
  check.disabled=true
  note.textContent='Checking bundled files…'
  try{
   const result=await window.skellWorkspace.offlineFiles()
   if(!result?.chat||!result?.voice)throw Error('unavailable')
   $('offline-files-chat').textContent='Chat: '+describe(result.chat)+'.'
   $('offline-files-voice').textContent='Voice: '+describe(result.voice)+'.'
   const missing=[result.chat,result.voice].some(entry=>!entry.engine||!entry.weights)
   note.textContent=missing?'Extract the full Windows portable ZIP into a folder. No model was run.':
    'File presence only. Model integrity, inference and microphone access were not tested.'
  }catch{
   $('offline-files-chat').textContent='Chat: not checked.'
   $('offline-files-voice').textContent='Voice: not checked.'
   note.textContent='Bundled file check unavailable.'
  }finally{check.disabled=false}
 }
}
if(window.skellWorkspace?.shortcut){
 const panel=$('quick-settings'),record=$('key-record')
 panel.hidden=false
 async function shortcut(value){
   try{
     const result=await window.skellWorkspace.shortcut(value)
     $('current-shortcut').textContent=result.key||'Unavailable — use tray'
     if(result.message)$('key-status').textContent=result.message
   }catch{$('key-status').textContent='Shortcut settings unavailable.'}
 }
 panel.ontoggle=()=>{if(panel.open)shortcut()}
 record.onkeydown=e=>{
   if(e.key==='Tab'||e.key==='Escape')return
   e.preventDefault()
   const modifiers=[e.ctrlKey&&'Control',e.altKey&&'Alt',e.shiftKey&&'Shift'].filter(Boolean)
   const key=e.code.replace(/^(Key|Digit)/,'')
   record.value=!e.metaKey&&modifiers.length===2&&/^(Space|[A-Z0-9]|F([1-9]|1[0-2]))$/.test(key)?[...modifiers,key].join('+'):''
 }
 $('key-apply').onclick=()=>shortcut(record.value)
 $('key-reset').onclick=()=>{record.value='';shortcut('Control+Shift+Space')}
}

function forgetChat(){
 clearRecent()
 stopRequest()
 window.skellWorkspace?.clearLocal?.()
 $('flow-conversation').hidden=true
 $('flow-answer').textContent=''
 $('flow-turns').replaceChildren()
}
if(window.skellWorkspace?.chat){
 const host=window.skellWorkspace, task=$('flow-task'), answer=$('flow-answer')
 const chat=$('flow-chat'), read=$('flow-read'), stop=$('flow-stop')
 chat.hidden=false
 host.onReply(text=>{if(localChat)answer.textContent=text})
 $('flow-forget').onclick=forgetChat
 const reuse=$('flow-reuse'),copy=$('flow-copy')
 reuse.onclick=()=>{
   if(task.value.trim()&&!window.confirm('Replace your current draft?'))return
   if(answer.textContent.length>task.maxLength){$('flow-route').textContent='Answer too long. Copy the part you need.';return}
   task.value=answer.textContent
   clearFlowSuggestion()
   task.focus()
 }
 copy.onclick=async()=>{
   try{
     await navigator.clipboard.writeText(answer.textContent)
     $('flow-route').textContent='Answer copied to the clipboard.'
   }catch{$('flow-route').textContent='Select the answer and press Ctrl+C to copy.'}
 }
 stop.onclick=stopRequest
 const voices=$('flow-voice')
 function refreshVoices(){
   const selected=voices.value
   voices.replaceChildren()
   for(const v of window.speechSynthesis?.getVoices()||[]){
     if(v.localService)voices.add(new Option(v.name+' · '+v.lang,v.voiceURI))
   }
   if([...voices.options].some(v=>v.value===selected))voices.value=selected
   voices.hidden=!voices.length
 }
 window.speechSynthesis?.addEventListener('voiceschanged',refreshVoices)
 refreshVoices()
 read.onclick=()=>{
   const synth=window.speechSynthesis
   if(reading){stopReading();return}
   const voice=synth.getVoices().find(v=>v.localService&&v.voiceURI===voices.value)
   if(!voice){$('flow-route').textContent='No local voice available.';return}
   const utterance=new SpeechSynthesisUtterance(answer.textContent)
   utterance.voice=voice
   reading=utterance
   read.textContent='Stop reading'
   const finished=()=>{
     if(reading!==utterance)return
     reading=null
     read.textContent='Read aloud'
   }
   utterance.onend=utterance.onerror=finished
   try{synth.speak(utterance)}catch{finished();$('flow-route').textContent='Local voice unavailable.'}
 }
 chat.onclick=async()=>{
   const q=task.value.trim()
   if(!q||localChat){task.focus();return}
   clearVoice()
   stopRequest()
   const id=++generation
   const turns=$('flow-turns')
   if(turns.lastElementChild)turns.lastElementChild.hidden=false
   const line=document.createElement('p')
   line.textContent='You · '+q
   turns.append(line)
   while(turns.childElementCount>7)turns.firstChild.remove()
   localChat=chat.disabled=read.hidden=copy.hidden=reuse.hidden=true
   $('flow-conversation').hidden=stop.hidden=false
   task.value=''
   clearFlowSuggestion()
   answer.textContent='Thinking locally…'
   task.focus()
   try{
     const started=performance.now()
     const result=await host.chat(q)
     if(id!==generation||!localChat)return
     answer.textContent=result.text||result.error
     if(result.text){
       rememberRequest('Chat',q,started,'Local reply ready')
       copy.hidden=reuse.hidden=false
       read.hidden=!window.speechSynthesis
       window.speechSynthesis?.getVoices()
       const reply=document.createElement('p')
       reply.textContent='SkellDive · '+result.text
       reply.hidden=true
       turns.append(reply)
     }else if(!task.value)task.value=q
   }catch{if(id===generation)answer.textContent='Local chat unavailable.'}
   finally{
     if(id===generation){localChat=chat.disabled=false;stop.hidden=true}
   }
 }
 task.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();chat.click()}}
}

// Draft 2 ExactLabel and Draft 1 pointing. Re-inspect before drawing, never dispatch input.
function showLabels(result,query,id){
 const list=card('Visible labels')
 const items=result.controls.filter(x=>cleanName(x.name)).map(x=>({...x,name:cleanName(x.name)}))
 if(!items.length){list.textContent='No eligible labels.';return}
 const search=document.createElement('input'),status=document.createElement('p'),rows=document.createElement('div')
 search.placeholder='Find a label or type “point to Save”'
 search.setAttribute('aria-label','Find an accessible label')
 status.setAttribute('role','status')
 const shape=document.createElement('select')
 shape.setAttribute('aria-label','Highlight shape')
 for(const key of ['box','circle','arrow','point'])shape.add(new Option(key,key))
 shape.hidden=!window.skellWorkspace?.highlight
 list.append(search,shape,status,rows)
 const canMark=result.snapshot&&window.skellWorkspace?.highlight
 async function point(item){
   status.textContent='Checking the current window…'
   try{
     const fresh=await (await post({kind:'ask',q:query,snapshot:result.snapshot})).json()
     if(id!==generation)return
     const matches=fresh.controls?.filter(x=>x.role===item.role&&cleanName(x.name)===item.name)
     if(matches?.length!==1||fresh.snapshot!==result.snapshot||!matches[0].enabled){
       status.textContent='Label changed or ambiguous. Inspect again.'
       return
     }
     const {x,y,width,height}=matches[0]
     status.textContent=await window.skellWorkspace.highlight({x,y,width,height,shape:shape.value})?
       'Highlighted for three seconds. No click was sent.':'Control is outside the visible display.'
   }catch{status.textContent='Could not verify the control. Inspect again.'}
 }
 function filter(){
   rows.replaceChildren()
   const value=search.value.trim(),target=pointTarget(value),label=target?.label||value
   if(target?.shape)shape.value=target.shape
   const visible=items.filter(x=>(x.name+' '+roleHint(x.role)).toLowerCase().includes(label.toLowerCase()))
   status.textContent=visible.length+' matching controls'
   for(const item of visible){
     const row=document.createElement('div')
     row.className='row window-row'
     row.textContent=item.role+' · '+item.name+(item.enabled?'':' (disabled)')
     if(canMark&&item.enabled){
       const b=btn('Highlight',()=>point(item),row)
       b.disabled=items.some(x=>x!==item&&x.name===item.name&&x.role===item.role)
     }
     rows.append(row)
   }
 }
 search.oninput=filter
 search.onkeydown=e=>{
   if(e.key!=='Enter'||!canMark)return
   e.preventDefault()
   const item=findLabel(items,pointTarget(search.value)||{label:search.value})
   if(item?.enabled)point(item)
   else status.textContent='Enter one exact, enabled label.'
 }
 filter()
}
