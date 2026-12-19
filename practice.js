// Practice Board: local simulation only. No OS, network, or model calls.
const freshBoard = () => ({title:'Untitled', selected:false, starred:false, accent:false})
const demoWorkflow = 'click Title; type {{project}}; click Star; expect Starred'
const boardSyntax = typeof module==='undefined' ? globalThis.practiceSyntax : require('./practice_syntax.json')
const boardPatterns = Object.entries(boardSyntax.steps).map(([kind,pattern])=>[kind,new RegExp('^(?:'+pattern+')$','i')])
// Draft 2's explicit rehearsal accepts "then" only outside quoted dictation.
function splitRehearsal(input){
  const commands=[]
  let start=0, quote=''
  for(const match of input.matchAll(/["“”]|;|,?\s+(?:and\s+)?then\s+/gi)){
    const token=match[0]
    if(quote){
      if(token===quote)quote=''
    }else if(token==='"'||token==='“'){
      quote=token==='“'?'”':'"'
    }else if(token==='”'){
      throw Error('Match the opening quotation mark.')
    }else{
      commands.push(input.slice(start,match.index))
      start=match.index+token.length
    }
  }
  if(quote)throw Error('Close the quoted practice text.')
  commands.push(input.slice(start))
  return commands
}
function compileBoard(input,{rehearsal=false}={}) {
  if (typeof input !== 'string' || input.length > boardSyntax.maxSource) throw Error('Use no more than 1,900 characters.')
  const commands = (rehearsal?splitRehearsal(input):input.split(';')).map(x=>x.trim())
  if (!commands.length || commands.length > boardSyntax.maxSteps) throw Error('Use 1–40 steps.')
  return commands.map((s,i)=>{
    if(rehearsal){
      const arrow=/^draw an arrow from (title|star|color) to (title|star|color)$/i.exec(s)
      if(arrow){
        const from=arrow[1].toLowerCase(),to=arrow[2].toLowerCase()
        if(from===to)throw Error('Step '+(i+1)+': choose two different board controls.')
        return {kind:'arrow',from,to}
      }
      if(/^clear (?:marks|annotations|drawings)$/i.test(s))return {kind:'clearMarks'}
      const literal=/^type (?:"([^"“”]*)"|“([^"“”]*)”)$/i.exec(s)
      if(literal){
        const text=literal[1]??literal[2]
        if(!validBoardText(text))throw Error('Step '+(i+1)+': enter 1–60 printable characters.')
        return {kind:'literal',text}
      }
    }
    for(const [kind,pattern] of boardPatterns){
      const match=pattern.exec(s)
      if(match&&kind==='target')return {kind,verb:match[1].toLowerCase(),field:match[2]}
      if(match)return kind==='type'?{kind,field:match[1]}:{kind,key:match[1].toLowerCase()}
    }
    throw Error('Step '+(i+1)+': use click Title/Star/Color, type {{field}}, or expect Starred/Unstarred/Green/Purple.')
  })
}
function validBoardText(value){
  return typeof value==='string'&&value.trim()&&value.length<=60&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value)
}
function applyBoard(state, step, inputs={}) {
  if(step.kind==='target'){
    const value=Object.hasOwn(inputs,step.field)?inputs[step.field]:undefined
    const key=typeof value==='string'?value.trim().toLowerCase():''
    const allowed=step.verb==='click'?['title','star','color']:['title','star','color','starred','unstarred','purple','green']
    if(!allowed.includes(key))throw Error('Choose '+allowed.join(', ')+' for '+step.field+'.')
    step={kind:step.verb==='click'?'click':step.verb==='expect'?'expect':'waitFor',key}
  }
  const s={...state}
  if(step.kind==='click'){
    s.selected=step.key==='title'
    if(step.key==='star')s.starred=!s.starred
    if(step.key==='color')s.accent=!s.accent
  } else if(step.kind==='type'||step.kind==='literal'){
    if(!s.selected)throw Error('Click Title before typing.')
    const value=step.kind==='literal'?step.text:Object.hasOwn(inputs,step.field)?inputs[step.field]:undefined
    if(!validBoardText(value))throw Error('Enter 1–60 printable characters for '+(step.field??'the practice title')+'.')
    s.title=value
    s.selected=false
  } else if(['wait','arrow','clearMarks'].includes(step.kind)){
    // The deterministic simulator advances virtual time without blocking the UI.
    return s
  } else if(step.kind==='expect'||step.kind==='waitFor'){
    if(['title','star','color'].includes(step.key))return s
    const visible=[s.starred?'starred':'unstarred',s.accent?'purple':'green']
    if(!visible.includes(step.key))throw Error('Expected '+step.key+', found '+visible.join(' / ')+'.')
  } else throw Error('Unsupported practice command.')
  return s
}
function runBoard(plan, inputs, onStep){
  let board=freshBoard()
  for(const [i,step] of plan.entries()){
    try{board=applyBoard(board,step,inputs);onStep?.(step,i,board)}catch(e){throw Error('Step '+(i+1)+': '+e.message)}
  }
  return board
}
if(typeof module!=='undefined')module.exports={freshBoard,compileBoard,applyBoard,runBoard}
