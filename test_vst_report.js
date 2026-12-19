const {inspectVst3}=require('./vst_report'),assert=require('node:assert/strict'),{test}=require('node:test')
function fixture({forward=false,nonexec=false,badOrd=false}={}){
 const b=new ArrayBuffer(1536),d=new DataView(b),a=new Uint8Array(b)
 const u=(i,v)=>d.setUint32(i,v,true),s=(i,v)=>d.setUint16(i,v,true)
 const st=(i,v)=>{for(let j=0;j<v.length;j++)a[i+j]=v.charCodeAt(j)}
 s(0,0x5a4d);u(60,128);u(128,0x4550);s(132,0x8664);s(134,2);s(148,240);s(150,0x2022)
 s(152,0x20b);u(208,0x3000);u(212,512);u(260,16)
 u(264,0x2000);u(268,0xa0);u(272,0x20b0);u(276,40)
 function seg(i,v,p,f){u(i+8,512);u(i+12,v);u(i+16,512);u(i+20,p);u(i+36,f)}
 seg(392,0x1000,512,0x60000020);seg(432,0x2000,1024,0x40000040)
 u(1044,1);u(1048,1);u(1052,0x2040);u(1056,0x2044);u(1060,0x2048)
 u(1088,forward?0x2080:nonexec?0x21f0:0x1000);u(1092,0x2050);s(1096,badOrd?1:0)
 st(1104,'GetPluginFactory');st(1152,'forward.Export');u(1212,0x20f0);u(1216,0x2100);st(1264,'KERNEL32.dll')
 return b
}
test('local executable export and static imports',()=>assert.deepEqual(inspectVst3(fixture()),{architecture:'x64',factory:'local executable RVA',imports:['KERNEL32.dll']}))
test('forwarded and nonexecutable are not local',()=>{assert.equal(inspectVst3(fixture({forward:true})).factory,'forwarded');assert.equal(inspectVst3(fixture({nonexec:true})).factory,'invalid')})
test('invalid ordinal and truncated section table reject',()=>{assert.throws(()=>inspectVst3(fixture({badOrd:true})));assert.throws(()=>inspectVst3(fixture().slice(0,400)))})
