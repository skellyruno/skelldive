import hashlib
import json
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from desktop import check_portable as audit


class PortableAuditTests(unittest.TestCase):
    revision = "f" * 40

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.archive = self.root / "Preview.zip"
        self.pe = bytearray(72)
        self.pe[:2] = b"MZ"
        struct.pack_into("<I", self.pe, 60, 64)
        self.pe[64:70] = b"PE\0\0\x64\x86"
        self.pe = bytes(self.pe)
        self.engine_data = {name: self.pe if name.endswith((".dll", ".exe")) else b"model fixture"
                            for name in audit.VOICE_ONLY | audit.VOICE_SHARED | {"chat.gguf"}}
        self.pins = {name: hashlib.sha256(data).hexdigest() for name, data in self.engine_data.items()}
        pins_file = self.root / "engines.json"
        pins_file.write_text(json.dumps(self.pins))
        patcher = patch.object(audit, "PIN_FILE", pins_file)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.members = {name: self.pe if name.endswith((".dll", ".exe")) else b"fixture"
                        for name in audit.REQUIRED}
        for member in audit.engine_members(self.pins):
            self.members[member] = self.engine_data[Path(member).name]
        self.members["PREVIEW-BUILD.txt"] = ("Preview\nSource commit: " + self.revision).encode()
        self.members["resources/app/engines.json"] = json.dumps(self.pins).encode()
        self.members["README.md"] = b"NON_ENGINE_CRC_FIXTURE"

    def write_archive(self):
        with zipfile.ZipFile(self.archive, "w") as z:
            for name, data in self.members.items():
                z.writestr(name, data)
        return hashlib.sha256(self.archive.read_bytes()).hexdigest()

    def test_complete_archive_and_external_digest(self):
        digest = self.write_archive()
        result = audit.check(self.archive, self.revision, digest)
        self.assertEqual(result, (digest, len(self.members), 11))
        with self.assertRaisesRegex(ValueError, "SHA-256 mismatch"):
            audit.check(self.archive, self.revision, "1" * 64)

    def test_engine_and_changed_manifest_do_not_validate_each_other(self):
        self.members["engines/chat.gguf"] = b"changed model"
        forged = {**self.pins, "chat.gguf": hashlib.sha256(b"changed model").hexdigest()}
        self.members["resources/app/engines.json"] = json.dumps(forged).encode()
        self.write_archive()
        with self.assertRaisesRegex(ValueError, "Embedded engine pins"):
            audit.check(self.archive, self.revision)

    def test_engine_bytes_follow_reviewed_manifest(self):
        self.members["engines/voice/ggml-base-q5_1.bin"] = b"changed model"
        self.write_archive()
        with self.assertRaisesRegex(ValueError, "Engine hash mismatch"):
            audit.check(self.archive, self.revision)

    def test_non_engine_crc_is_checked(self):
        self.write_archive()
        self.archive.write_bytes(self.archive.read_bytes().replace(b"NON_ENGINE_CRC_FIXTURE", b"NON_ENGINE_CRC_FIXTURX"))
        with self.assertRaisesRegex(zipfile.BadZipFile, "Bad CRC"):
            audit.check(self.archive, self.revision)

    def test_noncanonical_and_duplicate_members(self):
        for name in ("runtime//fixture", "runtime/../fixture", "runtime/item.", "RUNTIME/PYTHON.EXE"):
            with self.subTest(name=name):
                self.members[name] = b"wrong"
                self.write_archive()
                with self.assertRaises(ValueError):
                    audit.check(self.archive, self.revision)
                del self.members[name]

    def test_required_copy_and_x64_structure(self):
        name = "engines/voice/msvcp140.dll"
        saved = self.members.pop(name)
        self.write_archive()
        with self.assertRaisesRegex(ValueError, "Missing package members"):
            audit.check(self.archive, self.revision)
        self.members[name] = saved
        self.members["SkellDive.exe"] = b"MZ"
        self.write_archive()
        with self.assertRaisesRegex(ValueError, "Not an x64 PE"):
            audit.check(self.archive, self.revision)
