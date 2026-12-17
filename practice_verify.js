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
if (typeof module !== 'undefined') module.exports = {verifyPractice}
