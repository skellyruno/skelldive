"""Assemble a portable desktop preview from verified, local inputs.

The previous portable preview supplies only its embedded runtime directory.
Current reviewed files replace the corresponding first-party files.
"""
import argparse
import os
import tempfile
import json
import hashlib
from pathlib import Path, PurePosixPath
import stat
import struct
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
ELECTRON_SHA = "79952d052efe63056a11e868b1261585222a2bad42591d92ee90e7c0e10d1178"
DESKTOP_FILES = ("package.json", "main.js", "InspectControls.cs", "offline.js", "hotkey.js", "engines.json", "backend.js", "preload.js", "workspace-preload.js", "bar.html",
                 "bar.js", "bar.css", "bar-bounds.js", "bar-visibility.js", "tokens.css", "skell.css",
                 "draft-imports.json")
RUNTIME_FILES = ("app.py", "core.py", "index.html", "ui.js", "practice.js", "practice_verify.js",
                 "diagnostics.py", "practice_library.py", "practice_annotation.js", "context_window.js", "legacy_practice.js", "image_privacy.js", "image_privacy_ui.js", "text_privacy.js", "unified_workflow.js", "studio.js", "studio_worker.js", "vst_report.js", "speech_boundary.js", "speech_intent.js", "controls.js", "shortcuts.js", "shortcuts.json",
                 "emblem.b64", "knowledge.md", "agent.py", "grounding.py", "inspect.ps1", "voice_capture.js", "local_generation.py",
                 "local.toml", "winfocus.py", "windows-requirements.txt", "practice_syntax.json")
DOCS = ("README.md", "HANDOFF.md", "ROADMAP.md", "CONSOLIDATION.md", "DESKTOP.md", "IMPORT_PROGRESS.md", "STUDIO_QA.md", "DRAFT_COMPATIBILITY.md", "SCREENSHOT_PRIVACY.md", "UNIFIED_WORKFLOW.md")


def sha(p):
    with p.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def safe(info):
    p = PurePosixPath(info.filename)
    if (p.is_absolute() or ".." in p.parts or "\\" in info.filename
            or any(":" in part for part in p.parts)
            or stat.S_ISLNK(info.external_attr >> 16)):
        raise ValueError("Unsafe archive member")
    return p


def copy_entry(z, info, out, dest):
    if info.is_dir():
        return
    with z.open(info) as src, out.open(dest, "w", force_zip64=True) as target:
        while part := src.read(1024 * 1024):
            target.write(part)


def build_inspector(destination):
    framework = Path(os.environ["SystemRoot"])/"Microsoft.NET/Framework64/v4.0.30319"
    references = [framework/"WPF"/(name+".dll") for name in
                  ("UIAutomationClient","UIAutomationTypes","WindowsBase")]
    subprocess.run([str(framework/"csc.exe"), "/nologo", "/platform:x64", "/optimize+",
                    "/target:exe", "/out:"+str(destination), "/reference:System.Web.Extensions.dll",
                    *("/reference:"+str(p) for p in references), str(ROOT/"desktop/InspectControls.cs")],
                   check=True)


