const http = require('node:http')
const { spawn } = require('node:child_process')
const path = require('node:path')

function parseEndpoint(line) {
  const match = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/#([A-Za-z0-9_-]{43})$/.exec(line)
  if (!match || Number(match[1]) < 1 || Number(match[1]) > 65535) return null
  return {origin: 'http://127.0.0.1:' + Number(match[1]), token: match[2]}
}

// Opendive Draft 3's minimalChildEnv, scoped to the bundled Python service.
const commonEnv=['PATH','HOME','USER','LOGNAME','LANG','LANGUAGE','TZ','TMPDIR','TMP','TEMP']
const windowsEnv=['SystemRoot','SystemDrive','WINDIR','COMSPEC','PATHEXT','USERPROFILE',
  'HOMEDRIVE','HOMEPATH','APPDATA','LOCALAPPDATA','ProgramData','ProgramFiles',
  'ProgramFiles(x86)','CommonProgramFiles','CommonProgramFiles(x86)','ProgramW6432',
  'CommonProgramW6432','USERNAME','OS','PROCESSOR_ARCHITECTURE','PROCESSOR_ARCHITEW6432']
const unixEnv=['DISPLAY','WAYLAND_DISPLAY','XAUTHORITY','XDG_RUNTIME_DIR','XDG_DATA_HOME',
  'XDG_CONFIG_HOME','DBUS_SESSION_BUS_ADDRESS','AT_SPI_BUS_ADDRESS']
const locales=/^LC_(ALL|COLLATE|CTYPE|MESSAGES|MONETARY|NUMERIC|TIME|ADDRESS|IDENTIFICATION|MEASUREMENT|NAME|PAPER|TELEPHONE)$/

function backendEnvironment(source=process.env, platform=process.platform) {
  const windows=platform==='win32'
  const approved=new Map([...commonEnv,...(windows?windowsEnv:unixEnv)]
    .map(k=>[windows?k.toUpperCase():k,k]))
  const env=Object.create(null), keys=new Map()
  for(const k of Object.keys(source).sort()){
    const input=windows?k.toUpperCase():k
    const name=approved.get(input)||(locales.test(input)?input:null)
    if(!name||typeof source[k]!=='string')continue
    // Prefer canonical spelling if a synthetic Windows environment repeats a name.
    if(!keys.has(name)||k===name){env[name]=source[k];keys.set(name,k)}
  }
  return env
}

function startBackend({runtime, python, onExit, trace, timeout=10000}) {
  const started=performance.now()
  const child = spawn(python, ['-u', path.join(runtime, 'app.py'), '--desktop', ...(trace?['--bench-cost']:[])], {
    cwd:runtime, env:backendEnvironment(), stdio:['pipe','pipe','ignore'], windowsHide:true
  })
  if(trace)child.once('spawn',()=>{trace.spawnMs=performance.now()-started})
  let ready=false, closed=false
  const exited=new Promise(resolve=>child.once('close',()=>{closed=true;resolve()}))
  child.stdin.on('error',()=>{}) // Startup can fail before Python opens its end.
  const endpoint = new Promise((resolve,reject)=>{
    let output='', finished=false
    const timer=setTimeout(()=>fail('Local SkellDive service did not start.'),timeout)
    function fail(message){
      if(finished)return
      finished=true;clearTimeout(timer);child.kill();reject(new Error(message))
    }
    child.once('error',()=>fail('Embedded Python could not start. Extract the complete package first.'))
    child.once('exit',code=>{if(ready)onExit?.(code);else fail('Local SkellDive service stopped during startup.')})
    child.stdout.on('data',data=>{
      if(finished)return
      output+=data.toString('utf8')
      const nl=output.indexOf('\n')
      if(output.length>4096)return fail('Unexpected output from local SkellDive service.')
      if(nl<0)return
      const ep=parseEndpoint(output.slice(0,nl).trim())
      if(!ep)return fail('Local service did not report a valid loopback endpoint.')
      if(trace)trace.readyMs=performance.now()-started
      finished=true;ready=true;clearTimeout(timer);resolve(ep)
    })
  })
  return {endpoint,async stop(){
    if(closed)return
    const stopping=performance.now()
    child.stdin.end()
    const deadline=setTimeout(()=>child.kill(),1500)
    deadline.unref()
    try{await exited}finally{
      if(trace)trace.stopMs=performance.now()-stopping
      clearTimeout(deadline)
    }
  }}
}

function localPost(ep,data){
  return new Promise((resolve,reject)=>{
    const bytes=JSON.stringify(data)
    const req=http.request(ep.origin+'/api',{method:'POST',headers:{
      'Content-Type':'application/json','Content-Length':Buffer.byteLength(bytes),
      'Origin':ep.origin,'X-Dive':ep.token
    }},resp=>{
      if(resp.statusCode!==200){resp.resume();reject(new Error('Local service unavailable.'));return}
      let text=''
      resp.setEncoding('utf8')
      resp.on('data',part=>{
        if(text.length+part.length>524288){req.destroy(new Error('Reply too large.'));return}
        text+=part
      })
      resp.on('error',reject)
      resp.on('end',()=>{try{resolve(JSON.parse(text))}catch(e){reject(e)}})
    })
    req.setTimeout(10000,()=>req.destroy(new Error('Local service timeout.')))
    req.on('error',reject);req.end(bytes)
  })
}
module.exports={parseEndpoint,startBackend,localPost,backendEnvironment}
