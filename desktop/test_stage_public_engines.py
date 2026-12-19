import hashlib
import io
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from desktop.stage_public_engines import save, installed, stage_archive


class StagePublicEnginesTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.payload = b"test payload"
        self.digest = hashlib.sha256(self.payload).hexdigest()

    def test_verified_and_cached(self):
        p = self.root / "asset"
        save(io.BytesIO(self.payload), p, self.digest, 100)
        self.assertTrue(installed(p, self.digest))
        self.assertEqual(p.read_bytes(), self.payload)

    def test_mismatches_never_stage_or_overwrite(self):
        p = self.root / "asset"
        with self.assertRaisesRegex(ValueError, "do not match"):
            save(io.BytesIO(b"wrong"), p, self.digest, 100)
        self.assertEqual(list(self.root.iterdir()), [])
        p.write_bytes(b"previous content")
        with self.assertRaisesRegex(ValueError, "leaving it unchanged"):
            installed(p, self.digest)
        with self.assertRaises(FileExistsError):
            save(io.BytesIO(self.payload), p, self.digest, 100)
        self.assertEqual(p.read_bytes(), b"previous content")
        self.assertEqual(list(self.root.iterdir()), [p])

    def test_archive_only_stages_expected_members(self):
        archive = self.root / "vendor.zip"
        with ZipFile(archive, "w") as z:
            z.writestr("vendor/x64/file.dll", self.payload)
            z.writestr("../unexpected.dll", b"ignored")
        stage_archive(archive, {"vendor/x64/file.dll": "file.dll"}, self.root, {"file.dll": self.digest})
        self.assertEqual((self.root / "file.dll").read_bytes(), self.payload)
        self.assertFalse((self.root / "unexpected.dll").exists())

    def test_ambiguous_archive_member_is_rejected(self):
        archive = self.root / "vendor.zip"
        with ZipFile(archive, "w") as z:
            z.writestr("first/file.dll", self.payload)
            z.writestr("second/file.dll", self.payload)
        with self.assertRaisesRegex(ValueError, "ambiguous"):
            stage_archive(archive, None, self.root, {"file.dll": self.digest})
        self.assertFalse((self.root / "file.dll").exists())

    def test_recover_voice_checks_archive_and_both_members_before_staging(self):
        import json
        from unittest.mock import patch
        from desktop.stage_public_engines import recover_voice
        archive = self.root / "old.zip"
        pins = self.root / "pins.json"
        dest = self.root / "engine-cache"
        names = {"engines/voice/whisper-cli.exe": b"stub exe",
                 "engines/Whisper-LICENSE.txt": b"stub notice"}
        pins.write_text(json.dumps({Path(k).name: hashlib.sha256(v).hexdigest()
                                    for k, v in names.items()}), encoding="utf-8")

        def bundle(notice_matches):
            with ZipFile(archive, "w") as z:
                for name, value in names.items():
                    z.writestr(name, value if notice_matches or name.endswith(".exe") else b"wrong notice")
                z.writestr("../unrelated.txt", b"ignored")
            return hashlib.sha256(archive.read_bytes()).hexdigest()

        with patch("desktop.stage_public_engines.PINS", pins):
            wrong_bytes = bundle(False)
            with self.assertRaisesRegex(ValueError, "ZIP SHA-256"):
                recover_voice(archive, "0" * 64, dest)
            self.assertFalse(dest.exists())
            with self.assertRaisesRegex(ValueError, "do not match the pin"):
                recover_voice(archive, wrong_bytes, dest)
            self.assertEqual(list(dest.iterdir()), [])
            digest = bundle(True)
            recover_voice(archive, digest, dest)
            recover_voice(archive, digest, dest)
            self.assertEqual({p.name:p.read_bytes() for p in dest.iterdir()},
                             {Path(k).name:v for k,v in names.items()})
            notice = dest / "Whisper-LICENSE.txt"
            notice.write_bytes(b"do not replace")
            with self.assertRaisesRegex(ValueError, "leaving it unchanged"):
                recover_voice(archive, digest, dest)
            self.assertEqual(notice.read_bytes(), b"do not replace")

    def test_single_voice_exe_requires_notice_and_hash_without_overwriting(self):
        import json
        from unittest.mock import patch
        from desktop.stage_public_engines import recover_voice_exe
        dest = self.root / "cache"
        dest.mkdir()
        source = self.root / "old-exe"
        pins = self.root / "pins.json"
        pins.write_text(json.dumps({"whisper-cli.exe": self.digest,
                                    "Whisper-LICENSE.txt": self.digest}), encoding="utf-8")
        with patch("desktop.stage_public_engines.PINS", pins):
            with self.assertRaisesRegex(ValueError, "license first"):
                recover_voice_exe(source, dest)
            (dest / "Whisper-LICENSE.txt").write_bytes(self.payload)
            source.write_bytes(b"wrong")
            with self.assertRaisesRegex(ValueError, "do not match"):
                recover_voice_exe(source, dest)
            self.assertFalse((dest / "whisper-cli.exe").exists())
            source.write_bytes(self.payload)
            recover_voice_exe(source, dest)
            self.assertTrue(installed(dest / "whisper-cli.exe", self.digest))
            recover_voice_exe(source, dest)
            (dest / "whisper-cli.exe").write_bytes(b"another version")
            with self.assertRaisesRegex(ValueError, "leaving it unchanged"):
                recover_voice_exe(source, dest)
            self.assertEqual((dest / "whisper-cli.exe").read_bytes(), b"another version")

    def test_copy_bound_enforced_before_publishing_verified_file(self):
        dest = self.root / "bound"
        with self.assertRaisesRegex(ValueError, "size bound"):
            save(io.BytesIO(self.payload), dest, self.digest, len(self.payload)-1)
        self.assertEqual(list(self.root.iterdir()), [])

    def test_only_custom_executable_requires_local_build(self):
        import json
        from desktop.stage_public_engines import LOCAL_ONLY, PINS, SINGLES
        pins = json.loads(PINS.read_text(encoding="utf-8"))
        self.assertEqual(LOCAL_ONLY, {"whisper-cli.exe"})
        self.assertIn("Whisper-LICENSE.txt", pins)
        self.assertIn("openai/whisper/6e3be77e1a105e59086e3e21ff5f609fd6fa89a5/LICENSE",
                      SINGLES["Whisper-LICENSE.txt"])


if __name__ == "__main__":
    unittest.main()
