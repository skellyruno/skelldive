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
                 "bar.js", "bar-voice.js", "bar.css", "bar-bounds.js", "bar-visibility.js", "tokens.css", "skell.css",
                 "draft-imports.json")
RUNTIME_FILES = ("app.py", "core.py", "index.html", "ui.js", "practice.js", "practice_verify.js",
                 "diagnostics.py", "practice_library.py", "practice_annotation.js", "context_window.js", "legacy_practice.js", "image_privacy.js", "image_privacy_ui.js", "text_privacy.js", "unified_workflow.js", "studio.js", "studio_worker.js", "vst_report.js", "speech_boundary.js", "speech_intent.js", "controls.js", "shortcuts.js", "shortcuts.json",
                 "emblem.b64", "knowledge.md", "agent.py", "grounding.py", "inspect.ps1", "voice_capture.js", "local_generation.py",
                 "local.toml", "winfocus.py", "windows-requirements.txt", "practice_syntax.json")
DOCS = ("README.md", "HANDOFF.md", "ROADMAP.md", "CONSOLIDATION.md", "DESKTOP.md", "IMPORT_PROGRESS.md", "STUDIO_QA.md", "DRAFT_COMPATIBILITY.md", "SCREENSHOT_PRIVACY.md", "UNIFIED_WORKFLOW.md")


VOICE_ONLY = {"whisper-cli.exe", "ggml-base-q5_1.bin"}
VOICE_SHARED = {"msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"}


def engine_layout(pins):
    layout = {}
    for name in pins:
        if name not in VOICE_ONLY:
            layout["engines/" + name] = name
        if name in VOICE_ONLY or name in VOICE_SHARED:
            layout["engines/voice/" + name] = name
    return layout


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
    system_root = os.environ.get("SystemRoot")
    if os.name != "nt" or not system_root:
        raise SystemExit("Assembly needs Windows with .NET Framework 4.x to compile InspectControls.exe. Use --check-inputs on other hosts.")
    framework = Path(system_root)/"Microsoft.NET/Framework64/v4.0.30319"
    references = [framework/"WPF"/(name+".dll") for name in
                  ("UIAutomationClient","UIAutomationTypes","WindowsBase")]
    compiler = framework/"csc.exe"
    if not compiler.is_file() or not all(p.is_file() for p in references):
        raise SystemExit("The Windows x64 .NET Framework compiler or UI Automation references are missing. No ZIP was published.")
    subprocess.run([str(compiler), "/nologo", "/platform:x64", "/optimize+",
                    "/target:exe", "/out:"+str(destination), "/reference:System.Web.Extensions.dll",
                    *("/reference:"+str(p) for p in references), str(ROOT/"desktop/InspectControls.cs")],
                   check=True, timeout=90)


def input_preflight(args, pins):
    """Check all known input hashes without assembling anything."""
    results = {}
    def record(label, source, expected):
        if (not isinstance(expected, str) or len(expected) != 64
                or any(c not in "0123456789abcdef" for c in expected)):
            results[label] = "invalid SHA-256 pin"
            return
        try:
            if not source.is_file():
                results[label] = "missing or not a file"
            else:
                results[label] = "verified" if sha(source) == expected else "SHA-256 mismatch"
        except OSError:
            results[label] = "unreadable"
    record("Electron archive", args.electron, ELECTRON_SHA)
    record("Python runtime archive", args.runtime, args.runtime_sha256)
    for name, digest in sorted(pins.items()):
        label = "Engine: " + name
        if Path(name).name != name or name in ("", ".", "..") or "\\" in name or ":" in name:
            results[label] = "invalid pinned filename"
        else:
            record(label, args.engines / name, digest)
    return results


def validate_inputs(args, *, show_all=False):
    pins = json.loads((ROOT/'desktop/engines.json').read_text())
    results = input_preflight(args, pins)
    for label, status in results.items():
        if show_all or status != "verified":
            print(f"{label}: {status}")
    if any(status != "verified" for status in results.values()):
        raise SystemExit("Pinned input check failed. No archive was written.")
    return pins


