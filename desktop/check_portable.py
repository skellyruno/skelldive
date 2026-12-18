"""Inspect a completed Windows ZIP without launching any binary."""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import zipfile


def check(path, revision):
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        if len(names) != len(set(n.casefold() for n in names)):
            raise ValueError("Duplicate Windows path")
        if archive.read("PREVIEW-BUILD.txt").decode().splitlines()[1] != "Source commit: " + revision:
            raise ValueError("Revision mismatch")
        required = {"SkellDive.exe", "resources/app/main.js", "resources/app/offline.js",
                    "runtime/python.exe", "runtime/python313.dll", "runtime/python313.zip",
                    "runtime/app.py", "runtime/index.html", "runtime/voice_capture.js",
                    "runtime/knowledge.md", "runtime/inspect.ps1", "runtime/InspectControls.exe", "resources/app/package.json"}
        pins = json.loads(archive.read("resources/app/engines.json"))
        for name in pins:
            if name not in ("whisper-cli.exe", "ggml-base-q5_1.bin"):
                required.add("engines/" + name)
            if name in ("whisper-cli.exe", "ggml-base-q5_1.bin", "msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"):
                required.add("engines/voice/" + name)
        if missing := required.difference(names):
            raise ValueError(sorted(missing))
        count = 0
        for name in names:
            if any(k in name.lower() for k in ("private-drafts", "skelldivedraft", "personal.md", ".env/", ".webm", ".wav", ".log")):
                raise ValueError("Check unexpected payload: " + name)
            with archive.open(name) as f:
                if name.startswith("engines/"):
                    if hashlib.file_digest(f, "sha256").hexdigest() != pins[Path(name).name]:
                        raise ValueError(name)
                    f.seek(0)
                if name.lower().endswith((".dll", ".pyd", ".exe", ".node")):
                    header = f.read(8192)
                    off = struct.unpack_from("<I", header, 60)[0]
                    if header[:2] != bytes.fromhex('4d5a') or header[off:off+6] != bytes.fromhex('504500006486'):
                        raise ValueError(name)
                    count += 1
        print(revision, len(names), "entries", count, "x64 PE files")
    with path.open("rb") as f:
        print(hashlib.file_digest(f, "sha256").hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("zip", type=Path)
    parser.add_argument("revision")
    args = parser.parse_args()
    check(args.zip, args.revision)
