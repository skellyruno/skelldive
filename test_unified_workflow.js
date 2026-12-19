const test=require('node:test'),a=require('node:assert/strict')
const {recommendWorkflow,recommendStudioPanel,recommendPracticeDestination,recommendDesktopDestination,WORKFLOW_TOOLS}=require('./unified_workflow')
test('one suggestion per request; Studio and Practice aren’t sent to an action route',()=>{
 for(const [q,id] of [['redact a screenshot','studio'],['mask private fields in a support log','studio'],['compare WAVs','studio'],['compare two screenshots','studio'],['combine draft templates','practice'],['review workflow files from the drafts','practice'],
  ['list open windows','desktop'],['ask my local model','answer'],['preview a transcript','practice'],['Skell Master crackling','guides'],['open calculator','guides']]){
  a.equal(recommendWorkflow(q).id,id)
 }
})
test('all established tool routes are reachable with no duplicate IDs',()=>{
 a.deepEqual(WORKFLOW_TOOLS.map(t=>t.tab),[0,1,2,3,4])
 a.equal(new Set(WORKFLOW_TOOLS.map(t=>t.id)).size,5)
})

test('opens a single review panel only for a specific Studio request',()=>{
 for(const [q,id] of [['compare before and after PNGs','still-panel'],
  ['black out a screenshot','privacy-panel'],['redact a support log','text-privacy-panel'],['compare WAVs','studio-a'],['find WAV speech regions','studio-a']]){
  a.equal(recommendStudioPanel(q).id,id)
 }
 for(const q of ['help me with Studio','compare WAVs and detect speech','redact and compare screenshots','list visible windows']){
  a.equal(recommendStudioPanel(q),null)
 }
})

test('Practice guidance distinguishes review files from transcript preview',()=>{
 a.equal(recommendPracticeDestination('import draft workflow files').id,'board-library-title')
 a.equal(recommendPracticeDestination('preview a voice transcript').id,'speech-review-panel')
 a.equal(recommendPracticeDestination('practice a workflow'),null)
 a.equal(recommendPracticeDestination('review both a voice transcript and draft workflow files'),null)
})

test('support report routes to a fixed local command rather than forwarding private text',()=>{
 const ask='Create a diagnostic report for private issue'
 a.equal(recommendWorkflow(ask).id,'desktop')
 a.equal(recommendDesktopDestination(ask).command,'support report')
 a.equal(recommendWorkflow('redact a support log for my support report').id,'studio')
 a.equal(recommendDesktopDestination('redact a support report'),null)
 a.equal(recommendDesktopDestination('inspect a window'),null)
})

test('audio suggestions distinguish A/B comparison from speech region measurements',()=>{
 a.equal(recommendStudioPanel('audio A/B').title,'Compare reference and candidate WAVs')
 a.equal(recommendStudioPanel('find speech boundaries').title,'Find speech regions in a selected WAV')
 a.equal(recommendWorkflow('find speech boundaries').id,'studio')
 a.equal(recommendStudioPanel('compare WAVs and detect speech'),null)
})

test('single-file checks open the appropriate picker, while mixed tasks stay in general Studio',()=>{
 for(const [q,title] of [['measure my WAV peak and RMS','Measure a single WAV'],['verify VST3 architecture','Inspect a Windows VST3 file']]){
  a.equal(recommendWorkflow(q).id,'studio')
  a.deepEqual(recommendStudioPanel(q),{id:'file',title})
 }
 for(const q of ['find speech boundaries and compare two screenshots','compare WAVs and redact the support log','inspect a VST3 and measure a WAV','redact a screenshot and a support log']){
  a.equal(recommendWorkflow(q).id,'studio')
  a.equal(recommendStudioPanel(q),null)
 }
})
