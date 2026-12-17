const http = require('node:http')
const { spawn } = require('node:child_process')
const path = require('node:path')

function parseEndpoint(line) {
  const match = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/#([A-Za-z0-9_-]{43})$/.exec(line)
  if (!match || Number(match[1]) < 1 || Number(match[1]) > 65535) return null
  return {origin: 'http://127.0.0.1:' + Number(match[1]), token: match[2]}
}

function startBackend({runtime, python, onExit, timeout=10000}) {
  const child = spawn(python, ['-u', path.join(runtime, 'app.py'), '--no-browser'], {
    cwd:runtime, stdio:['ignore','pipe','ignore'], windowsHide:true
  })
  let ready=false
  const endpoint = new Promise((resolve,reject)=>{
    let output='', finished=false
    const timer=setTimeout(()=>fail('Local SkellDive service did not start.'),timeout)
    function fail(message){
      if(finished)return
      finished=true;clearTimeout(timer);child.kill();reject(new Error(message))
    }
    child.once('error',()=>fail('Embedded Python could not start. Extract the complete package first.'))
    child.once('exit',()=>{if(ready)onExit?.();else fail('Local SkellDive service stopped during startup.')})
    child.stdout.on('data',data=>{
      if(finished)return
      output+=data.toString('utf8')
      const nl=output.indexOf('\n')
      if(output.length>4096)return fail('Unexpected output from local SkellDive service.')
      if(nl<0)return
      const ep=parseEndpoint(output.slice(0,nl).trim())
      if(!ep)return fail('Local service did not report a valid loopback endpoint.')
      finished=true;ready=true;clearTimeout(timer);resolve(ep)
    })
  })
  return {endpoint,stop:()=>child.kill()}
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
module.exports={parseEndpoint,startBackend,localPost}
