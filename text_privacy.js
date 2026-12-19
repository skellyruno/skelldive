// Draft 3 scrubSecrets and Draft 5 error_text, adapted for pasted text only.
const TEXT_PRIVACY_LIMIT=64*1024
const MASK='[redacted]'
const labeled=/^([ \t]*["']?(?:proxy-authorization|authorization|set-cookie|cookie|x-api-key|x-goog-api-key|api[_-]?key|(?:[A-Z0-9]+_)*(?:API_KEY|API_TOKEN|ACCESS_TOKEN|REFRESH_TOKEN|AUTH_TOKEN|SECRET|PASSWORD|PASSWD|PRIVATE_KEY))["']?[ \t]*[:=])[ \t]*[^\r\n]+/gim
const jsonFields=/("(?:authorization|proxy-authorization|cookie|set-cookie|api[_-]?key|x-api-key|x-goog-api-key|access[_-]?token|refresh[_-]?token|password|passwd|secret|private[_-]?key)"[ \t]*:[ \t]*)"(?:[^"\\\r\n]|\\[^\r\n])*"/gi
const tokens=/\b(?:sk-(?:proj-|or-v1-|ant-)?[\w-]{12,}|github_pat_[\w-]{20,}|gh[posur]_[a-z\d]{20,}|xox[aboprs]-[\w-]{10,}|AIza[\w-]{20,}|vck_[\w-]{16,}|nvapi-[\w-]{16,}|eyJ[\w-]{8,}\.[\w-]{4,}\.[\w-]{4,})\b/gi
const urls=/\bhttps?:\/\/[^\s<>"']+/gi
const keyBlocks=/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g

// Draft 5 connection-string keys and signatures can occur inside a log line.
// Fully quoted values include escaped characters; unquoted values stop at field separators.
const connectionFields=/\b((?:accountkey|sharedaccesskey|sharedaccesssignature|signature)[ \t]*=[ \t]*)(?:"(?:[^"\\\r\n]|\\[^\r\n])*"|'[^'\r\n]*'|[^\s"'<>;,}]+)/gi
const inlineKeyFields=/\b((?:x-goog-api-key|x-api-key|api[_-]?key|access[_-]?token)[ \t]*[:=][ \t]*)(?:"(?:[^"\\\r\n]|\\[^\r\n])*"|'[^'\r\n]*'|[^\s"'<>;,}&]+)/gi
const utf8Size=value=>new TextEncoder().encode(value).byteLength

function redactSupportText(value,exact=''){
 if(typeof value!=='string'||(value.length>TEXT_PRIVACY_LIMIT||utf8Size(value)>TEXT_PRIVACY_LIMIT))throw Error('Paste up to 64 KiB of text.')
 if(typeof exact!=='string'||(exact.length>4096||utf8Size(exact)>4096))throw Error('Use up to 4 KiB of exact matches.')
 const values=exact.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 if(values.length>20||values.some(x=>x.length<4||x.length>256))throw Error('Use up to 20 exact matches, 4–256 characters per line.')
 let text=value.replace(/\r\n?/g,'\n').replace(/[^\t\n\P{C}]/gu,'')
 let count=0
 function mask(){count++;return MASK}
 const all=new Set()
 for(const item of values){
  all.add(item)
  try{all.add(encodeURIComponent(item))}catch{/* invalid UTF-16 leaves literal matching available */}
 }
 for(const item of [...all].sort((a,b)=>b.length-a.length)){
  // A literal can contain regex characters; treat it as data.
  text=text.replace(new RegExp(item.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'),mask)
 }
 text=text.replace(keyBlocks,mask).replace(labeled,(_m,label)=>label+' '+mask())
  .replace(jsonFields,(_m,label)=>label+'"'+mask()+'"')
 // Strip credentials and all path/query/fragment data from pasted URLs.
 text=text.replace(urls,(whole)=>{
  const core=whole.replace(/[.,;:!?]+$/,'')
  try{
   const url=new URL(core), clean=url.origin
   if(core===clean||core===clean+'/')return whole
   return clean+'/'+mask()+whole.slice(core.length)
  }catch{return mask()+whole.slice(core.length)}
 })
 function inlineMask(match,label){
  const raw=match.slice(label.length)
  if(raw===MASK||raw==='"'+MASK+'"'||raw==="'"+MASK+"'")return match
  const quote=raw[0]==='"'||raw[0]==="'"?raw[0]:''
  return label+quote+mask()+quote
 }
 text=text.replace(connectionFields,inlineMask).replace(inlineKeyFields,inlineMask)
 text=text.replace(tokens,mask).replace(/\b(Bearer|Basic)[ \t]+[^\s"',;]+/gi,(_m,scheme)=>scheme+' '+mask())
 return {text,count}
}
if(typeof module!=='undefined')module.exports={redactSupportText}