def assemble(args):
    """Publish only a complete, verified ZIP; never replace an existing file."""
    output = args.output
    if output.exists() or output.is_symlink():
        raise FileExistsError(f"Output already exists: {output}")
    with tempfile.TemporaryDirectory(prefix=".skelldive-build-", dir=output.parent) as work:
        candidate = Path(work)/"candidate.zip"
        _assemble(args, candidate)
        digest = sha(candidate)
        if os.name == "nt":
            # On Windows rename fails if the destination exists, unlike POSIX rename.
            candidate.rename(output)
        else:
            output.hardlink_to(candidate)
    print(digest, output)


def _assemble(args, candidate):
    if len(args.revision)!=40 or any(c not in "0123456789abcdef" for c in args.revision):
        raise SystemExit("Use the exact source commit SHA.")
    pins = validate_inputs(args)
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
    report = (
      f"SkellDive desktop preview\nSource commit: {args.revision}\n"
      f"Electron 45.8.1 official Windows x64 archive SHA-256: {ELECTRON_SHA}\n"
      f"Portable runtime input SHA-256: {args.runtime_sha256}\n"
      "Run SkellDive.exe from the extracted folder. No system browser is used by default.\n"
      "Unsigned SkellDive preview. See the repository's Windows benchmark and smoke-test evidence for host qualification.\n"
    )
    with zipfile.ZipFile(args.electron) as electron, zipfile.ZipFile(args.runtime) as old, \
         zipfile.ZipFile(candidate, "x", zipfile.ZIP_DEFLATED, compresslevel=5) as out:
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
        for member, name in engine_layout(pins).items():
            out.write(args.engines/name, member, compress_type=zipfile.ZIP_STORED)
        out.writestr("PREVIEW-BUILD.txt",report)
    verify_candidate(candidate, files, pins)


def verify_candidate(candidate, files, pins):
    layout = engine_layout(pins)
    with zipfile.ZipFile(candidate) as z:
        entries = z.infolist()
        names = {entry.filename for entry in entries}
        if len(names) != len(entries):
            raise ValueError("Packaged archive contains duplicate members")
        if {name for name in names if name.casefold().startswith("engines/")} != layout.keys():
            raise ValueError("Packaged archive has missing or unexpected engine members")
        # Reading a member once through EOF checks its CRC. Hash models during
        # that same read instead of scanning hundreds of MiB a second time.
        for entry in entries:
            member = entry.filename
            try:
                with z.open(entry) as source:
                    if member in layout:
                        if hashlib.file_digest(source, "sha256").hexdigest() != pins[layout[member]]:
                            raise ValueError(f"Packaged engine does not match its pin: {member}")
                    else:
                        while source.read(1024 * 1024):
                            pass
            except zipfile.BadZipFile as exc:
                raise ValueError(f"Packaged archive failed its CRC check: {member}") from exc
        for name, path in files.items():
            if z.read(name) != path.read_bytes():
                raise ValueError(f"Packaged source differs from the checkout: {name}")
        with z.open("SkellDive.exe") as f:
            header=f.read(4096)
        if len(header) < 64 or header[:2] != b"MZ":
            raise ValueError("Invalid Windows launcher header")
        off = struct.unpack_from("<I", header, 60)[0]
        if off < 64 or off + 6 > len(header) or header[off:off + 4] != b"PE\0\0":
            raise ValueError("Invalid Windows launcher PE signature")
        if struct.unpack_from("<H", header, off + 4)[0] != 0x8664:
            raise ValueError("Windows launcher is not x64")
        if "runtime/python.exe" not in names:
            raise ValueError("Packaged Python launcher is missing")


if __name__=="__main__":
    p=argparse.ArgumentParser()
    for key in ("electron","runtime","engines"):
        p.add_argument("--"+key,required=True,type=Path)
    p.add_argument("--output",type=Path)
    p.add_argument("--runtime-sha256",required=True)
    p.add_argument("--revision")
    p.add_argument("--check-inputs",action="store_true",help="Check local input hashes without assembling a ZIP.")
    args=p.parse_args()
    if args.check_inputs:
        validate_inputs(args,show_all=True)
        print("Pinned inputs match. No package was assembled or run.")
    elif not args.output or not args.revision:
        p.error("assembly requires --output and --revision")
    else:
        assemble(args)
