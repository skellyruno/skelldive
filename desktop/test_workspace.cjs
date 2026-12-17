/* Playwright smoke with an isolated temporary local template directory. */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
;(async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'skelldive-test-'))
 let browser,proc
 async function boot(){
  const script="import app, threading, sys; s=app.server(sys.argv[1]); print('http://'+s.host+'/#'+s.token,flush=True); s.serve_forever()"
  proc=spawn(process.env.SKELLDIVE_DEV_PYTHON||'python3',['-u','-c',script,directory],{cwd:path.resolve(__dirname,'..')})
  return (await new Promise((res,rej)=>{proc.stdout.once('data',res);proc.once('error',rej);proc.once('exit',c=>rej(Error('Server stopped '+c)))})).toString().trim()
 }
 async function stop(){if(proc&&!proc.killed)await new Promise(resolve=>{proc.once('exit',resolve);proc.kill()})}
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN})
  const p=await browser.newPage({viewport:{width:390,height:870}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(await boot());await p.getByRole('button',{name:'Practice',exact:true}).click()
  await p.getByRole('button',{name:'Show coach hint'}).click()
  await p.getByText('Select the practice title').waitFor()
  await p.getByRole('button',{name:'Title',exact:true}).click()
  await p.getByText('Star the practice note').waitFor()
  await p.getByRole('button',{name:'Load example'}).click()
  await p.getByLabel('Template name').fill('Preview rehearsal')
  await p.getByRole('button',{name:'Save template'}).click()
  await p.getByText('Template saved locally.',{exact:false}).waitFor()
  await stop()
  await p.goto(await boot());await p.getByRole('button',{name:'Practice',exact:true}).click()
  await p.getByLabel('Saved templates').selectOption({label:'Preview rehearsal'})
  await p.getByRole('button',{name:'Load template',exact:true}).click()
  await p.getByRole('button',{name:'Prepare board run'}).click()
  await p.getByLabel('project',{exact:true}).fill('Skelly fixture')
  await p.getByRole('button',{name:'Run on board'}).click()
  await p.getByText('1 board check(s) passed. No desktop action taken.').waitFor()
  await p.getByText('Skelly fixture',{exact:true}).waitFor()
  const [record]=await fs.readdir(directory)
  const persisted=await fs.readFile(path.join(directory,record),'utf8')
  assert.match(persisted,/\{\{project\}\}/)
  assert.doesNotMatch(persisted,/Skelly fixture/)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  p.once('dialog',d=>d.accept())
  await p.getByRole('button',{name:'Delete template',exact:true}).click()
  await p.getByText('Template deleted.').waitFor()
  assert.deepEqual(await fs.readdir(directory),[])
  assert.deepEqual(errors,[])
  console.log('Chromium passed: mobile coach hints, local template save, restart, load, bind, simulate, delete; values not stored.')
 }finally{await browser?.close();await stop();await fs.rm(directory,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
