(()=>{
 const by=id=>document.getElementById(id)
 const panel=by('privacy-panel')
 const canvas=by('privacy-canvas'), ctx=canvas.getContext('2d')
 if(!ctx)return
 let image=null, sourceFile=null, exportJob=null, exportTimer=null, boxes=[], undoHistory=[], start=null, preview=null, candidate=null, inputVersion=0
 const file=by('privacy-file'), status=by('privacy-status'), save=by('privacy-save'), undo=by('privacy-undo')
 const cancelExport=by('privacy-cancel')
 const edit=by('privacy-edit'), coords=['x','y','width','height'].map(k=>by('privacy-'+k))
 let ocrVersion=0, suggestionVersion=0, words=[]
 const tsv=by('privacy-tsv'), query=by('privacy-query'), matches=by('privacy-matches'), find=by('privacy-find')
 const note=by('privacy-ocr-status')
 const initialNote=note.textContent
 function clearSuggestions(){
   suggestionVersion++;candidate=null;matches.replaceChildren();display()
   note.textContent=words.length?'Text search is ready. Select any matching areas you want to hide.':initialNote
 }
 function forgetOcr(){
   ocrVersion++; words=[]; tsv.value=query.value=''; find.disabled=true; clearSuggestions()
 }
 tsv.onchange=async()=>{
   const f=tsv.files[0], token=++ocrVersion
   words=[];find.disabled=true;clearSuggestions()
   if(!f||!image)return
   try{
     if(f.size>TSV_LIMIT)throw Error('Choose a TSV no larger than 1 MiB.')
     const bytes=await f.arrayBuffer()
     if(token!==ocrVersion||!image||!panel.open)return
     let contents
     try{contents=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
     catch{throw Error('Choose a valid UTF-8 Tesseract TSV.')}
     words=parseScreenshotTsv(contents,image)
     find.disabled=!words.length
     if(words.length)clearSuggestions()
     else note.textContent='No usable text boxes. You can still redact manually.'
   }catch(e){if(token===ocrVersion)note.textContent=e.message||'Could not read the TSV.'}
 }
 query.oninput=clearSuggestions
 query.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!find.disabled)find.click()}
 }
 find.onclick=()=>{
   clearSuggestions()
   const areas=findScreenshotText(words,query.value)
   if(!areas.length){note.textContent='No exact match. OCR can miss text; check the PNG manually.';return}
   const search=suggestionVersion
   const remaining=new Map(areas.map((box,i)=>[i,box]))
   function paintCandidates(){
    candidate=null;matches.replaceChildren();display()
    note.textContent=remaining.size
      ?remaining.size+' candidate region(s). Hover or focus a match to preview its outline. None of these candidates have been applied.'+(areas.length===MAX_AREAS?' Showing up to '+MAX_AREAS+' results.':'')
      :'Matches applied. Check the preview; OCR can miss sensitive text.'
    function restore(entries){
     return ()=>{
      if(search!==suggestionVersion)return
      for(const [i,box] of entries)remaining.set(i,box)
      paintCandidates()
     }
    }
    if(remaining.size>1){
     const batch=document.createElement('button')
     batch.type='button';batch.textContent='Black out all '+remaining.size+' shown matches'
     batch.onclick=()=>{if(search===suggestionVersion&&addRegions([...remaining.values()],restore([...remaining]))){remaining.clear();paintCandidates();undo.focus()}}
     matches.append(batch)
    }
    for(const [i,box] of [...remaining].sort(([a],[b])=>a-b)){
     const button=document.createElement('button')
     button.type='button';button.textContent='Black out match '+(i+1)+' at '+box.x+', '+box.y
     const show=()=>{if(search===suggestionVersion&&image){candidate=box;display()}}
     const hide=()=>{if(candidate===box){candidate=null;display()}}
     button.onpointerenter=button.onfocus=show
     button.onpointerleave=button.onblur=hide
     button.onclick=()=>{if(search===suggestionVersion&&addRegions([box],restore([[i,box]]))){remaining.delete(i);paintCandidates();(matches.firstElementChild||undo).focus()}}
     matches.append(button)
    }
   }
   paintCandidates()
 }
 function stopExport(){
   exportJob?.terminate();exportJob=null;clearTimeout(exportTimer);exportTimer=null
   cancelExport.hidden=true
 }
 function finishExport(message){
   stopExport();status.textContent=message;display()
 }
 cancelExport.onclick=()=>finishExport('Export canceled. Your blackout regions are still here.')
 function empty(){
   stopExport();forgetOcr();inputVersion++;image?.close();image=sourceFile=null;boxes=[];undoHistory=[];start=null;preview=candidate=null
   canvas.width=1;canvas.height=1;canvas.hidden=true;edit.hidden=true;file.value=''
   for(const c of coords)c.value=''
   undo.textContent='Undo region'
   save.disabled=undo.disabled=true
   status.textContent='No screenshot selected.'
 }
 function display(){
  if(!image)return
  let sx=canvas.width/image.width,sy=canvas.height/image.height
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  ctx.fillStyle='#000'
  for(const b of boxes)ctx.fillRect(Math.floor(b.x*sx),Math.floor(b.y*sy),Math.ceil((b.x+b.width)*sx)-Math.floor(b.x*sx),Math.ceil((b.y+b.height)*sy)-Math.floor(b.y*sy))
  const outline=preview||candidate
  if(outline){
   ctx.strokeStyle=preview?'#89ff74':'#ffd465';ctx.lineWidth=2
   ctx.strokeRect(outline.x*sx,outline.y*sy,outline.width*sx,outline.height*sy)
  }
  const lastSize=undoHistory.at(-1)?.size
  undo.textContent=lastSize>1?'Undo '+lastSize+' regions':'Undo region'
  save.disabled=!boxes.length||Boolean(exportJob);undo.disabled=!boxes.length||Boolean(exportJob);by('privacy-add').disabled=Boolean(exportJob)
 }
 function addRegions(areas,restore=null){
  if(!image||exportJob||!areas.length)return false
  if(boxes.length+areas.length>MAX_AREAS){status.textContent='This would exceed '+MAX_AREAS+' regions. No areas added. Undo a region or select fewer matches.';return false}
  const clipped=areas.map(box=>clippedBox(box,image.width,image.height,2))
  if(clipped.some(box=>!box)){status.textContent='Choose a nonempty region inside the image.';return false}
  boxes.push(...clipped);undoHistory.push({size:clipped.length,restore})
  status.textContent=boxes.length+' blacked-out region(s). Check the preview before saving.'
  display();return true
 }
 function add(box){return addRegions([box])}
 file.onchange=async e=>{
  const f=e.target.files[0];empty();if(!f)return
  const current=inputVersion
  try{
   if(f.size>20*1024*1024)throw Error('Choose a screenshot no larger than 20 MiB.')
   const header=pngDimensions(await f.slice(0,33).arrayBuffer())
   if(current!==inputVersion||!panel.open)return
   const decoded=await createImageBitmap(f)
   if(current!==inputVersion||!panel.open){decoded.close();return}
   if(decoded.width!==header.width||decoded.height!==header.height){decoded.close();throw Error('PNG dimensions changed during decode.')}
   image=decoded;sourceFile=f
   const scale=Math.min(1,960/image.width,720/image.height)
   canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale))
   canvas.hidden=false;edit.hidden=false
   status.textContent=image.width+' × '+image.height+' · Drag over a region or enter its original pixel coordinates.'
   display()
  }catch(err){if(current===inputVersion)status.textContent=err.message||'Could not read this PNG.'}
 }
 function position(e){
  const r=canvas.getBoundingClientRect()
  return {x:Math.min(image.width,Math.max(0,(e.clientX-r.left)*image.width/r.width)),
          y:Math.min(image.height,Math.max(0,(e.clientY-r.top)*image.height/r.height))}
 }
 function dragBox(a,b){return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y)}}
 canvas.onpointerdown=e=>{
  if(!image||exportJob||e.button!==0||start)return
  canvas.setPointerCapture(e.pointerId);start={id:e.pointerId,point:position(e)}
 }
 canvas.onpointermove=e=>{if(image&&start?.id===e.pointerId){preview=dragBox(start.point,position(e));display()}}
 canvas.onpointerup=e=>{
  if(!image||start?.id!==e.pointerId)return
  const box=dragBox(start.point,position(e));start=preview=null
  add(box);display()
 }
 canvas.onpointercancel=()=>{start=preview=null;display()}
 by('privacy-add').onclick=()=>{
  if(coords.some(c=>!c.value.trim())){status.textContent='Enter all four pixel coordinates.';return}
  const [x,y,width,height]=coords.map(c=>Number(c.value));add({x,y,width,height})
 }
 undo.onclick=()=>{
  if(exportJob)return
  const entry=undoHistory.pop();if(!entry)return
  boxes.splice(-entry.size);entry.restore?.()
  status.textContent=boxes.length+' blacked-out region(s).';display()
 }
 by('privacy-clear').onclick=empty
 save.onclick=()=>{
  if(!image||!sourceFile||!boxes.length||exportJob)return
  let job
  try{job=new Worker('/studio_worker.js')}
  catch{finishExport('Could not start redacted PNG export.');return}
  exportJob=job;cancelExport.hidden=false;start=preview=null;display()
  status.textContent='Preparing redacted PNG locally…'
  job.onmessage=({data})=>{
   if(exportJob!==job||!panel.open)return
   if(!(data?.png instanceof Blob)||data.png.type!=='image/png'||!data.png.size){
    finishExport('Redaction failed; no copy was downloaded.');return
   }
   finishExport('Redacted copy prepared. Open it separately and check all sensitive areas before sharing.')
   const url=URL.createObjectURL(data.png),link=document.createElement('a')
   link.href=url;link.download='SkellDive-redacted.png';link.click()
   setTimeout(()=>URL.revokeObjectURL(url),3000)
  }
  job.onerror=()=>{if(exportJob===job)finishExport('Redaction failed; no copy was downloaded.')}
  exportTimer=setTimeout(()=>{if(exportJob===job)finishExport('PNG export took too long. Try a smaller screenshot.')},30000)
  try{job.postMessage({kind:'blackout',file:sourceFile,boxes,size:{width:image.width,height:image.height}})}
  catch{finishExport('Could not start redacted PNG export.')}
 }
 panel.addEventListener('toggle',()=>{if(!panel.open)empty()})
 window.clearSkellImagePrivacy=empty
})()

