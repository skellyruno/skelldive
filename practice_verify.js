// Draft 3's completion-evidence rule, restricted to synthetic Practice state.
// Only report assertions and changed field names; never return title contents.
function verifyPractice(before, after, {assertions = 0, mutating = true} = {}) {
  const valid = s => s && typeof s.title === 'string' &&
    ['selected', 'starred', 'accent'].every(k => typeof s[k] === 'boolean')
  if (!valid(before) || !valid(after) || !Number.isSafeInteger(assertions) || assertions < 0)
    return {status:'unverified', changed:[], assertions:0}
  const changed = ['title', 'selected', 'starred', 'accent'].filter(k => before[k] !== after[k])
  return {
    status: assertions > 0 ? 'assertions-passed' : changed.length ? 'changed' : mutating ? 'unverified' : 'unchanged',
    changed, assertions
  }
}
const isPracticeCheck=step=>step.kind==='expect'||step.kind==='waitFor'||
  (step.kind==='target'&&['expect','wait for'].includes(step.verb))
const isPracticeAction=step=>['click','type','literal','arrow','clearMarks'].includes(step.kind)||
  (step.kind==='target'&&step.verb==='click')
// Call only after a completed run; failed assertions must never enter this tally.
function practiceCheckOrder(plan){
  let assertions=0,lastCheck=-1,lastChange=-1
  for(const [i,step] of plan.entries()){
    if(isPracticeCheck(step)){assertions++;lastCheck=i}
    else if(isPracticeAction(step))lastChange=i
  }
  return {assertions,mutating:lastChange>=0,changedAfterCheck:lastCheck>=0&&lastChange>lastCheck}
}
// Clarify which successful checks describe the final board versus an earlier step.
function practiceEvidence(plan,result){
  const lastChange=plan.findLastIndex(isPracticeAction)
  const finalChecks=plan.slice(lastChange+1).filter(isPracticeCheck).length
  const count=result.assertions
  const names={title:'title text',selected:'title selection',starred:'star',accent:'color'}
  return [
    'Final state changes: '+(result.changed.map(key=>names[key]).join(', ')||'none')+'.',
    'Checks at final state: '+finalChecks+' of '+count+'.'
  ].join(' ')
}
if (typeof module !== 'undefined') module.exports = {verifyPractice,practiceCheckOrder,practiceEvidence}
