// Draft 2 OpenSkydive SpeechIntent: preview for pasted text, never dispatch.
const stopTexts=new Set(['stop','stop now','cancel','stop skelldive','stop skell dive','stop openskydive','stop open skydive','please stop'])
const intentVerbs=new Set(('add align apply archive arrange change check choose circle clear click close compare continue copy create cut delete describe disable download draft drag draw edit enable explain export fill filter find fix focus format get give go help highlight insert launch list look make mark move navigate note open outline paste pause play point press put read redo refresh remove rename replace resize review run save scroll search select send set show sort star summarize switch take tell toggle translate turn type underline use undo wait write zoom').split(' '))
const intentKey=text=>text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function reviewSpeech(text,{held=false,addressedOnly=true}={}){
 const raw=typeof text==='string'&&text.length<=2000?text.trim():''
 if(!raw)return {kind:'ignore'}
 if(stopTexts.has(intentKey(raw)))return {kind:'stop'}
 if(held)return {kind:'request',text:raw}
 const address=/^(?:skell\s*dive|canopy)(?=$|[\s,.:!?，。！？、])[\s,.:!?，。！？、]*/iu.exec(raw)
 if(!address&&addressedOnly)return {kind:'ignore'}
 const request=address?raw.slice(address[0].length):raw
 if(stopTexts.has(intentKey(request)))return {kind:'stop'}
 if(!/^\p{L}/u.test(request))return {kind:'ignore'}
 const words=intentKey(request).split(' ')
 if(words[0]==='and')words.shift()
 if(['ok','okay','yes','yeah'].includes(words[0]))words.shift()
 if(['then','now','instead','actually'].includes(words[0]))words.shift()
 if(['can','could','would','will'].includes(words[0])&&words[1]==='you')words.splice(0,2)
 else if(words[0]==='i'&&['want','need'].includes(words[1])&&words[2]==='you'&&words[3]==='to')words.splice(0,4)
 if(words[0]==='please')words.shift()
 const [first,second]=words
 const looks=words.length===1?['clear','wait','undo','redo','continue','refresh'].includes(first)
  :['double','right'].includes(first)?second==='click'&&words.length>=3
  :['what','where','which','how','why'].includes(first)?words.length>=3&&['is','s','are','do','does','can','should','would','button','menu','tab'].includes(second)
  :intentVerbs.has(first)
 return looks?{kind:'request',text:request}:{kind:'ignore'}
}
if(typeof module!=='undefined')module.exports={reviewSpeech}
