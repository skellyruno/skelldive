import collections, ctypes, difflib, heapq, json, math, os, re, secrets, threading, time
from pathlib import Path
from functools import cached_property, lru_cache
from localdive.agent.targets import fold
from freefall.redact import redact

ROOT = Path(__file__).resolve().parent
KEYS = json.loads((ROOT/'shortcuts.json').read_text())
STOP = set('the how to is can i what and for in with do my a of skell tell me about'.split())

def tokens(s):
    # ASCII lower is identical to fold's per-character normalization here.
    normalized = s.lower() if s.isascii() else fold(s)
    return [w for w in re.findall(r'\w+', normalized) if w not in STOP]

class Index:
    def __init__(self, text):
        self.docs = []
        self.post = collections.defaultdict(list)
        log_weights = {}
        for chunk in re.split(r'(?m)^#+ ', text):
            if not chunk.strip():
                continue
            title, _, body = chunk.strip().partition('\n')
            title = title[:140]
            title_counts = collections.Counter(tokens(title))
            boosted_title = {term: n+6 for term, n in title_counts.items()}
            for start in range(0,max(len(body),1),1200):
                doc = title, body[start:start+1200]
                counts = boosted_title.copy()
                for term in tokens(doc[1]):
                    counts[term] = counts.get(term, 0) + 1
                i = len(self.docs)
                for term, n in counts.items():
                    weight = log_weights.get(n)
                    if weight is None:
                        log_weights[n] = weight = 1 + math.log(n)
                    self.post[term].append((i, weight))
                self.docs.append(doc)
        size = len(self.docs)
        for term, hits in self.post.items():
            weight = math.log1p(size / (1 + len(hits)))
            self.post[term] = tuple((i, tf * weight) for i, tf in hits)
        self._nearest = lru_cache(maxsize=128)(self._uncached_nearest)
        self._single = lru_cache(maxsize=128)(self._uncached_single)
        self._ranked = lru_cache(maxsize=128)(self._uncached_ranked)

    @cached_property
    def _alphabet(self):
        return {char for word in self.post for char in word}

    def _uncached_nearest(self, term):
        size = len(term)
        # For a missing term of length n, only an n+1 term that matches all n
        # characters can attain 2n/(2n+1). Enumerate these by hash lookup first.
        # SequenceMatcher still decides acceptance and the original lexical tie.
        if len(self._alphabet) <= 256:
            insertions = {candidate for split in range(size + 1) for char in self._alphabet
                          if (candidate := term[:split] + char + term[split:]) in self.post}
            ceiling = 2 * size / (2 * size + 1)
            exact = difflib.get_close_matches(term, insertions, 1, ceiling)
            if exact:
                return exact[0]
        low, high = (79 * size + 120) // 121, (121 * size) // 79
        eligible = (candidate for candidate in self.post if low <= len(candidate) <= high)
        return next(iter(difflib.get_close_matches(term, eligible, 1, .79)), term)

    def _uncached_single(self, term):
        return tuple(i for i, _ in heapq.nlargest(
            3, self.post.get(term, ()), key=lambda hit: hit[1]))

    def search(self, query):
        terms = dict.fromkeys(tokens(query))
        if len(terms) == 1:
            term = next(iter(terms))
            if term not in self.post and 5 <= len(term) <= 32 and term.startswith('sk'):
                term = self._nearest(term)
            return [self.docs[i] for i in self._single(term)] if term in self.post else []
        resolved = []
        for term in terms:
            if term not in self.post and 5 <= len(term) <= 32 and term.startswith('sk'):
                term = self._nearest(term)
            if term in self.post:
                resolved.append(term)
        if len(resolved) == 1:
            return [self.docs[i] for i in self._single(resolved[0])]
        # Keep order and multiplicity for floating-point sums and stable ties.
        # Cache only small keys made of indexed terms, never raw queries.
        rank = self._ranked if 2 <= len(resolved) <= 8 else self._uncached_ranked
        return [self.docs[i] for i in rank(tuple(resolved))]

    def _uncached_ranked(self, terms):
        scores = {}
        for term in terms:
            for i, weight in self.post[term]:
                scores[i] = scores.get(i, 0) + weight
        return tuple(heapq.nlargest(3, scores, key=scores.__getitem__))

def load():
    text = (ROOT/'knowledge.md').read_text('utf8')
    notes = ROOT/'personal.md'
    if notes.is_file():
        if notes.stat().st_size > 524288:
            raise ValueError('Notes too large')
        text += '\n# Personal notes\n'+redact(notes.read_text('utf-8-sig'))
    return Index(text)

APPS = {'notepad':'notepad.exe','calculator':'calc.exe'}


