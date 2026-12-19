const test=require('node:test')
const a=require('node:assert/strict')
const {parseScreenshotTsv,findScreenshotText}=require('./image_privacy')
const h='level page_num block_num par_num line_num word_num left top width height conf text'.replaceAll(' ','\t')
const page='1 1 0 0 0 0 0 0 320 240 -1'.replaceAll(' ','\t')+'\t'
const word=(text,x,ordinal,conf=88,line=1)=>[5,1,1,1,line,ordinal,x,10,20,8,conf,text].join('\t')
const source=(...rows)=>[h,page,...rows].join('\r\n')
const dim={width:320,height:240}
test('matches normalized exact phrase with tight pixel bounds',()=>{
 const words=parseScreenshotTsv(source(word('Café',10,1),word('NOIR!',40,2),word('other',100,3)),dim)
 a.deepEqual(findScreenshotText(words,'CAFE noir'),[{x:10,y:10,width:50,height:8}])
 a.deepEqual(findScreenshotText(words,'caf'),[])
})
test('rejects wrong-size, missing or multiple TSV pages',()=>{
 a.throws(()=>parseScreenshotTsv(source(),{...dim,width:319}),/original size/)
 a.throws(()=>parseScreenshotTsv(source(page),dim),/single-page/)
 a.throws(()=>parseScreenshotTsv(h,dim),/page size/)
})
test('low confidence, off-image, malformed and noncontiguous boxes cannot form phrases',()=>{
 const words=parseScreenshotTsv(source(word('first',10,1),word('low',22,2,24),word('last',40,3),
  word('next',10,1,80,2),word('outside',310,4),word('bad',0,8,'NaN')),dim)
 a.deepEqual(words.map(w=>w.token),['first','last','next'])
 a.deepEqual(findScreenshotText(words,'first last'),[])
 a.deepEqual(findScreenshotText(words,'last next'),[])
})

test('TSV page verification requires the exact positional header record',()=>{
 for(const bad of [page.slice(0,-1),page.replace('320','3.2e2'),page.replace('240',' 240'),page.replace('1\t1\t0','1\t1\t2')])
  a.throws(()=>parseScreenshotTsv([h,bad,word('safe',10,1)].join('\n'),dim),/original size/)
})
