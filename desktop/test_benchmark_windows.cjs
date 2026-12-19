/* Cold-scenario harness wiring only. No Windows package is launched by this test. */
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {test}=require('node:test')
const driver=path.join(__dirname,'benchmark_windows.cjs')
const summary=path.join(__dirname,'summarize_windows.cjs')

test('workspace-first launches each trial, opens Workspace, and never requests guides or WAVs',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'skell-benchmark-'))
 try{
  const fake=path.join(root,'playwright-core'),output=path.join(root,'sample.json'),log=path.join(root,'launches')
  fs.mkdirSync(fake)
  fs.writeFileSync(path.join(fake,'package.json'),'{"version":"0.0.0","main":"index.js"}')
  fs.writeFileSync(path.join(fake,'index.js'),`
   const assert=require('node:assert/strict')
   const fs=require('node:fs')
   const {EventEmitter}=require('node:events')
   exports._electron={async launch(opts){
    fs.appendFileSync(process.env.BENCH_TEST_LAUNCHES,opts.args[0]+'\\n')
    let opened=false,filled='',closeCount=0
    const proc=new EventEmitter(),workspace=new EventEmitter(),bar=new EventEmitter()
    const window={evaluate:async()=>true}
    bar.locator=sel=>{
      if(sel==='#prompt')return {waitFor:async()=>{},fill:()=>{throw Error('Guide must not run')}}
      assert.equal(sel,'#workspace')
      return {click:async()=>{opened=true}}
    }
    bar.evaluate=async()=>{}
    workspace.getByRole=()=>({waitFor:async()=>assert.equal(opened,true)})
    workspace.waitForFunction=async()=>assert.equal(opened,true)
    workspace.locator=sel=>{
      assert.equal(sel,'#flow-task')
      return {fill:async value=>{filled=value},inputValue:async()=>filled}
    }
    return {process:()=>proc,evaluate:async()=>[],firstWindow:async()=>bar,browserWindow:async()=>window,
      windows:()=>[bar],waitForEvent:async name=>{assert.equal(name,'window');return workspace},
      close:async()=>{assert.equal(++closeCount,1);assert.equal(opened,true);assert.equal(filled,'Check a project guide')}}
   }}
  `)
  execFileSync(process.execPath,[driver,'SkellDive.exe',output,'1'.repeat(40),'2','--workspace-first'],
    {env:{...process.env,NODE_PATH:root,BENCH_TEST_LAUNCHES:log}})
  const report=JSON.parse(fs.readFileSync(output,'utf8'))
  assert.equal(report.scenario,'workspace-first')
  assert.equal(report.runs.length,2)
  const profiles=fs.readFileSync(log,'utf8').trim().split('\n')
  assert.equal(new Set(profiles).size,2)
  for(const run of report.runs){
   assert.ok(run.launchToColdWorkspaceMs>=run.barToColdWorkspaceMs)
   assert.ok(run.launchToColdWorkspaceMs>=run.launchToUsableBarMs)
   assert.equal(run.firstGuideBarMs,undefined)
   assert.equal(run.wavMs,undefined)
  }
  const text=execFileSync(process.execPath,[summary,output],{encoding:'utf8'})
  assert.match(text,/2 workspace-first runs/)
  assert.match(text,/Launch → usable cold Workspace/)
  assert.doesNotMatch(text,/First guide|WAV/)
 }finally{fs.rmSync(root,{recursive:true,force:true})}
})

test('legacy Windows trace still emits the published guide-first summary',()=>{
 const input=path.join(__dirname,'..','benchmarks','windows','baseline.json.gz')
 const output=execFileSync(process.execPath,[summary,input],{encoding:'utf8'})
 assert.match(output,/7 runs/)
 assert.match(output,/First Workspace open after guide/)
 assert.match(output,/Launch → usable bar \(ms\) \| 2847\.7 \/ 6394\.9/)
})

