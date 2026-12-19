"""Audit a portable Windows ZIP without extracting or launching it."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
import zipfile

try:
    from .package_windows import safe
except ImportError:
    from package_windows import safe

PIN_FILE = Path(__file__).with_name("engines.json")
VOICE_ONLY = {"whisper-cli.exe", "ggml-base-q5_1.bin"}
VOICE_SHARED = {"msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"}
REQUIRED = {"SkellDive.exe", "resources/app/main.js", "resources/app/offline.js",
            "runtime/python.exe", "runtime/python313.dll", "runtime/python313.zip",
            "runtime/app.py", "runtime/index.html", "runtime/voice_capture.js",
            "runtime/knowledge.md", "runtime/inspect.ps1", "runtime/InspectControls.exe",
            "resources/app/package.json"}


def engine_members(pins):
    members = {"engines/" + name: digest for name, digest in pins.items() if name not in VOICE_ONLY}
    members.update({"engines/voice/" + name: pins[name] for name in VOICE_ONLY | VOICE_SHARED})
    return members


def check(path, revision, expected_sha256=None):
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("Use the full source commit SHA")
    if expected_sha256 is not None and not re.fullmatch(r"[0-9a-f]{64}", expected_sha256):
        raise ValueError("Use a complete expected ZIP SHA-256")
    # Trust the reviewed checkout, not a pin manifest supplied by the candidate.
    pins = json.loads(PIN_FILE.read_text(encoding="utf-8"))
    engines = engine_members(pins)
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if expected_sha256 is not None and digest != expected_sha256:
            raise ValueError("ZIP SHA-256 mismatch")
        stream.seek(0)
        with zipfile.ZipFile(stream) as archive:
            seen = set()
            files = {}
            for info in archive.infolist():
                name = info.filename
                member = safe(info)
                key = str(member).casefold()
                if (name.rstrip("/") != str(member) or not member.parts
                        or any(p.endswith((" ", ".")) for p in member.parts)):
                    raise ValueError("Windows archive path is not canonical")
                if key in seen:
                    raise ValueError("Duplicate Windows path")
                seen.add(key)
                if any(k in key for k in ("private-drafts", "skelldivedraft", "personal.md", ".env/", ".webm", ".wav", ".log")):
                    raise ValueError("Archive contains an unexpected private or media payload")
                if not info.is_dir():
                    files[name] = info
            metadata = {"PREVIEW-BUILD.txt", "resources/app/engines.json"}
            if missing := (REQUIRED | engines.keys() | metadata).difference(files):
                raise ValueError(f"Missing package members: {sorted(missing)}")
            if {name for name in files if name.casefold().startswith("engines/")} != engines.keys():
                raise ValueError("Unexpected engine archive members")
            if any(files[name].file_size > 65536 for name in metadata):
                raise ValueError("Oversized package metadata")
            report = archive.read("PREVIEW-BUILD.txt").decode("utf-8").splitlines()
            if len(report) < 2 or report[1] != "Source commit: " + revision:
                raise ValueError("Revision mismatch")
            if json.loads(archive.read("resources/app/engines.json")) != pins:
                raise ValueError("Embedded engine pins differ from the checkout")
            count = 0
            for name, info in files.items():
                with archive.open(info) as source:
                    is_pe = name.lower().endswith((".dll", ".pyd", ".exe", ".node"))
                    header = source.read(8192) if is_pe else b""
                    if is_pe:
                        if len(header) < 64 or header[:2] != b"MZ":
                            raise ValueError(f"Not an x64 PE: {name}")
                        off = struct.unpack_from("<I", header, 60)[0]
                        if off < 64 or header[off:off+6] != b"PE\0\0\x64\x86":
                            raise ValueError(f"Not an x64 PE: {name}")
                        count += 1
                    engine_hash = hashlib.sha256(header) if name in engines else None
                    # Reading every entry through EOF checks the ZIP CRC, even for non-engines.
                    while block := source.read(1024 * 1024):
                        if engine_hash is not None:
                            engine_hash.update(block)
                    if engine_hash is not None and engine_hash.hexdigest() != engines[name]:
                        raise ValueError(f"Engine hash mismatch: {name}")
            return digest, len(files), count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", type=Path)
    parser.add_argument("revision")
    parser.add_argument("--sha256", help="Expected SHA-256 from the trusted build handoff")
    args = parser.parse_args()
    try:
        digest, members, binaries = check(args.zip, args.revision, args.sha256)
    except (OSError, ValueError, RuntimeError, zipfile.BadZipFile) as error:
        parser.exit(1, f"Archive verification failed: {error}\n")
    print(args.revision, members, "files", binaries, "x64 PE files")
    print(digest)
