import http.client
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

    def test_static_studio_and_existing_routes(self):
        status, html = self.request(route='/')
        self.assertEqual(status, 200)
        self.assertIn(b'/studio.js', html)
        self.assertNotIn(b'EMBLEM', html)
        self.assertIn(b'analyzeWave', self.request(route='/studio.js')[1])
        self.assertIn('hits', self.ask('Skell Master crackling'))
        self.assertIn('Simulation only', self.ask('practice press control+s')['text'])
if __name__ == '__main__':
    unittest.main()
