import http.client
import http.server
import socket
import json
import threading
import tempfile
import unittest
from unittest.mock import patch
import app

class PreviewTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.server = app.server(directory.name)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.close_server)

    def test_app_notes_are_explicit_and_separate_from_guides(self):
        self.assertEqual(self.ask(kind='notes-list'), {'notes':{}})
        notes = self.ask(kind='notes-add',app='Mixer',line='synthfixturexy')
        self.assertEqual(notes['notes'], {'Mixer':['synthfixturexy']})
        self.assertIn('error', self.ask(kind='notes-add',app='Mixer',line='synthfixturexy'))
        self.assertNotIn('synthfixturexy', str(self.ask('synthfixturexy',kind='guides')))
        self.assertEqual(self.ask(kind='notes-remove',app='Mixer'), {'notes':{}})

    def test_remove_note_preserves_other_lines_and_apps(self):
        for name, line in [('Mixer', 'keep this'), ('Mixer', 'remove this'), ('Editor', 'same note')]:
            self.assertIn('notes', self.ask(kind='notes-add', app=name, line=line))
        remaining = {'Mixer': ['keep this'], 'Editor': ['same note']}
        self.assertEqual(self.ask(kind='notes-remove-line', app='mixer.exe', line='remove this'), {'notes': remaining})
        self.assertEqual(self.ask(kind='notes-remove-line', app='Mixer', line='REMOVE THIS'), {'notes': remaining})
        self.assertIn('error', self.ask(kind='notes-remove-line', app='Mixer', line=None))
        self.assertEqual(self.ask(kind='notes-list'), {'notes': remaining})
        self.assertEqual(self.ask(kind='notes-remove-line', app='Mixer', line='keep this'), {'notes': {'Editor': ['same note']}})

    def test_edit_note_rejects_stale_and_duplicate_without_losing_original(self):
        for line in ('first', 'other'):
            self.ask(kind='notes-add', app='Mixer', line=line)
        original = {'notes': {'Mixer': ['first', 'other']}}
        for before, after in (('stale', 'updated'), ('first', 'other'), ('first', '')):
            self.assertIn('error', self.ask(kind='notes-edit-line', app='Mixer', line=before, replacement=after))
            self.assertEqual(self.ask(kind='notes-list'), original)
        self.assertEqual(self.ask(kind='notes-edit-line', app='mixer.exe', line='first', replacement='updated'),
                         {'notes': {'Mixer': ['updated', 'other']}})

    def close_server(self):
        self.server.shutdown()
        self.thread.join(3)
        self.server.server_close()

    def request(self, body=None, route='/api'):
        headers = {'Host': self.server.host, 'Origin': 'http://' + self.server.host,
                   'X-Dive': self.server.token, 'Content-Type': 'application/json'}
        with_connection = http.client.HTTPConnection(self.server.host, timeout=3)
        try:
            with_connection.request('GET' if body is None else 'POST', route,
                                    None if body is None else json.dumps(body), headers)
            r = with_connection.getresponse()
            return r.status, r.read()
        finally:
            with_connection.close()

    def ask(self, q='', **data):
        status, body = self.request({'q': q, **data})
        self.assertEqual(status, 200)
        return json.loads(body)

    @patch('core.execute', return_value='Focus requested.')
    @patch('core.windows', return_value=[(500,42,'FL Studio')])
    def test_window_review_confirm_requires_current_snapshot(self, windows, execute):
        listing = self.ask('windows')
        self.assertEqual(listing['windows'], ['FL Studio'])
        self.assertNotIn('500', str(listing))
        new = self.ask('windows')
        self.assertNotIn('review', self.ask('focus 1', snapshot=listing['snapshot']))
        review = self.ask('focus 1', snapshot=new['snapshot'])
        execute.assert_not_called()
        self.assertEqual(self.ask(confirm=review['review'])['text'], 'Focus requested.')
        execute.assert_called_once_with((500,42,'FL Studio'))
        self.assertIn('expired', self.ask(confirm=review['review'])['text'])

    @patch('core.execute', return_value='Opened')
    def test_delayed_cancel_does_not_clear_new_review(self, execute):
        old = self.ask('open calculator')['review']
        new = self.ask('open notepad')['review']
        self.ask(kind='cancel', confirm=old)
        self.assertIn('expired', self.ask(confirm=old)['text'])
        self.assertEqual(self.ask(confirm=new)['text'], 'Opened')
        execute.assert_called_once_with('notepad')

    def test_import_compares_command_case_without_folding_named_fields(self):
        original = self.ask(kind="templates-save", name="Template", source="Click Title; type {{Vocal}}")["items"]
        result = self.ask(kind="templates-import", entries=[
            {"name": "Template", "source": "CLICK TITLE; TYPE {{Vocal}}"},
            {"name": "Template", "source": "click title; type {{vocal}}"},
        ])
        self.assertEqual(result["batch"], {"added": 0, "duplicates": 1, "conflicts": 1})
        self.assertEqual(result["items"], original)

    def test_template_routes_are_local_and_do_not_execute_commands(self):
        with patch('core.execute') as execute:
            invalid = self.ask(kind='templates-save', name='Reject', source='open calculator')
            self.assertIn('error', invalid)
            saved = self.ask(kind='templates-save', name='Skelly', source='click Title; type {{project}}')
            [record] = saved['items']
            self.assertIn('{{project}}', record['source'])
            self.assertEqual(self.ask(kind='templates-list')['items'], [record])
            self.assertEqual(self.ask(kind='templates-delete', id=record['id'])['items'], [])
            execute.assert_not_called()

    def test_model_doctor_checks_real_loopback_without_inference(self):
        seen = []
        mode = {"code": 200, "payload": {}}

        class Tags(http.server.BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def do_GET(self):
                seen.append(self.path)
                output = mode["payload"]
                body = output if isinstance(output, bytes) else json.dumps(output).encode()
                self.send_response(mode["code"])
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Tags) as fixture:
            thread = threading.Thread(target=fixture.serve_forever, daemon=True)
            thread.start()
            try:
                with patch('diagnostics._OLLAMA_PORT', fixture.server_port):
                    mode["payload"] = {"models": [
                        {"name": "local:7b"}, {"name": "local:7b"},
                        {"name": "cloud:latest"}, {"name": "bridge", "remote_model": "REMOTE-CANARY"},
                        {"name": "remote", "remote_host": "HOST-CANARY"}, {},
                        {"name": "<unsafe>"}, {"name": 42}, "record"
                    ]}
                    self.assertEqual(self.ask(kind="models"), {"status": "listed", "models": ["local:7b"]})
                    mode["payload"] = {"models": []}
                    self.assertEqual(self.ask(kind="models"), {"status": "empty", "models": []})
                    for payload, code in [(b"ERROR-CANARY", 200), ({"models": {}}, 200),
                                           (b" " * (512 * 1024 + 1), 200), ({}, 302)]:
                        mode.update(code=code, payload=payload)
                        self.assertEqual(self.ask(kind="models"), {"status": "invalid", "models": []})
                self.assertEqual(seen, ["/api/tags"] * 6)
            finally:
                fixture.shutdown()
                thread.join(3)

    def test_model_doctor_distinguishes_unreachable(self):
        with socket.socket() as unused:
            unused.bind(("127.0.0.1", 0))
            with patch('diagnostics._OLLAMA_PORT', unused.getsockname()[1]):
                self.assertEqual(self.ask(kind="models"), {"status": "unreachable", "models": []})

    def test_generation_cancel_closes_the_model_connection_before_first_token(self):
        started, closed = threading.Event(), threading.Event()
        request_id = 'a' * 32
        outcome = []

        class Model(http.server.BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def do_GET(self):
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b'{"models":[{"name":"offline:latest"},{"name":"proxy","remote_host":"remote"}]}')

            def do_POST(self):
                data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                if data['model'] != 'offline':
                    return
                self.connection.settimeout(3)
                started.set()
                if self.rfile.read(1) == b'':
                    closed.set()

        with http.server.ThreadingHTTPServer(('127.0.0.1', 0), Model) as model:
            model_thread = threading.Thread(target=model.serve_forever, daemon=True)
            model_thread.start()
            try:
                with patch('diagnostics._OLLAMA_PORT', model.server_port):
                    self.assertIn('offline model', self.ask('hello', kind='chat', model='proxy')['text'])
                    request = threading.Thread(target=lambda: outcome.append(self.request(
                        {'kind':'chat','model':'offline','job':request_id,'q':'hello'})), daemon=True)
                    request.start()
                    self.assertTrue(started.wait(2))
                    self.ask(kind='cancel-generation', job='b' * 32)
                    self.assertFalse(closed.wait(.1))
                    self.ask(kind='cancel-generation', job=request_id)
                    self.assertTrue(closed.wait(1))
                    request.join(2)
                    self.assertEqual(outcome, [(200, b'')])
            finally:
                model.shutdown()
                model_thread.join(2)

    def test_batch_migration_is_storage_only(self):
        with patch('core.execute') as execute:
            a = {"name": "From older draft", "source": "click Title; type {{project}}"}
            b = {"name": "Another", "source": "click Color; expect purple"}
            first = self.ask(kind="templates-import", entries=[a, b])
            self.assertEqual(first["batch"], {"added": 2, "duplicates": 0, "conflicts": 0})
            second = self.ask(kind="templates-import", entries=[a, b])
            self.assertEqual(second["batch"], {"added": 0, "duplicates": 2, "conflicts": 0})
            self.assertIn("error", self.ask(kind="templates-import", entries=[a, {"name": "Live", "source": "open calculator"}]))
            self.assertEqual(self.ask(kind="templates-list")["items"], first["items"])
            execute.assert_not_called()

    def test_guides_never_turn_a_search_into_a_desktop_review(self):
        with patch('core.execute') as execute, patch('core.windows') as windows:
            for query in ('open calculator', 'windows', 'inspect 1', 'Skell Master crackling'):
                response = self.ask(query, kind='guides')
                self.assertIn('hits', response)
                self.assertNotIn('review', response)
            execute.assert_not_called()
            windows.assert_not_called()

    def test_static_studio_and_existing_routes(self):
        status, html = self.request(route='/')
        self.assertEqual(status, 200)
        self.assertNotIn(b'/studio.js', html)  # Only the Studio worker needs it.
        self.assertNotIn(b'EMBLEM', html)
        self.assertIn(b'analyzeWave', self.request(route='/studio.js')[1])
        self.assertIn('hits', self.ask('Skell Master crackling'))
        self.assertIn('Simulation only', self.ask('practice press control+s')['text'])
if __name__ == '__main__':
    unittest.main()