test('instrumented guide-first traces add finite Python timings without replacing Electron summaries',()=>{
 const zlib=require('node:zlib')
 const historical=path.join(__dirname,'..','benchmarks','windows','baseline.json.gz')
 const archive=JSON.parse(zlib.gunzipSync(fs.readFileSync(historical)))
 const guide=archive.runs[0]
 const run={...guide,idle:{...guide.idle,durationMs:1000},
   lifecycle:{spawnMs:4,readyMs:15,stopMs:3,workspace:[{constructMs:10,loadMs:23},{constructMs:8,loadMs:19}]},
   pythonAfterGuide:{index:{wallMs:7,cpuMs:5}},
   pythonIdleStart:{cpuMs:100},pythonIdleEnd:{cpuMs:112,workingBytes:8*1048576,peakBytes:9*1048576}}
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'skell-instrumented-'))
 try{
   const file=path.join(folder,'trial.json')
   fs.writeFileSync(file,JSON.stringify({...archive,runs:[run]}))
   let report=execFileSync(process.execPath,[summary,file],{encoding:'utf8'})
   assert.match(report,/Python process spawned \(ms\) \| 4\.0 \/ 4\.0/)
   assert.match(report,/Python idle CPU \(% of one core\) \| 1\.2 \/ 1\.2/)
   assert.match(report,/Python peak working set \(MiB\) \| 9\.0 \/ 9\.0/)
   assert.match(report,/First Workspace open after guide/)
   const incomplete={...run,pythonIdleStart:null}
   fs.writeFileSync(file,JSON.stringify({...archive,runs:[run,incomplete]}))
   const {status,stdout,stderr}=require('node:child_process').spawnSync(process.execPath,[summary,file],{encoding:'utf8'})
   assert.equal(status,0)
   assert.match(stdout,/First Workspace open after guide/)
   assert.doesNotMatch(stdout,/Python idle CPU/)
   assert.match(stderr,/lifecycle metrics omitted/)
 }finally{fs.rmSync(folder,{recursive:true,force:true})}
})

test('idle CPU excludes exited, newly started and reused processes, using separate sample intervals', () => {
 const zlib=require('node:zlib')
 const raw=fs.readFileSync(path.join(__dirname,'..','benchmarks','windows','baseline.json.gz'))
 const archive=JSON.parse(zlib.gunzipSync(raw))
 const proc=(pid,t,cpu)=>({pid,type:'Tab',createdAtMs:t,cpu:{cumulativeCPUUsage:cpu}})
 const run={...archive.runs[0],idle:{durationMs:1000,pythonDurationMs:2000,
   start:[proc(1,10,0),proc(2,20,20),proc(3,30,10),proc(5,50,20)],
   end:[proc(1,10,.02),proc(3,31,80),proc(4,40,30),proc(5,50,1)]},
   lifecycle:{spawnMs:4,readyMs:15,stopMs:3,workspace:[{constructMs:10,loadMs:23},{loadMs:19}]},
   pythonAfterGuide:{index:{wallMs:7,cpuMs:5}},
   pythonIdleStart:{cpuMs:100},pythonIdleEnd:{cpuMs:112,workingBytes:8,peakBytes:9}}
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'skell-idle-'))
 try {
  const file=path.join(folder,'churn.json')
  fs.writeFileSync(file,JSON.stringify({...archive,runs:[run]}))
  const {status,stdout,stderr}=require('node:child_process').spawnSync(process.execPath,[summary,file],{encoding:'utf8'})
  assert.equal(status,0)
  assert.match(stdout,/Electron idle CPU \(% of one core\) \| 2\.0 \/ 2\.0/)
  assert.match(stdout,/Python idle CPU \(% of one core\) \| 0\.6 \/ 0\.6/)
  assert.match(stderr,/process churn or missing counters excluded/)
 } finally {fs.rmSync(folder,{recursive:true,force:true})}
})
