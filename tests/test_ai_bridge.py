import importlib.util
import json
from pathlib import Path
import threading
import unittest
import urllib.error
import urllib.request
import io
import zipfile
import base64
import re
from unittest.mock import patch
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

spec = importlib.util.spec_from_file_location('bridge', Path(__file__).resolve().parents[1] / 'local_ai_server.py')
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


class FakeAI(BaseHTTPRequestHandler):
    requests = []

    def log_message(self, *args):
        pass

    def answer(self):
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        self.requests.append((self.path, dict(self.headers), body))
        payload = {'data': [{'id': 'fixture-model'}]} if self.command == 'GET' else {'choices': [{'message': {'content': 'OK'}}]}
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        # Deliberately no CORS headers: the bridge must make them unnecessary.
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode())

    do_GET = do_POST = answer


class BridgeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ai = ThreadingHTTPServer(('127.0.0.1', 0), FakeAI)
        cls.app = ThreadingHTTPServer(('127.0.0.1', 0), bridge.Handler)
        for server in (cls.ai, cls.app):
            threading.Thread(target=server.serve_forever, daemon=True).start()
        cls.base = f'http://127.0.0.1:{cls.app.server_port}'
        cls.target = f'http://127.0.0.1:{cls.ai.server_port}'
        cls.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    @classmethod
    def tearDownClass(cls):
        for server in (cls.ai, cls.app):
            server.shutdown()
            server.server_close()

    def request(self, path='/__ai', target=None, body=None, origin=None):
        headers = {'X-LPA-Target': target or self.target + '/v1/models', 'Authorization': 'Bearer fixture-secret', 'Origin': origin or self.base}
        return self.opener.open(urllib.request.Request(self.base + path, data=body, headers=headers), timeout=5)

    def test_no_cors_upstream(self):
        for prefix in ('/v1', '/api/v1'):
            with self.request(target=self.target+prefix+'/models') as res:
                self.assertEqual(json.load(res)['data'][0]['id'], 'fixture-model')
            with self.request(target=self.target+prefix+'/chat/completions', body=b'{"model":"fixture-model"}') as res:
                self.assertEqual(json.load(res)['choices'][0]['message']['content'], 'OK')
            _, headers, body = FakeAI.requests[-1]
            self.assertNotIn('Origin', headers)
            self.assertEqual(headers['Authorization'], 'Bearer fixture-secret')
            self.assertEqual(json.loads(body)['model'], 'fixture-model')

    def test_reject_external_targets_and_origins(self):
        for target in ('http://example.com:80/v1/models', self.target+'/admin', self.base+'/v1/models', self.target+'/v1/models?x=1'):
            with self.assertRaises(urllib.error.HTTPError) as caught:
                self.request(target=target)
            self.assertEqual(caught.exception.code, 400)
        with self.assertRaises(urllib.error.HTTPError) as caught:
            self.request(origin='https://example.com')
        self.assertEqual(caught.exception.code, 403)

    def test_app_and_private_files(self):
        with self.request('/') as res:
            self.assertIn(b'AI', res.read())
        with self.request('/sub_da/lpa_studio.html') as res:
            self.assertEqual(res.read(), bridge.SUB_APP.read_bytes())
        with self.assertRaises(urllib.error.HTTPError) as caught:
            self.request('/local_ai_server.py')
        self.assertEqual(caught.exception.code, 404)

    def test_launcher_download_and_info(self):
        with self.request('/__launcher-info') as res:
            self.assertEqual(json.load(res)['app'], 'lpa-local-ai')
        with self.request('/__download-launcher') as res:
            with zipfile.ZipFile(io.BytesIO(res.read())) as archive:
                self.assertEqual(set(archive.namelist()), {'start_lpa.cmd', 'local_ai_server.py', 'AI_SETUP.md', bridge.APP.name, 'sub_da/lpa_studio.html'})
                self.assertIn(b'python local_ai_server.py', archive.read('start_lpa.cmd'))
                compile(archive.read('local_ai_server.py'), 'local_ai_server.py', 'exec')
        html = bridge.APP.read_text(encoding='utf-8')
        payload = re.search(r'const LOCAL_LAUNCHER_BUNDLE = "([A-Za-z0-9+/=]+)";', html).group(1)
        with zipfile.ZipFile(io.BytesIO(base64.b64decode(payload))) as archive:
            self.assertIsNone(archive.testzip())
            self.assertIn(b'const LOCAL_LAUNCHER_BUNDLE = "";', archive.read(bridge.APP.name))
            self.assertEqual(archive.read('local_ai_server.py'), (bridge.ROOT/'local_ai_server.py').read_bytes())

    def test_folder_open_is_fixed_and_requires_action_header(self):
        with self.assertRaises(urllib.error.HTTPError) as caught:
            self.request('/__open-launcher-folder', body=b'')
        self.assertEqual(caught.exception.code, 403)
        with patch.object(bridge.os, 'startfile', create=True) as startfile, patch.object(bridge.os, 'name', 'nt'):
            req = urllib.request.Request(self.base+'/__open-launcher-folder', data=b'', headers={'Origin':self.base,'X-LPA-Action':'open-launcher-folder'})
            with self.opener.open(req, timeout=5) as res:
                self.assertTrue(json.load(res)['ok'])
            startfile.assert_called_once_with(str(bridge.ROOT))


if __name__ == '__main__':
    unittest.main()
