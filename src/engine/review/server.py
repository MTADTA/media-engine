"""Review server: a loopback-only Yes/Change/No queue for one brand.

Security model (local tool, single user):

- Binds 127.0.0.1 only and refuses any client that is not loopback.
- Refuses any Host header other than 127.0.0.1:<port> / localhost:<port> (blocks DNS rebinding).
- Every /api request needs the per-run token in ``X-Engine-Token`` (CSRF); the token is
  generated at start-up, embedded in the page, and never written to disk.
- POSTs must be JSON, under 64 KB, and, when an Origin is sent, from this server's own origin.
- Strict CSP, nosniff, no framing, no referrer.

The UI lives in ``engine/review/ui`` (plain template + small JS module) so it can be restyled
without touching this file.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import html
from importlib import resources
import ipaddress
import json
import mimetypes
import re
import secrets
from urllib.parse import urlparse

from engine import PRODUCT_TITLE, approval, items as catalog_mod

UI = resources.files('engine.review')/'ui'
STATIC = {'/static/app.js': ('app.js', 'text/javascript; charset=utf-8'),
          '/static/reset.css': ('reset.css', 'text/css; charset=utf-8')}
MAX_BODY = 65536
CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; media-src 'self' blob:; img-src 'self'; "
       "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")


class HttpError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def make_handler(brand, token):
    class Handler(BaseHTTPRequestHandler):
        server_version = 'review'
        sys_version = ''

        def log_message(self, fmt, *args):   # quiet; never log request bodies
            pass

        # ---------------------------------------------------------------- guards
        def guard(self):
            try:
                if not ipaddress.ip_address(self.client_address[0]).is_loopback:
                    raise HttpError(403, 'Loopback only')
            except ValueError:
                raise HttpError(403, 'Loopback only') from None
            port = self.server.server_address[1]
            if self.headers.get('Host') not in (f'127.0.0.1:{port}', f'localhost:{port}'):
                raise HttpError(421, 'Unexpected Host header')

        def need_token(self):
            if not secrets.compare_digest(self.headers.get('X-Engine-Token', ''), token):
                raise HttpError(403, 'Missing or wrong token; reload the page')

        def body(self):
            origin = self.headers.get('Origin')
            port = self.server.server_address[1]
            if origin and origin not in (f'http://127.0.0.1:{port}', f'http://localhost:{port}'):
                raise HttpError(403, 'Cross-origin request refused')
            if self.headers.get('Content-Type', '').split(';')[0].strip() != 'application/json':
                raise HttpError(415, 'JSON required')
            try:
                length = int(self.headers.get('Content-Length', '0'))
            except ValueError:
                raise HttpError(411, 'Length required') from None
            if not 0 < length <= MAX_BODY:
                raise HttpError(413, 'Request too large or empty')
            try:
                data = json.loads(self.rfile.read(length))
            except ValueError:
                raise HttpError(400, 'Invalid JSON') from None
            if not isinstance(data, dict):
                raise HttpError(400, 'JSON object required')
            return data

        # ---------------------------------------------------------------- responses
        def send(self, status, payload, ctype='application/json; charset=utf-8'):
            data = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
            self.send_response(status)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('X-Frame-Options', 'DENY')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('Content-Security-Policy', CSP)
            self.end_headers()
            if self.command != 'HEAD':
                self.wfile.write(data)

        def page(self):
            text = (UI/'index.html').read_text()
            for key, value in (('TITLE', PRODUCT_TITLE), ('BRAND', brand.name), ('SLUG', brand.slug), ('TOKEN', token)):
                text = text.replace('{{'+key+'}}', html.escape(value, quote=True))
            return text.encode()

        # ---------------------------------------------------------------- routes
        def do_GET(self):
            try:
                self.guard()
                path = urlparse(self.path).path
                if path == '/':
                    self.send(200, self.page(), 'text/html; charset=utf-8')
                elif path in STATIC:
                    name, ctype = STATIC[path]
                    self.send(200, (UI/name).read_bytes(), ctype)
                elif path == '/api/queue':
                    self.need_token()
                    self.send(200, {'brand': brand.slug, 'queue': approval.queue(brand)})
                elif m := re.fullmatch(r'/media/([a-z0-9-]{1,80})', path):
                    self.need_token()
                    item = catalog_mod.get(brand, m.group(1))
                    media = catalog_mod.media_path(brand, item)
                    if media is None or not media.is_file():
                        raise HttpError(404, 'No media for this item')
                    self.send(200, media.read_bytes(), mimetypes.guess_type(media.name)[0] or 'application/octet-stream')
                else:
                    raise HttpError(404, 'Not found')
            except HttpError as exc:
                self.send(exc.status, {'error': str(exc)})
            except catalog_mod.ItemError as exc:
                self.send(404, {'error': str(exc)})

        do_HEAD = do_GET

        def do_POST(self):
            try:
                self.guard()
                self.need_token()
                data = self.body()
                path = urlparse(self.path).path
                if path == '/api/decision':
                    rec = approval.decide(brand, str(data.get('item_id', '')), data.get('decision'),
                                          data.get('digest'), data.get('notes', ''))
                    self.send(200, {'ok': True, 'decision': rec['decision'], 'digest': rec['digest']})
                elif path == '/api/caption':
                    item = catalog_mod.set_caption(brand, str(data.get('item_id', '')), data.get('caption'))
                    pkg = approval.package(brand, item)
                    self.send(200, {'ok': True, 'digest': approval.package_digest(pkg)})
                else:
                    raise HttpError(404, 'Not found')
            except HttpError as exc:
                self.send(exc.status, {'error': str(exc)})
            except (approval.ApprovalError, catalog_mod.ItemError) as exc:
                self.send(409, {'error': str(exc)})

        def do_PUT(self):
            self.send(405, {'error': 'Method not allowed'})

        do_DELETE = do_PATCH = do_PUT

    return Handler


def make_server(brand, port=0):
    token = secrets.token_urlsafe(32)
    server = ThreadingHTTPServer(('127.0.0.1', port), make_handler(brand, token))
    server.daemon_threads = True
    server.token = token
    return server
