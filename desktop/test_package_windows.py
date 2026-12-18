import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from desktop import package_windows

class InputPreflightTests(unittest.TestCase):
    def test_reports_all_inputs_and_does_not_read_an_invalid_pin_path(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            engine = root / 'chat.gguf'
            engine.write_bytes(b'fixture')
            zeros = '0' * 64
            good = hashlib.sha256(b'fixture').hexdigest()
            args = SimpleNamespace(electron=root/'missing.zip', runtime=engine,
                                   runtime_sha256=zeros, engines=root)
            results = package_windows.input_preflight(args, {
                'chat.gguf': good, 'whisper-cli.exe': zeros,
                '../other.bin': zeros, 'bad-pin': 'not a digest',
            })
            self.assertEqual(results, {
                'Electron archive':'missing or not a file',
                'Python runtime archive':'SHA-256 mismatch',
                'Engine: ../other.bin':'invalid pinned filename',
                'Engine: bad-pin':'invalid SHA-256 pin',
                'Engine: chat.gguf':'verified',
                'Engine: whisper-cli.exe':'missing or not a file',
            })

    def test_all_matching_inputs_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            file = root/'fixture'
            file.write_bytes(b'test payload')
            pin = package_windows.sha(file)
            args = SimpleNamespace(electron=file,runtime=file,runtime_sha256=pin,engines=root)
            with patch.object(package_windows,'ELECTRON_SHA',pin):
                result=package_windows.input_preflight(args, {'fixture':pin})
            self.assertEqual(list(result.values()),['verified']*3)

    def test_cli_reports_missing_inputs_and_never_creates_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            output=root/'do-not-create.zip'
            result=subprocess.run([sys.executable,package_windows.__file__,
                '--electron',str(root/'missing-electron.zip'),'--runtime',str(root/'missing-runtime.zip'),
                '--runtime-sha256','0'*64,'--engines',str(root/'missing-engines'),
                '--check-inputs','--output',str(output)],stdin=subprocess.DEVNULL,capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0)
            self.assertIn('Electron archive: missing',result.stdout)
            self.assertIn('Python runtime archive: missing',result.stdout)
            self.assertIn('Engine: chat.gguf: missing',result.stdout)
            self.assertIn('Engine: whisper-cli.exe: missing',result.stdout)
            self.assertFalse(output.exists())