def window_item(user32, hwnd):
    from ctypes import wintypes as w
    handle = w.HWND(hwnd)
    title = ctypes.create_unicode_buffer(512)
    pid = w.DWORD()
    if (user32.IsWindowVisible(handle) and user32.GetWindowTextW(handle,title,len(title))
            and user32.GetWindowThreadProcessId(handle,ctypes.byref(pid))):
        return hwnd, pid.value, title.value
    return None


def window_is_current(item):
    return os.name == 'nt' and window_item(ctypes.WinDLL('user32'), item[0]) == item


def windows():
    if os.name != 'nt':
        return []
    from ctypes import wintypes as w
    u = ctypes.WinDLL('user32')
    result = []
    @ctypes.WINFUNCTYPE(w.BOOL,w.HWND,w.LPARAM)
    def visit(hwnd,_):
        item = window_item(u, hwnd)
        if item:
            result.append(item)
        return True
    u.EnumWindows(visit,0)
    return result

# Opensky app/windows-apps.js. Only known local installation locations qualify.
INSTALLS = {
    'edge': ('Microsoft/Edge/Application/msedge.exe',),
    'word': ('Microsoft Office/root/Office16/WINWORD.EXE', 'Microsoft Office/Office16/WINWORD.EXE'),
    'excel': ('Microsoft Office/root/Office16/EXCEL.EXE', 'Microsoft Office/Office16/EXCEL.EXE'),
    'vscode': ('Microsoft VS Code/Code.exe',),
}


def installed_app(name):
    if os.name != 'nt' or name not in INSTALLS:
        return None
    candidates = [(key, rel) for key in ('ProgramFiles', 'ProgramW6432', 'ProgramFiles(x86)')
                  for rel in INSTALLS[name]]
    if name == 'vscode':
        candidates.append(('LOCALAPPDATA', 'Programs/Microsoft VS Code/Code.exe'))
    for key, rel in candidates:
        root = Path(os.environ.get(key, ''))
        target = root / rel
        if not root.is_absolute() or len(root.drive) != 2 or '..' in root.parts:
            continue
        try:
            if target.is_file() and target.resolve(strict=True) == target:
                return target
        except (OSError, RuntimeError):
            continue
    return None


