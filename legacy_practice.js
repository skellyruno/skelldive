// Draft 1 Opensky's {name: lines} and Draft 3 Opendive's v1
// {workflows: [{name, lines}]} are imported as DATA into Practice only.
function reviewLegacyPractice(value, compile){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Use a draft workflows JSON object.')
  let format, entries
  if(Object.hasOwn(value,'workflows')){
    if(value.version!==1||!Array.isArray(value.workflows))throw Error('Expected an Opendive version 1 workflow file.')
    format='Opendive v1'
    entries=value.workflows.map(e=>[e?.name,e?.lines])
  }else{
    if(Object.hasOwn(value,'version')&&typeof value.version!=='object')throw Error('Unsupported workflow export version.')
    format='Opensky'
    entries=Object.entries(value)
  }
  if(entries.length>64)throw Error('This review accepts up to 64 workflows at once.')
  const result=[],seen=new Set()
  for(const [i,[raw,lines]] of entries.entries()){
    const name=typeof raw==='string'?raw.trim():''
    const display=name.length&&name.length<=48&&!/[\p{Cc}\p{Cf}]/u.test(name)?name:'Workflow '+(i+1)
    const state={name:display,source:null,issue:null}
    result.push(state)
    if(display!==name||!name){state.issue='Unsupported name';continue}
    const key=name.toLowerCase()
    if(seen.has(key)){state.issue='Duplicate workflow name';continue}
    seen.add(key)
    if(!Array.isArray(lines)||!lines.length||lines.length>12){
      state.issue='Practice needs 1–12 steps';continue
    }
    const invalid=lines.findIndex(x=>typeof x!=='string'||x.length>350||/[;\p{Cc}\p{Cf}]/u.test(x))
    if(invalid>=0){state.issue='Step '+(invalid+1)+' needs review';continue}
    const source=lines.map(v=>v.trim()).join('; ')
    const unsupported=lines.findIndex(line=>{
      try{compile(line.trim());return false}catch{return true}
    })
    if(unsupported>=0){state.issue='Step '+(unsupported+1)+' is not supported in Practice';continue}
    try{compile(source);state.source=source}catch{state.issue='This workflow exceeds the Practice size limit'}
  }
  return {format,entries:result}
}
if(typeof module!=='undefined')module.exports={reviewLegacyPractice}
