"""Restore the entire supplied snapshot into a private, ignored source directory."""
from pathlib import Path
import hashlib,sys,zipfile,json

def restore(source,root):
    digest=lambda b:hashlib.sha256(b).hexdigest()
    if digest(source.read_bytes())!='e3c4a79b24aa277740614f194cf2fb01dc543a7da7335e712d0aa90e04269eaf':
        raise ValueError('Expected original skelldive.zip. Preserve newer snapshots separately.')
    root.mkdir(exist_ok=False)
    manifest={}
    with zipfile.ZipFile(source) as z:
        for entry in z.infolist():
            path=(root/entry.filename).resolve()
            if not path.is_relative_to(root.resolve()):
                raise ValueError(entry.filename)
            if entry.is_dir():
                path.mkdir(parents=True,exist_ok=True)
                continue
            path.parent.mkdir(parents=True,exist_ok=True)
            raw=z.read(entry)
            with path.open('xb') as out:
                out.write(raw)
            if digest(path.read_bytes())!=digest(raw):
                raise IOError(entry.filename)
            manifest[entry.filename]=digest(raw)
    (root/'SHA256.json').write_text(json.dumps(manifest,indent=2))
    print(len(manifest),'files verified')

if __name__=='__main__':
    restore(Path(sys.argv[1]),Path(__file__).resolve().parent/'private-drafts')