def execute(action):
    if os.name != 'nt':
        return 'Windows required. No action taken.'
    if isinstance(action,tuple):
        if not window_is_current(action):
            return 'Window changed. Refresh windows.'
        h = ctypes.c_void_p(action[0])
        u = ctypes.WinDLL('user32')
        if u.IsIconic(h):
            u.ShowWindowAsync(h,9)
        return 'Focus requested.' if u.SetForegroundWindow(h) else 'Windows denied focus.'
    if action in INSTALLS:
        import subprocess
        target = installed_app(action)
        if not target:
            return 'App unavailable. Check the installation and try again.'
        subprocess.Popen([str(target)], cwd=target.parent, stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return 'Requested '+action
    path = {'documents':Path.home()/'Documents','vst3':Path(os.environ['CommonProgramFiles'])/'VST3'}
    target = Path(os.environ['SystemRoot'])/'System32'/APPS[action] if action in APPS else path[action]
    os.startfile(str(target))
    return 'Requested '+action

class Session:
    def __init__(self):
        self._index = None
        self.index_cost = None
        self._index_lock = threading.Lock()
        self.lock = threading.Lock()
        self.pending = None
        self.snapshot = []
        self.snapshot_id = None
        self.until = 0

    @property
    def index(self):
        # Existing searches use the last complete snapshot while the next one
        # builds. Cold readers still serialize behind the first index creation.
        ready = self._index
        if ready is not None:
            return ready
        with self._index_lock:
            if self._index is None:
                start, cpu = time.perf_counter(), time.process_time()
                built = load()
                self.index_cost = {'wallMs': (time.perf_counter()-start)*1000,
                                   'cpuMs': (time.process_time()-cpu)*1000}
                self._index = built
            return self._index

    def reload_guides(self):
        with self._index_lock:
            self._index = load()
            return {"text": f"{len(self._index.docs)} sections indexed."}

    def cancel_review(self, token):
        with self.lock:
            if self.pending and isinstance(token, str) and self.pending[0] == token:
                self.pending = None
        return {'text':'Review cleared.'}

    def guides(self, q):
        """Only local documentation; never interprets guide text as a command."""
        if q.casefold() == "reload":
            return self.reload_guides()
        return {"hits": self.index.search(q), "text": "Local references"}

    def ask(self, q, confirm=None, snapshot_id=None):
        s = ' '.join(q.lower().split())
        inspection = re.fullmatch(r'inspect [1-9]\d{0,3}',s)
        if inspection and not confirm:
            with self.lock:
                now = time.monotonic()
                i = int(s[8:])-1
                if snapshot_id is not None and (snapshot_id != self.snapshot_id or now >= self.until):
                    return {'text':'Window list changed. Refresh windows first.'}
                self.pending = None
                if now >= self.until or i >= len(self.snapshot):
                    return {'text':'Refresh windows first.'}
                item = self.snapshot[i]
            # UI Automation providers can block. A separate request can still
            # cancel a pending review, refresh the list or search while we wait.
            result = inspect_window(item)
            if 'controls' in result:
                with self.lock:
                    if now < self.until and i < len(self.snapshot) and self.snapshot[i] == item:
                        result['snapshot'] = self.snapshot_id
            return result
        with self.lock:
            old = self.pending
            now = time.monotonic()
            if confirm:
                if not old or old[0]!=confirm or now>=old[1]:
                    return {'text':'Review expired. Ask again.'}
                self.pending = None
                return {'text':execute(old[2])}
            if snapshot_id is not None and (not isinstance(snapshot_id, str) or snapshot_id != self.snapshot_id or now >= self.until):
                return {'text':'Window list changed. Refresh windows first.'}
            self.pending = None
            if s in ('cancel','stop'):
                return {'text':'Review cleared.'}
            if s=='support report':
                from diagnostics import report
                return {'text':json.dumps(report(), indent=2, ensure_ascii=False), 'local_report':'support-metadata'}
            if s=='reload':
                return self.reload_guides()
            if s=='apps':
                found = [name for name in INSTALLS if installed_app(name)]
                return {'text':'Available commands · '+', '.join('open '+name for name in [*APPS, *found])}
            if s=='windows':
                self.snapshot = windows()
                self.until = now+60
                self.snapshot_id = secrets.token_urlsafe(16)
                labels = [redact(w[2]) for w in self.snapshot]
                return {'snapshot':self.snapshot_id, 'windows':labels,
                        'text':'\n'.join(f'{i}. {label}' for i,label in enumerate(labels,1)) or 'No visible Windows desktop.'}
            if s.startswith("practice "):
                return {'text':'Simulation only • 1000 × 1000\n'+'\n'.join(preview(x.strip()) for x in q[9:].split(';')[:12])}
            if s.startswith("locate "):
                from grounding import read_answer
                return {'text':'Model coordinates • preview only\n'+str(read_answer(q[7:]))}
            if s=="shortcuts":
                return {'text':'\n'.join(k+'   '+v.replace("primary","ctrl") for k,v in KEYS.items())}
            if s in KEYS:
                return {'text':'Windows shortcut • '+KEYS[s].replace('primary','ctrl').upper()}
            action = None
            if s.startswith('open ') and s[5:] in (*APPS,'documents','vst3'):
                action = s[5:]
            elif s.startswith('open ') and s[5:] in INSTALLS:
                if not installed_app(s[5:]):
                    return {'text':'App not found in a standard Windows installation.'}
                action = s[5:]
            elif re.fullmatch(r'focus [1-9]\d{0,3}',s):
                i = int(s[6:])-1
                if now>=self.until or i>=len(self.snapshot):
                    return {'text':'Run windows for a fresh numbered list.'}
                action = self.snapshot[i]
            if action:
                token = secrets.token_urlsafe(24)
                self.pending = token, min(now+20,self.until) if isinstance(action,tuple) else now+20,action
                return {'review':token,'text':'Switch to '+redact(action[2]) if isinstance(action,tuple) else 'Open '+action+' on this PC?'}
        return {'hits':self.index.search(q),'text':'Local references'}

def inspect_window(item):
    import subprocess
    if not window_is_current(item):
        return {'text':'Window changed. Refresh windows.'}
    shell = Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    try:
        inspector = ROOT/'InspectControls.exe'
        command = ([str(inspector)] if inspector.is_file() else
                   [str(shell),'-NoProfile','-NonInteractive','-File',str(ROOT/'inspect.ps1')])
        res = subprocess.run([*command,str(item[0]),str(item[1])],
            capture_output=True,timeout=15,creationflags=subprocess.CREATE_NO_WINDOW,check=True)
        if not window_is_current(item):
            return {'text':'Window changed during inspection. Refresh windows.'}
        labels = [json.loads(line) for line in res.stdout.decode('utf-8-sig').splitlines() if line.startswith('{')]
        for label in labels:
            label['name'] = redact(label['name'])
        return {'controls':labels,'text':'Accessible controls'}
    except subprocess.TimeoutExpired:
        return {'text':'The window’s accessibility provider did not respond. Try again.'}
    except (OSError, subprocess.CalledProcessError, ValueError, KeyError, TypeError):
        return {'text':'Windows could not provide accessible controls for this window. Check that it is open and accessible.'}

def preview(q):
    from freefall.instant import match,plan
    intent = match(q,platform='windows')
    if intent:
        return ' • '.join(plan(intent,1000,1000,(500,500)))
    from localdive.agent.commands import parse
    steps=parse(q) if len(q)<=350 else None
    return ' → '.join(str(step) for step in steps) if steps else 'No exact command match'
