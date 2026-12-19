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

class AssemblyPublicationTests(unittest.TestCase):
    def test_failed_validation_does_not_leave_requested_or_temporary_zip(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            args = SimpleNamespace(output=root/'package.zip')
            def fail_after_writing(_args, path):
                path.write_bytes(b'incomplete')
                raise ValueError('synthetic archive validation failure')
            with patch.object(package_windows, '_assemble', side_effect=fail_after_writing):
                with self.assertRaisesRegex(ValueError, 'archive validation'):
                    package_windows.assemble(args)
            self.assertEqual(list(root.iterdir()), [])

    def test_complete_candidate_is_published_and_not_overwritten(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            args = SimpleNamespace(output=root/'package.zip')
            def finish(_args, path):
                path.write_bytes(b'verified fixture')
            with patch.object(package_windows, '_assemble', side_effect=finish) as mock:
                package_windows.assemble(args)
                with self.assertRaises(FileExistsError):
                    package_windows.assemble(args)
                self.assertEqual(mock.call_count, 1)
            self.assertEqual(args.output.read_bytes(), b'verified fixture')
            self.assertEqual(list(root.iterdir()), [args.output])

    def test_rejects_destination_created_during_assembly(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            args = SimpleNamespace(output=root/'package.zip')
            def finish_after_other_writer(_args, path):
                path.write_bytes(b'verified fixture')
                args.output.write_bytes(b'other writer')
            with patch.object(package_windows, '_assemble', side_effect=finish_after_other_writer):
                with self.assertRaises(FileExistsError):
                    package_windows.assemble(args)
            self.assertEqual(args.output.read_bytes(), b'other writer')
            self.assertEqual(list(root.iterdir()), [args.output])

    def test_candidate_rejects_mismatched_engine_even_with_python_optimization(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp)/'fixture.zip'
            from zipfile import ZipFile
            with ZipFile(archive, 'w') as fixture:
                fixture.writestr('engines/chat.gguf', b'not the pinned bytes')
            result = subprocess.run([sys.executable, '-O', '-c',
                'from pathlib import Path; from desktop.package_windows import verify_candidate; '
                'import sys; verify_candidate(Path(sys.argv[1]), {}, {"chat.gguf": "0"*64})',
                str(archive)], cwd=package_windows.ROOT, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Packaged engine does not match its pin', result.stderr)

    def test_candidate_verifies_full_layout_and_reads_each_engine_once(self):
        import struct
        from zipfile import ZipFile
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / "fixture.zip"
            header = bytearray(72)
            header[:2] = b"MZ"
            struct.pack_into("<I", header, 60, 64)
            header[64:70] = b"PE\0\0\x64\x86"
            payloads = {"chat.gguf": b"engine bytes", "msvcp140.dll": bytes(header)}
            pins = {name: hashlib.sha256(data).hexdigest() for name, data in payloads.items()}
            members = {"SkellDive.exe": bytes(header), "runtime/python.exe": bytes(header),
                       "README.md": b"NON_ENGINE_CRC_MARKER",
                       "engines/chat.gguf": payloads["chat.gguf"],
                       "engines/msvcp140.dll": bytes(header),
                       "engines/voice/msvcp140.dll": bytes(header)}

            def write():
                with ZipFile(archive, "w") as z:
                    for name, data in members.items():
                        z.writestr(name, data)

            write()
            opens = []
            original = ZipFile.open

            def track(z, member, *args, **kwargs):
                name = getattr(member, 'filename', member)
                if name.startswith('engines/'):
                    opens.append(name)
                return original(z, member, *args, **kwargs)

            with patch.object(ZipFile, 'open', track):
                package_windows.verify_candidate(archive, {}, pins)
            self.assertCountEqual(opens, [name for name in members if name.startswith("engines/")])

            archive.write_bytes(archive.read_bytes().replace(b"NON_ENGINE_CRC_MARKER", b"NON_ENGINE_CRC_MARKEZ"))
            with self.assertRaisesRegex(ValueError, "CRC check: README"):
                package_windows.verify_candidate(archive, {}, pins)
            del members["engines/voice/msvcp140.dll"]
            write()
            with self.assertRaisesRegex(ValueError, "missing or unexpected engine"):
                package_windows.verify_candidate(archive, {}, pins)
