"""Loopback-only LPA app and AI bridge. No third-party dependencies."""
import argparse
import ipaddress
import json
import io
import os
import socket
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import urllib.error
import urllib.request
from urllib.parse import urlsplit
import webbrowser
import zipfile

ROOT = Path(__file__).resolve().parent
APP = ROOT / 'index.html'
SUB_APP = ROOT / 'sub_da' / 'lpa_studio.html'


def launcher_package(html=None):
    output = io.BytesIO()
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
        for name in ('start_lpa.cmd', 'local_ai_server.py', 'AI_SETUP.md'):
            archive.writestr(name, (ROOT / name).read_bytes())
        archive.writestr('sub_da/lpa_studio.html', SUB_APP.read_bytes())
        archive.writestr(APP.name, APP.read_bytes() if html is None else html)
    return output.getvalue()


def valid_target(value):
    url = urlsplit(value)
    try:
        loopback = url.hostname == 'localhost' or ipaddress.ip_address(url.hostname).is_loopback
    except ValueError:
        loopback = False
    if (url.scheme not in ('http', 'https') or not loopback or url.username or url.password
            or not url.port or url.query or url.fragment
            or url.path not in ('/v1/models', '/api/v1/models', '/v1/chat/completions', '/api/v1/chat/completions')):
        raise ValueError('로컬 AI 서버의 /v1 또는 /api/v1 주소만 지원합니다.')
    return url


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        # Do not log credentials, prompts or target URLs.
        pass

    def reply(self, code, data, content_type='application/json; charset=utf-8'):
        self.send_response(code)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(data)

    def error(self, code, message):
        self.reply(code, json.dumps({'error': message}, ensure_ascii=False).encode())

    def trusted(self):
        hosts = {f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}'}
        return (self.headers.get('Host') in hosts
                and self.headers.get('Origin') in (None, *('http://' + h for h in hosts))
                and self.headers.get('Sec-Fetch-Site') not in ('cross-site',))

    def do_GET(self):
        if not self.trusted():
            return self.error(403, '이 앱에서 시작한 로컬 요청만 허용합니다.')
        if self.path == '/__ai':
            return self.proxy()
        if self.path == '/__launcher-info':
            return self.reply(200, json.dumps({'app': 'lpa-local-ai', 'folder': str(ROOT), 'canOpenFolder': os.name == 'nt'}).encode())
        if self.path == '/__download-launcher':
            return self.reply(200, launcher_package(), 'application/zip')
        if self.path == '/sub_da/lpa_studio.html':
            return self.reply(200, SUB_APP.read_bytes(), 'text/html; charset=utf-8')
        if self.path in ('/', '/' + APP.name):
            return self.reply(200, APP.read_bytes(), 'text/html; charset=utf-8')
        self.error(404, 'start_lpa.cmd로 실행하세요.')

    def do_POST(self):
        if not self.trusted():
            return self.error(403, '이 앱에서 시작한 로컬 요청만 허용합니다.')
        if self.path == '/__open-launcher-folder':
            if self.headers.get('X-LPA-Action') != 'open-launcher-folder':
                return self.error(403, '앱의 폴더 열기 버튼으로 요청하세요.')
            try:
                if os.name != 'nt':
                    return self.error(400, '이 환경에서는 폴더를 직접 열 수 없습니다. 실행 파일을 다운로드하세요.')
                os.startfile(str(ROOT))
                return self.reply(200, b'{"ok":true}')
            except OSError:
                return self.error(500, '폴더를 열지 못했습니다. 실행 파일을 다운로드하세요.')
        if self.path != '/__ai':
            return self.error(404, '알 수 없는 경로입니다.')
        self.proxy()

    def proxy(self):
        try:
            target = self.headers.get('X-LPA-Target', '')
            url = valid_target(target)
            if url.port == self.server.server_port:
                raise ValueError('AI 서버 포트에 앱 중계 포트를 입력할 수 없습니다.')
            if (self.command == 'GET') != url.path.endswith('/models'):
                raise ValueError('지원하지 않는 요청 방식입니다.')
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 <= size <= 8 * 1024 * 1024:
                return self.error(413, '요청이 너무 큽니다.')
            body = self.rfile.read(size) if self.command == 'POST' else None
            headers = {'Content-Type': 'application/json'} if body else {}
            if self.headers.get('Authorization'):
                headers['Authorization'] = self.headers['Authorization']
            # Ignore OS HTTP proxy settings for loopback; never forward browser Origin.
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
            req = urllib.request.Request(target, data=body, headers=headers, method=self.command)
            with opener.open(req, timeout=300 if body else 15) as res:
                self.reply(res.status, res.read(), res.headers.get('Content-Type', 'application/json'))
        except urllib.error.HTTPError as exc:
            self.reply(exc.code, exc.read(), exc.headers.get('Content-Type', 'application/json'))
        except (ValueError, TypeError) as exc:
            self.error(400, str(exc))
        except (TimeoutError, OSError, urllib.error.URLError):
            self.error(502, '로컬 AI 서버에 연결하지 못했습니다. 서버 실행·주소·포트 및 모델 로딩 상태를 확인하세요.')


class LpaHTTPServer(ThreadingHTTPServer):
    # Windows SO_REUSEADDR can leave several versions serving the same port.
    # Reserve the port so relaunches cannot silently reuse an older server.
    allow_reuse_address = os.name != 'nt'

    def server_bind(self):
        if os.name == 'nt':
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=18765)
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    try:
        server = LpaHTTPServer(('127.0.0.1', args.port), Handler)
    except OSError as exc:
        raise SystemExit(f'앱 서버를 시작하지 못했습니다: {exc}. --port 옵션으로 다른 포트를 사용하세요.')
    url = f'http://127.0.0.1:{server.server_port}/'
    print(f'LPA: {url}\nStop: Ctrl+C', flush=True)
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