;(()=>{
 const by=id=>document.getElementById(id)
 const before=by('still-before'),after=by('still-after'),noise=by('still-noise')
 if(!before||!after||!noise)return
 const button=by('still-compare'),status=by('still-status'),region=by('still-region')
 const keys=['x','y','width','height'],boxInputs=keys.map(k=>by('still-'+k))
 let worker=null,timer=null,report=null
 const cancel=by('still-cancel'),save=by('still-save'),refine=by('still-refine')
 const group=by('still-group'),groupLabel=by('still-group-label')
 function clearReport(){report=null;save.hidden=true;refine.hidden=true;group.replaceChildren();groupLabel.hidden=true}
 function stop(){
  if(worker)worker.terminate()
  worker=null;clearTimeout(timer);timer=null
  cancel.hidden=true
  button.disabled=!before.files.length||!after.files.length
 }
 function update(){
  stop();clearReport()
  status.textContent=button.disabled?'Choose two screenshots.':'Ready to compare.'
 }
 function setRegion(){by('still-region-inputs').hidden=!region.checked;update()}
 function clear(){
  before.value=after.value='';region.checked=false
  boxInputs.forEach((input,i)=>{input.value=i<2?'0':''})
  setRegion()
 }
 region.onchange=setRegion
 boxInputs.forEach(input=>input.oninput=update)
 function finish(message){stop();status.textContent=message}
 for(const el of [before,after,noise])el.addEventListener('change',update)
 by('still-clear').onclick=clear
 cancel.onclick=()=>finish('Comparison canceled. Both screenshots remain selected.')
 by('still-panel').addEventListener('toggle',e=>{if(!e.target.open)clear()})
 window.clearSkellStillComparison=clear
 refine.onclick=()=>{
  const bounds=report?.changeGroups?.[Number(group.value)-1]??report?.changeBounds
  if(refine.hidden||!bounds||!by('still-panel').open)return
  region.checked=true
  boxInputs.forEach((input,i)=>{input.value=String(bounds[keys[i]])})
  setRegion()
  status.textContent='Changed area selected. Review the region, then compare again.'
  boxInputs[0].focus()
 }
 save.onclick=()=>{
  if(!report||!by('still-panel').open)return
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url;link.download='SkellDive-pixel-comparison.json';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),3000)
 }
 button.onclick=()=>{
  stop();clearReport()
  if(button.disabled)return
  let job
  try{job=new Worker('/studio_worker.js')}
  catch{finish('Pixel comparison is not available.');return}
  worker=job;button.disabled=true;cancel.hidden=false
  const threshold=noise.checked?12:0
  const box=region.checked?Object.fromEntries(keys.map((k,i)=>[k,boxInputs[i].valueAsNumber])):null
  status.textContent='Comparing screenshots locally…'
  job.onmessage=({data})=>{
   if(worker!==job)return
   if(data.error){finish(data.error);return}
   const {count,total,bounds,possibleCaret,groupCount,groups}=data.report
   report={schema:1,threshold,selection:box,changedPixels:count,comparedPixels:total,
    changeBounds:bounds,possibleCaret,scope:'Selected PNG pixels only; not action verification'}
   if(groupCount>1){
    report.groupCount=groupCount;report.changeGroups=groups
    group.append(new Option('All changed pixels','0'))
    groups.forEach((entry,i)=>group.append(new Option('Area '+(i+1)+' · '+entry.count+' pixels · '+entry.x+', '+entry.y,String(i+1))))
    groupLabel.hidden=false
   }
   save.hidden=false
   refine.hidden=groupCount>1?false:!bounds||bounds.width*bounds.height>=total
   finish(count?`${count.toLocaleString()} of ${total.toLocaleString()} pixels changed (${(100*count/total).toFixed(2)}%)${box?' in the selected region':''}. Changed region: x ${bounds.x}, y ${bounds.y}, ${bounds.width} × ${bounds.height}.${possibleCaret?' The change may be a text caret; all pixels are included.':''}`:
    (threshold?'No changes above the selected tolerance.':'No pixel changes found.'))
  }
  job.onerror=()=>{if(worker===job)finish('Pixel comparison could not run.')}
  timer=setTimeout(()=>{if(worker===job)finish('Comparison took too long. Try smaller screenshots.')},15000)
  try{job.postMessage({kind:'still',files:[before.files[0],after.files[0]],threshold,box})}
  catch{finish('Pixel comparison could not start.')}
 }
})()