def assemble(args):
    if len(args.revision)!=40 or any(c not in "0123456789abcdef" for c in args.revision):
        raise SystemExit("Use the exact source commit SHA.")
    if sha(args.electron) != ELECTRON_SHA:
        raise SystemExit("Electron archive is not the pinned Windows x64 release.")
    if sha(args.runtime) != args.runtime_sha256:
        raise SystemExit("Embedded runtime input did not match its recorded SHA-256.")
    files = {"runtime/"+n: ROOT/n for n in RUNTIME_FILES}
    files.update({"resources/app/"+n: ROOT/"desktop"/n for n in DESKTOP_FILES})
    files.update({n:ROOT/n for n in DOCS})
    files.update({p.relative_to(ROOT).as_posix():p for p in (ROOT / "notices").glob("*.txt")})
    for module in ("freefall", "localdive"):
        for p in (ROOT / module).rglob("*"):
            if p.is_file() and not any(x == "__pycache__" or x.startswith(".") for x in p.relative_to(ROOT).parts):
                files["runtime/"+p.relative_to(ROOT).as_posix()] = p
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    if head != args.revision:
        raise SystemExit("The requested revision is not checked out.")
    paths = sorted({p.relative_to(ROOT).as_posix() for p in files.values()})
    tracked = subprocess.check_output(["git", "ls-files", "-z", "--", *paths], cwd=ROOT)
    if set(tracked.decode().rstrip("\0").split("\0")) != set(paths):
        raise SystemExit("The package includes files outside the tracked source revision.")
    if subprocess.run(["git", "diff", "--quiet", "HEAD", "--", *paths], cwd=ROOT).returncode:
        raise SystemExit("Packaged source files contain uncommitted changes.")
    pins = json.loads((ROOT/'desktop/engines.json').read_text())
    for name, digest in pins.items():
        if Path(name).name != name or sha(args.engines/name) != digest:
            raise SystemExit(f"Unexpected engine input {name}")
    report = (
      f"SkellDive desktop preview\nSource commit: {args.revision}\n"
      f"Electron 45.8.1 official Windows x64 archive SHA-256: {ELECTRON_SHA}\n"
      f"Portable runtime input SHA-256: {args.runtime_sha256}\n"
      "Run SkellDive.exe from the extracted folder. No system browser is used by default.\n"
      "Unsigned SkellDive preview. See the repository's Windows benchmark and smoke-test evidence for host qualification.\n"
    )
    with zipfile.ZipFile(args.electron) as electron, zipfile.ZipFile(args.runtime) as old, \
         zipfile.ZipFile(args.output, "x", zipfile.ZIP_DEFLATED, compresslevel=5) as out:
        with tempfile.TemporaryDirectory() as tmp:
            inspector = Path(tmp)/"InspectControls.exe"
            build_inspector(inspector)
            out.write(inspector, "runtime/InspectControls.exe")
        written=set(files)|{"PREVIEW-BUILD.txt","runtime/InspectControls.exe"}
        for archive in (electron, old):
            for entry in archive.infolist():
                p=safe(entry)
                if entry.is_dir():
                    continue
                if archive is old:
                    if not p.parts or p.parts[0] != "runtime" or p.as_posix() in files:
                        continue
                    if any(x in p.parts for x in ("personal.md","private-drafts",".env")):
                        raise ValueError("Private input found in runtime")
                    if p.name.startswith(("libportaudio32bit", "libportaudioarm64")) and p.suffix == ".dll":
                        continue
                    if "__pycache__" in p.parts or p.suffix == ".pyc":
                        continue
                    if len(p.parts)>1 and p.parts[1] in ("freefall", "localdive"):
                        continue
                dest="SkellDive.exe" if archive is electron and p.as_posix()=="electron.exe" else p.as_posix()
                if dest in written:
                    raise ValueError(f"Duplicate distributable member: {dest}")
                written.add(dest)
                copy_entry(archive,entry,out,dest)
        for name,p in files.items():
            out.write(p,name)
        for name in pins:
            if name not in ("whisper-cli.exe", "ggml-base-q5_1.bin"):
                out.write(args.engines/name, "engines/"+name, compress_type=zipfile.ZIP_STORED)
            if name in ("whisper-cli.exe", "ggml-base-q5_1.bin", "msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"):
                out.write(args.engines/name, "engines/voice/"+name, compress_type=zipfile.ZIP_STORED)
        out.writestr("PREVIEW-BUILD.txt",report)
    with zipfile.ZipFile(args.output) as z:
        for member in z.namelist():
            if member.startswith("engines/"):
                with z.open(member) as f:
                    assert hashlib.file_digest(f, "sha256").hexdigest() == pins[Path(member).name]
        assert z.testzip() is None
        assert len(z.namelist())==len(set(z.namelist()))
        assert all(z.read(name)==p.read_bytes() for name,p in files.items())
        with z.open("SkellDive.exe") as f:
            header=f.read(4096)
        off=struct.unpack_from("<I",header,60)[0]
        assert header[:2]==b"MZ" and header[off:off+4]==b"PE\0\0"
        assert struct.unpack_from("<H",header,off+4)[0]==0x8664
        assert "runtime/python.exe" in z.namelist()
    print(sha(args.output),args.output)


if __name__=="__main__":
    p=argparse.ArgumentParser()
    for key in ("electron","runtime","output","engines"):
        p.add_argument("--"+key,required=True,type=Path)
    p.add_argument("--runtime-sha256",required=True)
    p.add_argument("--revision",required=True)
    assemble(p.parse_args())
