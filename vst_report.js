// Static release QA only: never loads the selected binary.
function inspectVst3(buffer) {
 const d=new DataView(buffer),len=d.byteLength
 function bad(){throw Error('Invalid or unsupported x64 PE DLL')}
 function has(p,n){return Number.isSafeInteger(p)&&p>=0&&n>=0&&p+n<=len}
 function u(p){if(!has(p,4))bad();return d.getUint32(p,true)}
 function s(p){if(!has(p,2))bad();return d.getUint16(p,true)}
 if(len>128*1024*1024||len<64||s(0)!==0x5a4d)bad()
 const pe=u(60)
 if(pe<64||!has(pe,24)||u(pe)!==0x4550||s(pe+4)!==0x8664||(s(pe+22)&0x2000)===0)bad()
 const ns=s(pe+6),os=s(pe+20),opt=pe+24,table=opt+os
 if(ns<1||ns>96||os<112||!has(opt,os)||!has(table,ns*40)||s(opt)!==0x20b)bad()
 const size=u(opt+56),headers=u(opt+60),nd=u(opt+108)
 if(!size||headers<table+ns*40||headers>len||headers>size||nd>Math.floor((os-112)/8))bad()
 let prev=headers;const sections=[]
 for(let i=0;i<ns;i++){
  const p=table+i*40,rs=u(p+16),fp=u(p+20),start=u(p+12),vs=u(p+8),end=start+Math.max(vs,rs)
  if(start<prev||end>size||rs&&(!has(fp,rs)||fp<headers))bad()
  sections.push({start,end,rs,fp,exec:Boolean(u(p+36)&0x20000000)});prev=end
 }
 function map(r,n){
  if(!r||!n||r+n>size)bad()
  if(r+n<=headers)return {p:r,avail:headers-r,exec:false}
  for(const q of sections)if(r>=q.start&&r<q.end&&r-q.start+n<=q.rs)
   return {p:q.fp+r-q.start,avail:q.rs-(r-q.start),exec:q.exec}
  bad()
 }
 function str(r,max=256){
  const {p,avail}=map(r,1);let out=''
  for(let i=0;i<Math.min(avail,max);i++){
   const v=d.getUint8(p+i);if(!v)return out
   if(v<32||v>126)bad();out+=String.fromCharCode(v)
  }
  bad()
 }
 function dir(i,min){
  if(i>=nd)return null
  const r=u(opt+112+i*8),n=u(opt+116+i*8)
  if(!r&&!n)return null
  if(n<min)bad()
  return {r,n,p:map(r,n).p}
 }
 let factory='missing';const ex=dir(0,40)
 if(ex){
  const e=ex.p,nf=u(e+20),nn=u(e+24)
  if(nf>65536||nn>32768||nn>nf)bad()
  const ft=nf?map(u(e+28),nf*4).p:0,nt=nn?map(u(e+32),nn*4).p:0,ot=nn?map(u(e+36),nn*2).p:0
  for(let i=0;i<nn;i++){
   const ord=s(ot+2*i);if(ord>=nf)bad()
   if(str(u(nt+4*i))!=='GetPluginFactory')continue
   if(factory!=='missing')bad()
   const r=u(ft+4*ord)
   if(!r){factory='invalid';continue}
   if(r>=ex.r&&r<ex.r+ex.n){
    if(!str(r,Math.min(256,ex.r+ex.n-r)))bad()
    factory='forwarded';continue
   }
   factory=map(r,1).exec?'local executable RVA':'invalid'
  }
 }
 const imports=[];const im=dir(1,20)
 if(im){
  let terminated=false
  for(let off=0;off+20<=im.n&&off<1024*20;off+=20){
   const p=im.p+off,name=u(p+12),it=u(p+16)
   if(!u(p)&&!u(p+4)&&!u(p+8)&&!name&&!it){terminated=true;break}
   if(!name||!it)bad()
   const dll=str(name);if(!dll)bad()
   imports.push(dll)
  }
  if(!terminated)bad()
 }
 return {architecture:'x64',factory,imports:[...new Set(imports)]}
}
async function pluginReport(bytes){
 const parsed=inspectVst3(bytes)
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
 return [
  'PE32+ · Windows x64 DLL',
  'GetPluginFactory   '+parsed.factory,
  'Static import libraries   '+(parsed.imports.join(', ')||'none listed'),
  'SHA-256   '+digest,
  'Static checks only. Delay-loaded libraries, bundle metadata and DAW loading are not tested.'
 ].join('\n')
}
if(typeof module!=='undefined')module.exports={inspectVst3}
