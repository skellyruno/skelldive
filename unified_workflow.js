// Local suggestion only. Never runs a command or sends a prompt.
const WORKFLOW_TOOLS=Object.freeze([
 {id:'guides',tab:0,title:'Search Skelly guides',help:'Find answers in the bundled guides and your local notes.'},
 {id:'desktop',tab:1,title:'Inspect a visible window',help:'Review the window and labels. Focus still requires confirmation.'},
 {id:'practice',tab:2,title:'Rehearse or import steps',help:'Try a transcript or template on a simulated board, not your desktop.'},
 {id:'studio',tab:3,title:'Check a Studio file',help:'Review WAVs, VST3 files and redactions locally.'},
 {id:'answer',tab:4,title:'Ask a local model',help:'Choose an installed Ollama model before you submit anything.'}
])
function recommendWorkflow(text){
 const q=String(text??'').slice(0,2000).toLowerCase()
 let id='guides'
 if(/\b(?:redact|black\s*out|screenshot privacy|compare wavs?|wav files?|inspect (?:a )?(?:windows )?vst3|vst3 (?:binary|file|exports?)|speech regions|audio a\/b)\b/.test(q))id='studio'
 else if(/\b(?:rehearse|simulat(?:e|ion)|practice board|(?:merge|combine|import|export) (?:\w+ )?templates?|voice transcript)\b/.test(q))id='practice'
 else if(/\b(?:list (?:my |open )?windows|visible windows|inspect (?:this|my|a) window|focus (?:the |my |a )?window)\b/.test(q))id='desktop'
 else if(/\b(?:local (?:ai|model)|ollama|generated answer)\b/.test(q))id='answer'
 return WORKFLOW_TOOLS.find(x=>x.id===id)
}
if(typeof module!=='undefined')module.exports={WORKFLOW_TOOLS,recommendWorkflow}
