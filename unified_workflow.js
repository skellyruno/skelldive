// Local suggestion only. Never runs a command or sends a prompt.
const WORKFLOW_TOOLS=Object.freeze([
 {id:'guides',tab:0,title:'Search Skelly guides',help:'Find answers in the bundled guides and your local notes.'},
 {id:'desktop',tab:1,title:'Inspect a visible window',help:'Review the window and labels. Focus still requires confirmation.'},
 {id:'practice',tab:2,title:'Rehearse or import steps',help:'Try a transcript or template on a simulated board, not your desktop.'},
 {id:'studio',tab:3,title:'Check a Studio file',help:'Review WAVs, VST3 files and redactions locally.'},
 {id:'answer',tab:4,title:'Ask a local model',help:'Choose an installed Ollama model before you submit anything.'}
])
const workflowQuery=text=>String(text??'').slice(0,2000).toLowerCase()
const STUDIO_PANELS=Object.freeze([
 Object.freeze({id:'privacy-panel',title:'Redact a support screenshot'}),
 Object.freeze({id:'still-panel',title:'Compare two screenshots'}),
 Object.freeze({id:'text-privacy-panel',title:'Redact support text'})
])
const STUDIO_AUDIO=Object.freeze([
 Object.freeze({id:'studio-a',title:'Compare reference and candidate WAVs'}),
 Object.freeze({id:'studio-a',title:'Find speech regions in a selected WAV'})
])
function recommendStudioPanel(text){
 const q=workflowQuery(text)
 const isImage=/\b(?:screenshots?|pngs?|images?)\b/.test(q)
 const wantsRedaction=/\b(?:redact|black\s*out|mask)\b/.test(q)
 const wantsComparison=/\b(?:compare|diff|differences? between|changed pixels?)\b/.test(q)
 const isText=/\b(?:logs?|support (?:texts?|notes?)|credentials?|pasted text)\b/.test(q)
 if(isImage&&wantsRedaction&&wantsComparison)return null
 if((isImage&&wantsRedaction)||/\bscreenshot privacy\b/.test(q))return STUDIO_PANELS[0]
 if(isImage&&wantsComparison)return STUDIO_PANELS[1]
 if(isText&&wantsRedaction)return STUDIO_PANELS[2]
 const wantsSpeech=/\b(?:speech (?:regions|boundaries)|detect speech)\b/.test(q)
 const wantsAB=/\baudio a\/b\b/.test(q)||(wantsComparison&&/\bwavs?\b/.test(q))
 if(wantsSpeech!==wantsAB)return STUDIO_AUDIO[wantsAB?0:1]
 return null
}
const PRACTICE_DESTINATIONS=Object.freeze([
 Object.freeze({id:'speech-review-panel',title:'Try a voice transcript'}),
 Object.freeze({id:'board-library-title',title:'Review draft workflow files'})
])
function recommendPracticeDestination(text){
 const q=workflowQuery(text)
 const voice=/\b(?:voice transcript|transcript review|(?:try|test|preview|review) (?:a |my |this )?transcript)\b/.test(q)
 const library=/\b(?:draft workflow files?|workflow (?:json|files?)|(?:merge|combine|import|export) (?:[\w-]+ ){0,2}templates?)\b/.test(q)
 return voice===library?null:PRACTICE_DESTINATIONS[voice?0:1]
}
const SUPPORT_DESTINATION=Object.freeze({title:'Review a local support report',command:'support report'})
function recommendDesktopDestination(text){
 const q=workflowQuery(text)
 return /\b(?:support report|diagnostic report)\b/.test(q)&&
   !/\b(?:redact|mask|black\s*out|compare)\b/.test(q)?SUPPORT_DESTINATION:null
}
function recommendWorkflow(text){
 const q=workflowQuery(text)
 let id='guides'
 if(recommendStudioPanel(q)||/\b(?:redact|black\s*out|screenshot privacy|compare wavs?|wav files?|inspect (?:a )?(?:windows )?vst3|vst3 (?:binary|file|exports?)|speech regions|audio a\/b)\b/.test(q))id='studio'
 else if(recommendPracticeDestination(q)||/\b(?:rehearse|simulat(?:e|ion)|practice board|(?:merge|combine|import|export) (?:\w+ )?templates?|voice transcript)\b/.test(q))id='practice'
 else if(recommendDesktopDestination(q)||/\b(?:list (?:my |open )?windows|visible windows|inspect (?:this|my|a) window|focus (?:the |my |a )?window)\b/.test(q))id='desktop'
 else if(/\b(?:local (?:ai|model)|ollama|generated answer)\b/.test(q))id='answer'
 return WORKFLOW_TOOLS.find(x=>x.id===id)
}
if(typeof module!=='undefined')module.exports={WORKFLOW_TOOLS,STUDIO_PANELS,recommendWorkflow,recommendStudioPanel,recommendPracticeDestination,recommendDesktopDestination}
