"""Stage the published, hash-pinned inputs for SkellDive's Windows packager.

Explicit developer command only. It neither installs nor launches anything.
The locally built Whisper binary is never downloaded by this command.
A known prior portable ZIP or exact local executable remains an offline recovery route.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import tempfile
from urllib.request import urlopen
from zipfile import BadZipFile, ZipFile

PINS = Path(__file__).with_name("engines.json")
LLAMA = "https://github.com/ggml-org/llama.cpp/releases/download/b13415/llama-b13415-bin-win-cpu-x64.zip"
CRT = ("https://download.visualstudio.microsoft.com/download/pr/3984a6ef-2ffc-4c07-962e-bf9e9b862819/"
       "24a1c8dba0376d9b008ac2ba430d13c06664fc6f163511fd7866485030e289af/"
       "Microsoft.VC.14.51.CRT.Redist.X64.base.vsix")
CRT_PREFIX = "Contents/VC/Redist/MSVC/14.51.36231/x64/Microsoft.VC145.CRT/"
CRT_FILES = ("msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll", "vcruntime140_threads.dll")
LOCAL_ONLY = {"whisper-cli.exe"}
LLAMA_LICENSE = "https://raw.githubusercontent.com/ggml-org/llama.cpp/b13415/LICENSE"
SINGLES = {
    "chat.gguf": "https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/Qwen3-0.6B-Q8_0.gguf",
    "ggml-base-q5_1.bin": "https://huggingface.co/ggerganov/whisper.cpp/resolve/0b364b566045a405be7225ee1e415a073e04da77/ggml-base-q5_1.bin",
    "Qwen-LICENSE.txt": "https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/LICENSE",
    "llama-LICENSE.txt": LLAMA_LICENSE,
    "ggml-LICENSE.txt": LLAMA_LICENSE,
    "Whisper-LICENSE.txt": "https://raw.githubusercontent.com/openai/whisper/6e3be77e1a105e59086e3e21ff5f609fd6fa89a5/LICENSE",
}


def installed(dest, expected):
    if dest.is_symlink() or (dest.exists() and not dest.is_file()):
        raise ValueError(f"{dest.name}: target is not a regular file")
    if not dest.exists():
        return False
    with dest.open("rb") as handle:
        if hashlib.file_digest(handle, "sha256").hexdigest() != expected:
            raise ValueError(f"{dest.name}: existing file does not match its pin; leaving it unchanged")
    return True


def bounded_copy(src, target, limit):
    count = 0
    digest = hashlib.sha256()
    while chunk := src.read(1024 * 1024):
        count += len(chunk)
        if count > limit:
            raise ValueError("Input exceeded its expected size bound")
        target.write(chunk)
        digest.update(chunk)
    return digest.hexdigest()


def save(src, dest, expected, limit):
    # Only the verified bytes become visible at the requested cache location.
    with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as target:
        tmp = Path(target.name)
        try:
            digest = bounded_copy(src, target, limit)
            target.close()
            if digest != expected:
                raise ValueError(f"{dest.name}: staged bytes do not match the pin")
            # Link rather than replace so a concurrent cache writer cannot be overwritten.
            dest.hardlink_to(tmp)
        finally:
            tmp.unlink(missing_ok=True)


def download(url, dest, expected):
    if installed(dest, expected):
        return
    print(f"Fetching {dest.name}", flush=True)
    with urlopen(url, timeout=60) as response:
        if not response.url.startswith("https://"):
            raise ValueError("Insecure download redirect")
        save(response, dest, expected, 750 * 1024**2)


def stage_archive(path, entries, dest, pins):
    with ZipFile(path) as archive:
        members = {}
        for member in archive.infolist():
            key = member.filename if entries else PurePosixPath(member.filename).name
            target = entries.get(key) if entries else key
            if target not in pins or member.is_dir():
                continue
            if target in members:
                raise ValueError(f"{target}: ambiguous archive member")
            members[target] = member
        if set(members) != set(pins):
            raise ValueError(f"{Path(path.name).name}: pinned archive entries missing")
        for name, member in members.items():
            if not installed(dest / name, pins[name]):
                with archive.open(member) as handle:
                    save(handle, dest / name, pins[name], 96 * 1024**2)


def recover_voice(bundle, bundle_sha256, dest):
    names = {"engines/voice/whisper-cli.exe": "whisper-cli.exe",
             "engines/Whisper-LICENSE.txt": "Whisper-LICENSE.txt"}
    pins = json.loads(PINS.read_text(encoding="utf-8"))
    expected = {name: pins[name] for name in names.values()}
    with bundle.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != bundle_sha256:
            raise ValueError("Portable ZIP SHA-256 does not match the known archive")
        source.seek(0)
        dest.mkdir(parents=True, exist_ok=True)
        present = {name for name, digest in expected.items() if installed(dest / name, digest)}
        # Check both members before publishing either. Ignore all unrelated ZIP paths.
        with tempfile.TemporaryDirectory(prefix=".skell-voice-", dir=dest) as staging:
            stage_archive(source, names, Path(staging), expected)
            for name in sorted(expected.keys() - present):
                (dest / name).hardlink_to(Path(staging) / name)
    print("Verified both pinned Whisper inputs; no engine launched and no ZIP assembled.")


def recover_voice_exe(source, dest):
    pins = json.loads(PINS.read_text(encoding="utf-8"))
    name = "whisper-cli.exe"
    notice = "Whisper-LICENSE.txt"
    if not installed(dest / notice, pins[notice]):
        raise ValueError("Stage the pinned Whisper license first")
    target = dest / name
    if not installed(target, pins[name]):
        if source.is_symlink() or not source.is_file():
            raise ValueError("Choose a regular local Whisper executable file")
        with source.open("rb") as handle:
            save(handle, target, pins[name], 96 * 1024**2)
    print("Verified both pinned Whisper inputs; no engine launched and no ZIP assembled.")


def stage(dest):
    pins = json.loads(PINS.read_text(encoding="utf-8"))
    if any(PurePosixPath(n).name != n or n in ("", ".", "..") or ":" in n or "\\" in n for n in pins):
        raise ValueError("Invalid engine name in pin manifest")
    dest.mkdir(parents=True, exist_ok=True)
    required = set(pins) - LOCAL_ONLY
    missing = {n for n in required if not installed(dest / n, pins[n])}
    if missing:
        for name, url in SINGLES.items():
            download(url, dest / name, pins[name])
        llama_names = required - set(SINGLES) - set(CRT_FILES)
        with tempfile.TemporaryDirectory(prefix="skelldive-public-") as work:
            work = Path(work)
            if missing & llama_names:
                llama_zip = work / "llama-b13415.zip"
                download(LLAMA, llama_zip, "88b4712f3c17cd609aa3da6d4a6e64dbf5e6feeb99fd37c801e082d7b1574bab")
                stage_archive(llama_zip, None, dest, {n: pins[n] for n in llama_names})
            if missing & set(CRT_FILES):
                crt_zip = work / "vc145-x64.vsix"
                download(CRT, crt_zip, "24a1c8dba0376d9b008ac2ba430d13c06664fc6f163511fd7866485030e289af")
                stage_archive(crt_zip, {CRT_PREFIX + n: n for n in CRT_FILES}, dest, {n: pins[n] for n in CRT_FILES})
    verified = {n for n, digest in pins.items() if installed(dest / n, digest)}
    print(f"Verified {len(verified)}/{len(pins)} engine inputs; no package or model launched.")
    for name in sorted(set(pins) - verified):
        print(f"Still required from matching local build: {name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engines", required=True, type=Path)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--voice-bundle", type=Path, help="Known prior portable ZIP; disables downloads")
    source.add_argument("--voice-exe", type=Path, help="Exact local Whisper executable; disables downloads")
    parser.add_argument("--voice-bundle-sha256", help="Previously recorded SHA-256, not a newly computed candidate hash")
    options = parser.parse_args()
    if bool(options.voice_bundle) != bool(options.voice_bundle_sha256):
        parser.error("Provide both --voice-bundle and --voice-bundle-sha256")
    try:
        if options.voice_bundle:
            recover_voice(options.voice_bundle, options.voice_bundle_sha256, options.engines)
        elif options.voice_exe:
            recover_voice_exe(options.voice_exe, options.engines)
        else:
            stage(options.engines)
    except (OSError, ValueError, BadZipFile) as exc:
        parser.exit(1, f"{exc}\n")
