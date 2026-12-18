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


if __name__ == "__main__":
    unittest.main()
