// Draft 1 Opensky's {name: lines} and Draft 3 Opendive's v1
// {workflows: [{name, lines}]} are imported as DATA into Practice only.
function reviewLegacyPractice(value, compile, {allowDuplicateNames=false}={}){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Use a draft workflows JSON object.')
  let format, entries
  const hasVersion=Object.hasOwn(value,'version'), hasWorkflows=Object.hasOwn(value,'workflows')
  // In an Opensky map both keys may simply be names of step lists.
  const legacyWorkflows=Array.isArray(value.workflows)&&value.workflows.every(step=>typeof step==='string')
  if(hasWorkflows&&((hasVersion&&!Array.isArray(value.version))||!legacyWorkflows)){
    if(value.version!==1||!Array.isArray(value.workflows))throw Error('Expected an Opendive version 1 workflow file.')
    format='Opendive v1'
    entries=value.workflows.map(e=>[e?.name,e?.lines])
  }else{
    if(hasVersion&&!Array.isArray(value.version))throw Error('Unsupported workflow export version.')
    format='Opensky'
    entries=Object.entries(value)
  }
  if(entries.length>64)throw Error('This review accepts up to 64 workflows at once.')
  const result=[],seen=new Set(),stepSupport=new Map()
  const unsupportedStep=line=>{
    if(stepSupport.has(line))return stepSupport.get(line)
    let unsupported=false
    try{compile(line)}catch{unsupported=true}
    stepSupport.set(line,unsupported)
    return unsupported
  }
  for(const [i,[raw,lines]] of entries.entries()){
    const name=typeof raw==='string'?raw.trim():''
    const display=name.length&&name.length<=48&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(name)?name:'Workflow '+(i+1)
    const state={name:display,source:null,issue:null}
    result.push(state)
    if(display!==name||!name){state.issue='Unsupported name';continue}
    const key=name.toLowerCase()
    if(seen.has(key)&&!allowDuplicateNames){state.issue='Duplicate workflow name';continue}
    seen.add(key)
    if(!Array.isArray(lines)||!lines.length||lines.length>40){
      state.issue='Practice needs 1–40 steps';continue
    }
    const invalid=lines.findIndex(x=>typeof x!=='string'||x.length>350||/[;\p{Cc}\p{Cf}]/u.test(x))
    if(invalid>=0){state.issue='Step '+(invalid+1)+' needs review';continue}
    const clean=lines.map(v=>v.trim())
    const source=clean.join('; ')
    const unsupported=clean.findIndex(unsupportedStep)
    if(unsupported>=0){state.issue='Step '+(unsupported+1)+' is not supported in Practice';continue}
    try{compile(source);state.source=source}catch{state.issue='This workflow exceeds the Practice size limit'}
  }
  return {format,entries:result}
}
if(typeof module!=='undefined')module.exports={reviewLegacyPractice}

// Review several exported libraries as one, preserving separately selectable workflows.
function combinePracticeReviews(reviews, max=64){
 const seen=new Map(), entries=[]
 const stats={duplicates:0,renamed:0,unsupported:0,overflow:0}
 for(const {entries:records} of reviews)for(const row of records){
  if(row.source===null){stats.unsupported++;continue}
  const base=row.name, key=base.normalize('NFKC').toLowerCase()
  const canonical=row.source.split(';').map(s=>s.trim().replace(/^[^{]+/,v=>v.toLowerCase())).join(';')
  const known=seen.get(key)||new Set()
  if(known.has(canonical)){stats.duplicates++;continue}
  if(entries.length>=max){stats.overflow++;continue}
  let name=base, slug=key, n=2
  if(known.size){
   do{
    const suffix=' ('+(n++)+')'
    name=base.slice(0,48-suffix.length).replace(/\p{Cs}$/u,'').trimEnd()+suffix
    slug=name.normalize('NFKC').toLowerCase()
   }while(seen.has(slug))
   stats.renamed++
  }
  known.add(canonical);seen.set(key,known)
  if(slug!==key)seen.set(slug,new Set([canonical]))
  entries.push({name,source:row.source})
 }
 return {entries,...stats}
}
function practiceExport(entries){
 return {version:1,workflows:entries.map(({name,source})=>({name,lines:source.split(';').map(s=>s.trim())}))}
}
if(typeof module!=='undefined')Object.assign(module.exports,{combinePracticeReviews,practiceExport})
