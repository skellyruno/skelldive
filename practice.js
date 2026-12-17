// Practice Board: local simulation only. No OS, network, or model calls.
const freshBoard = () => ({title:'Untitled', selected:false, starred:false, accent:false})
const demoWorkflow = 'click Title; type {{project}}; click Star; expect Starred'
function compileBoard(input) {
  if (typeof input !== 'string' || input.length > 1900) throw Error('Use no more than 1,900 characters.')
  const commands = input.split(';').map(x=>x.trim())
  if (!commands.length || commands.length > 12) throw Error('Use 1–12 steps.')
  return commands.map((s,i)=>{
    if (/^click (title|star|color)$/i.test(s)) return {kind:'click',key:s.slice(6).toLowerCase()}
    const field=/^type \{\{([a-z][a-z0-9_]{0,31})\}\}$/i.exec(s)
    if (field) return {kind:'type',field:field[1]}
    if (/^expect (starred|unstarred|green|purple)$/i.test(s)) return {kind:'expect',key:s.slice(7).toLowerCase()}
    throw Error('Step '+(i+1)+': use click Title/Star/Color, type {{field}}, or expect Starred/Unstarred/Green/Purple.')
  })
}
function applyBoard(state, step, inputs={}) {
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
  } else if(step.kind==='expect'){
    const visible=[s.starred?'starred':'unstarred',s.accent?'purple':'green']
    if(!visible.includes(step.key))throw Error('Expected '+step.key+', found '+visible.join(' / ')+'.')
  } else throw Error('Unsupported practice command.')
  return s
}
function runBoard(plan, inputs){
  let board=freshBoard()
  for(const [i,step] of plan.entries()){
    try{board=applyBoard(board,step,inputs)}catch(e){throw Error('Step '+(i+1)+': '+e.message)}
  }
  return board
}
if(typeof module!=='undefined')module.exports={freshBoard,compileBoard,applyBoard,runBoard}
