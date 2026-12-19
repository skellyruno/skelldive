// Draft 2 OpenSkydive SpeechIntent: preview for pasted text, never dispatch.
const stopTexts=new Set(['stop','stop now','cancel','stop skelldive','stop skell dive','stop openskydive','stop open skydive','please stop'])
const intentVerbs=new Set(('add align apply archive arrange change check choose circle clear click close compare continue copy create cut delete describe disable download draft drag draw edit enable explain export fill filter find fix focus format get give go help highlight insert launch list look make mark move navigate note open outline paste pause play point press put read redo refresh remove rename replace resize review run save scroll search select send set show sort star summarize switch take tell toggle translate turn type underline use undo wait write zoom').split(' '))
const intentKey=text=>text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const intentFollowUps=new Set(['again','bigger','smaller','the other one','the first one','the second one',
 'the last one','the one on the left','the one on the right'])
function reviewSpeech(text,{held=false,addressedOnly=true,hasHistory=false}={}){
 const raw=typeof text==='string'&&text.length<=2000?text.trim():''
 if(!raw)return {kind:'ignore'}
 if(stopTexts.has(intentKey(raw)))return {kind:'stop'}
 if(held)return {kind:'request',text:raw}
 const address=/^(?:skell\s*dive|canopy)(?=$|[\s,.:!?，。！？、])[\s,.:!?，。！？、]*/iu.exec(raw)
 if(!address&&addressedOnly)return {kind:'ignore'}
 const request=address?raw.slice(address[0].length):raw
 if(stopTexts.has(intentKey(request)))return {kind:'stop'}
 if(!/^\p{L}/u.test(request))return {kind:'ignore'}
 const key=intentKey(request)
 if(hasHistory===true&&intentFollowUps.has(key))return {kind:'request',text:request}
 const words=key.split(' ')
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

// LocalDive voice/commands.py, reviewed phrase vocabulary. Preview only.
const fixedVocabulary={
  "stop": "stop|stop it|stop that|stop now|cancel|cancel that|abort|halt|wait|hold on|enough|never mind|dur|durun|durdur|dursun|iptal|iptal et|bekle|yeter|kes|vazgeç|vazgeçtim|boş ver|boşver|stopp|halt|halt an|anhalten|abbrechen|abbruch|brich ab|warte|warte mal|hör auf|aufhören|genug|vergiss es|para|parar|pare|alto|detente|detén|detener|cancela|cancelar|espera|basta|déjalo|olvídalo|arrête|arrêter|arrêtez|annule|annuler|annulez|attends|attendez|ça suffit|laisse tomber|ferma|fermati|fermo|annulla|aspetta|basta|smetti|lascia stare|lascia perdere|pare|parar|cancela|cancele|cancelar|espera|espere|chega|deixa pra lá|deixa para lá|توقف|توقفي|قف|أوقف|وقف|إلغاء|ألغ|الغي|انتظر|كفى|خلاص|रुको|रुकिए|रुक जाओ|रुकें|ठहरो|रद्द|रद्द करो|रद्द करें|बस|बस करो|बंद करो|स्टॉप|कैंसल|থামো|থামুন|থাম|দাঁড়াও|বাতিল|বাতিল করো|বাতিল করুন|বন্ধ করো|অপেক্ষা করো|স্টপ|止まって|止めて|とまって|とめて|やめて|待って|まって|ちょっと待って|ストップ|キャンセル|中止|停止|멈춰|멈춰요|멈춰줘|멈춰 줘|그만|그만해|취소|취소해|취소해줘|잠깐|잠깐만|기다려|정지|중지|스톱|停|停止|停下|停下来|取消|等等|等一下|暂停|算了|住手|别动|simama|acha|sitisha|ghairi|subiri|ngoja|komesha|inatosha",
  "clear": "clear|clear it|clear all|clear the screen|clear the drawings|clear the screen drawings|remove the drawings|hide the drawings|erase the drawings|temizle|ekranı temizle|çizimleri temizle|çizimleri sil|çizimleri kaldır|işaretleri kaldır|leeren|aufräumen|zeichnungen löschen|lösche die zeichnungen|zeichnungen entfernen|entferne die zeichnungen|markierungen entfernen|markierungen löschen|limpiar|limpia|limpia la pantalla|borra los dibujos|quita los dibujos|borra las marcas|efface|effacer|efface l'écran|efface les dessins|enlève les dessins|supprime les dessins|pulisci|pulisci lo schermo|cancella i disegni|togli i disegni|rimuovi i disegni|limpar|limpe|limpa|limpar a tela|limpe a tela|apague os desenhos|remova os desenhos|امسح|امسح الشاشة|امسح الرسومات|أزل الرسومات|साफ़ करो|साफ करो|स्क्रीन साफ़ करो|स्क्रीन साफ करो|चित्र हटाओ|निशान हटाओ|পরিষ্কার করো|স্ক্রিন পরিষ্কার করো|আঁকা মুছে ফেলো|দাগ মুছে ফেলো|クリア|画面をクリア|画面をクリアして|描画を消して|図を消して|マークを消して|클리어|화면 지워|화면 지워줘|화면 정리해|그림 지워|그림 지워줘|표시 지워|표시 지워줘|清除|清屏|清除屏幕|清除标记|清除图形|清空标记|safisha|safisha skrini|futa michoro|ondoa michoro",
  "new": "start over|new conversation|start a new conversation|clear the conversation|reset the conversation|forget everything|baştan başla|en baştan başla|sıfırdan başla|yeni konuşma|yeni sohbet|konuşmayı sıfırla|her şeyi unut|von vorn|von vorne|fang von vorne an|neu anfangen|neues gespräch|neue unterhaltung|vergiss alles|empezar de nuevo|empieza de nuevo|empecemos de nuevo|nueva conversación|olvida todo|recommence|recommencer|recommençons|nouvelle conversation|oublie tout|ricomincia|ricominciamo|ricomincia da capo|nuova conversazione|dimentica tutto|começar de novo|comece de novo|recomeçar|nova conversa|esqueça tudo|ابدأ من جديد|محادثة جديدة|انس كل شيء|फिर से शुरू करो|नए सिरे से शुरू करो|नई बातचीत|আবার শুরু করো|নতুন করে শুরু করো|নতুন কথোপকথন|最初から|最初からやり直して|新しい会話|처음부터|처음부터 다시|처음부터 다시 시작해|새 대화|새로운 대화|重新开始|新对话|新的对话|开始新对话|anza upya|mazungumzo mapya",
  "yes": "yes|yeah|yep|sure|ok|okay|allow|allow it|confirm|go ahead|do it|yes do it|evet|tamam|olur|peki|onayla|onaylıyorum|izin ver|yap|devam et|ja|jawohl|klar|gerne|okay|erlauben|bestätigen|mach das|mach es|ja bitte|sí|vale|claro|adelante|hazlo|permitir|de acuerdo|oui|ouais|d'accord|vas-y|autoriser|bien sûr|sì|va bene|certo|procedi|consenti|d'accordo|sim|claro|pode|pode sim|permitir|isso|نعم|أجل|حسنا|موافق|أيوه|اسمح|हाँ|हां|जी|जी हाँ|जी हां|ठीक है|कर दो|হ্যাঁ|হাঁ|জি|ঠিক আছে|করো|はい|うん|ええ|いいよ|いいです|オーケー|お願いします|許可|네|예|응|그래|좋아|허용|해줘|是|是的|对|好|好的|可以|行|允许|确定|ndiyo|sawa|haya|ruhusu",
  "no": "no|nope|no thanks|don't|do not|don't do it|deny|not now|hayır|yok|olmaz|istemiyorum|yapma|izin verme|reddet|şimdi değil|nein|nee|nein danke|lieber nicht|ablehnen|nicht jetzt|no|mejor no|no gracias|denegar|ahora no|non|non merci|refuser|pas maintenant|no|no grazie|nega|non ora|não|negar|agora não|não obrigado|لا|كلا|ليس الآن|ارفض|नहीं|ना|मत करो|अभी नहीं|না|এখন না|いいえ|いや|だめ|ダメ|いらない|拒否|아니|아니요|아니오|안 돼|안돼|거부|싫어|不|不要|不用|不行|不可以|不是|拒绝|hapana|la|si sasa",
  "next": "then|and|and then|also|next|after that|afterwards|sonra|ve|ayrıca|bir de|ardından|ondan sonra|daha sonra|dann|und|und dann|danach|anschließend|außerdem|als nächstes|luego|después|y|y luego|también|además|ensuite|puis|et|et puis|aussi|après|poi|e|e poi|anche|dopo|inoltre|depois|e|e depois|também|em seguida|ثم|وبعد ذلك|بعد ذلك|أيضا|بعدها|फिर|और|और फिर|उसके बाद|इसके बाद|তারপর|এরপর|এবং|আর|それから|次に|そして|その後|그리고|그다음|그 다음|그다음에|그 다음에|또|이어서|然后|接着|还有|另外|之后|kisha|halafu|na|pia|baadaye",
  "polite": "please|hey|localdive|local dive|lütfen|bitte|por favor|s'il te plaît|s'il vous plaît|per favore|من فضلك|कृपया|দয়া করে|ください|주세요|제발|请|tafadhali",
  "before_stop": "no|ok|okay|oh|hayır|tamam|nein|non|não|لا|नहीं|না|いや|아니|不"
}
function speechWords(text){
 return text.normalize('NFKD').toLowerCase().replace(/ı/g,'i').replace(/[\u0300-\u036f]/g,'')
   .normalize('NFC').replace(/([\u3040-\u30ff\u3400-\u9fff])/gu,' $1 ')
   .match(/[\p{L}\p{N}\p{M}]+/gu)||[]
}
const phraseSets=Object.fromEntries(Object.entries(fixedVocabulary).map(([key,text])=>
 [key,new Set(text.split('|').map(v=>speechWords(v).join(' ')))]))
function fixedSpeech(text){
 if(typeof text!=='string'||text.length>2000)return null
 const words=speechWords(text)
 for(const kind of ['stop','clear','new','no','yes']){
   let position=0,found=false
   while(position<words.length){
     let n=Math.min(10,words.length-position)
     for(;n;n--){
       const phrase=words.slice(position,position+n).join(' ')
       if(phraseSets[kind].has(phrase)){found=true;break}
       if(phraseSets.polite.has(phrase)||(kind==='stop'&&phraseSets.before_stop.has(phrase)))break
     }
     if(!n)break
     position+=n
   }
   if(found&&position===words.length)return kind
 }
 for(let i=1;i<Math.min(11,words.length);i++)
   if(phraseSets.next.has(words.slice(0,i).join(' ')))return 'follow-up'
 return null
}
if(typeof module!=='undefined')module.exports.fixedSpeech=fixedSpeech
