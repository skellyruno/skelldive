import http.server, sys, webbrowser, subprocess
from core import ROOT, Session, stream, threading, time, json, os, secrets, re
from diagnostics import local_model_inventory
from practice_library import PracticeLibrary, TemplateError

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def send(self, data, mime='application/json'):
        if not isinstance(data,bytes):
            data=json.dumps(data).encode()
        self.send_response(200)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'none'; img-src data:; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get('Host')!=self.server.host:
            return self.send_error(403)
        asset=self.server.assets.get(self.path)
        if asset is not None:
            return self.send(*asset)
        self.send_error(404)

    def do_POST(self):
        srv=self.server
        if (self.headers.get('Host')!=srv.host or self.headers.get('Origin')!='http://'+srv.host
            or self.headers.get('X-Dive')!=srv.token or self.path!='/api'):
            return self.send_error(403)
        try:
            self.connection.settimeout(8)
            n=int(self.headers['Content-Length'])
            if not 0<n<=65536:
                return self.send_error(400)
            data=json.loads(self.rfile.read(n))
            srv.last=time.monotonic()
            kind=data.get('kind','ask')
            if n>=24000 and kind!='templates-import':
                return self.send_error(400)
            if kind=='ping':
                return self.send({})
            if kind in ('templates-list','templates-save','templates-delete','templates-import'):
                try:
                    batch=None
                    if kind=='templates-import':
                        batch=srv.templates.import_reviewed(data.get('entries'))
                    if kind=='templates-save':
                        srv.templates.save(data.get('name'),data.get('source'))
                    elif kind=='templates-delete':
                        srv.templates.remove(data.get('id'))
                    return self.send({'items':srv.templates.list(), **({'batch':batch} if batch is not None else {})})
                except TemplateError as exc:
                    return self.send({'error':str(exc)})
                except OSError:
                    return self.send({'error':'Local template storage is unavailable.'})
            if kind=='quit':
                self.send({'text':'Session closed.'})
                return srv.shutdown()
            q=data.get('q','').strip()
            if len(q)>2000:
                raise ValueError()
            if kind=='cancel':
                return self.send(srv.session.cancel_review(data.get('confirm')))
            if kind=='guides':
                return self.send(srv.session.guides(q))
            if kind=='ask':
                return self.send(srv.session.ask(q,data.get('confirm'),data.get('snapshot')))
            if kind=='models':
                return self.send(local_model_inventory())
            model=data['model']
            if not re.fullmatch(r'[a-zA-Z0-9_.-][a-zA-Z0-9_.:/-]{0,95}',model) or 'cloud' in model.lower():
                return self.send({'text':'Enter an installed local model name.'})
            if kind in ('screen','voice','live','voice-live'):
                if sys.platform!='win32':
                    return self.send({'text':'Windows desktop required.'})
                with srv.worker_lock:
                    if srv.worker and srv.worker.poll() is None:
                        return self.send({'text':'Finish the open agent session first.'})
                    args=[str(ROOT/'agent.py'),'--model',model]
                    if 'voice' in kind:
                        args+=['--voice']
                    elif q:
                        args+=['--task='+q]
                    else:
                        raise ValueError()
                    if 'live' in kind:
                        args+=['--live']
                    exe=Path(sys.executable).with_name('python.exe')
                    srv.worker=subprocess.Popen([str(exe),*args],cwd=ROOT,creationflags=subprocess.CREATE_NEW_CONSOLE)
                return self.send({'text':'Agent opened in a separate console. Review there. Esc twice stops live input.'})
            if kind!='chat' or not q:
                raise ValueError()
            history=data.get('history',[])
            if not isinstance(history,list) or any(not isinstance(t,str) for t in history):
                raise ValueError()
            history=history[-4:]
            if len(history) % 2:
                history=history[1:]
            context='\n'.join(f'{"User" if i%2==0 else "Assistant"}: {t[:800]}' for i,t in enumerate(history))
            hits=srv.session.index.search(q)
            self.send_response(200)
            self.send_header('Content-Type','text/plain; charset=utf-8')
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            try:
                for chunk in stream(context+'\n'+q,hits,model):
                    self.wfile.write(chunk.encode())
                    self.wfile.flush()
            except Exception:
                self.wfile.write(b'\nLocal generation stopped. Check Ollama and the installed model.')
        except Exception:
            self.send({'text':'Could not complete request. Check the command, Windows permissions or local files.'})

from pathlib import Path

_SCRIPTS = frozenset('/'+name for name in (
    'ui.js','controls.js','shortcuts.js','studio.js','studio_worker.js','vst_report.js',
    'speech_boundary.js','speech_intent.js','practice.js','practice_verify.js',
    'practice_annotation.js','context_window.js','legacy_practice.js','image_privacy.js',
    'image_privacy_ui.js','text_privacy.js','unified_workflow.js'))


class WorkspaceAssets:
    def __init__(self):
        self.cache = {}
        self.lock = threading.Lock()

    def get(self, route):
        if route != '/' and route not in _SCRIPTS:
            return None
        with self.lock:
            if route not in self.cache:
                if route == '/':
                    page = (ROOT/'index.html').read_text('utf8')
                    emblem = (ROOT/'emblem.b64').read_text().strip()
                    page = page.replace('EMBLEM', emblem)
                    self.cache[route] = page.encode(), 'text/html'
                else:
                    self.cache[route] = (ROOT/route[1:]).read_bytes(), 'text/javascript'
            return self.cache[route]


def server(template_directory=None):
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
    srv.host='127.0.0.1:'+str(srv.server_port)
    srv.token=secrets.token_urlsafe(32)
    srv.last=time.monotonic()
    srv.session=Session()
    srv.templates=PracticeLibrary(template_directory)
    srv.assets=WorkspaceAssets()
    srv.worker=None
    srv.worker_lock=threading.Lock()
    return srv

def main():
    desktop = '--desktop' in sys.argv
    with server() as srv:
        url='http://'+srv.host+'/#'+srv.token
        def expire():
            while time.monotonic()-srv.last<180:
                time.sleep(15)
            srv.shutdown()
        def parent_lifetime():
            sys.stdin.buffer.read(1)
            srv.shutdown()
        threading.Thread(target=parent_lifetime if desktop else expire,daemon=True).start()
        if sys.stdout:
            print(url,flush=True)
        if not desktop and '--test' not in sys.argv and '--no-browser' not in sys.argv:
            if not webbrowser.open(url) and sys.platform=='win32':
                os.startfile(url)
        srv.serve_forever(poll_interval=.1 if desktop else .5)
if __name__=='__main__':
    main()
