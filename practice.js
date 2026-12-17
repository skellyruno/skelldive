// Practice Board: local simulation only. No OS, network, or model calls.
const freshBoard = () => ({title:'Untitled', selected:false, starred:false, accent:false})
const demoWorkflow = 'click Title; type {{project}}; click Star; expect Starred'
const boardSyntax = typeof module==='undefined' ? globalThis.practiceSyntax : require('./practice_syntax.json')
const boardPatterns = Object.entries(boardSyntax.steps).map(([kind,pattern])=>[kind,new RegExp('^(?:'+pattern+')$','i')])
function compileBoard(input) {
  if (typeof input !== 'string' || input.length > boardSyntax.maxSource) throw Error('Use no more than 1,900 characters.')
  const commands = input.split(';').map(x=>x.trim())
  if (!commands.length || commands.length > boardSyntax.maxSteps) throw Error('Use 1–40 steps.')
  return commands.map((s,i)=>{
    for(const [kind,pattern] of boardPatterns){
      const match=pattern.exec(s)
      if(match&&kind==='target')return {kind,verb:match[1].toLowerCase(),field:match[2]}
      if(match)return kind==='type'?{kind,field:match[1]}:{kind,key:match[1].toLowerCase()}
    }
    throw Error('Step '+(i+1)+': use click Title/Star/Color, type {{field}}, or expect Starred/Unstarred/Green/Purple.')
  })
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
  } else if(step.kind==='type'){
    if(!s.selected)throw Error('Click Title before typing.')
    const value=Object.hasOwn(inputs,step.field)?inputs[step.field]:undefined
    if(typeof value!=='string'||!value.trim()||value.length>60||/[\p{Cc}\p{Cf}]/u.test(value))throw Error('Enter 1–60 printable characters for '+step.field+'.')
    s.title=value
    s.selected=false
  } else if(step.kind==='wait'){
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
