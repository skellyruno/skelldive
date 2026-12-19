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
// Call only after a completed run; failed assertions must never enter this tally.
function practiceCheckOrder(plan){
  let assertions=0,lastCheck=-1,lastChange=-1
  for(const [i,step] of plan.entries()){
    const kind=step.kind
    if(kind==='expect'||kind==='waitFor'||(kind==='target'&&['expect','wait for'].includes(step.verb))){
      assertions++;lastCheck=i
    }else if(['click','type','literal','arrow','clearMarks'].includes(kind)||(kind==='target'&&step.verb==='click')){
      lastChange=i
    }
  }
  return {assertions,mutating:lastChange>=0,changedAfterCheck:lastCheck>=0&&lastChange>lastCheck}
}
if (typeof module !== 'undefined') module.exports = {verifyPractice,practiceCheckOrder}
