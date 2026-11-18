"""Stdlib REST client for Zernio (https://zernio.com/api/v1), an official-API social publisher.

Ported from the private engine with brand constants removed. The bearer key is read on
demand from an environment variable or the macOS Keychain (see ``engine.keys``), sent only
to zernio.com, and never logged, printed or stored.

Every call goes through an injectable ``transport`` so tests run offline. Nothing here
decides whether to publish: hold, approval, caps and the ledger live in
``engine.publishers.zernio.ZernioPublisher``.
"""
import json
import os
from pathlib import Path
import subprocess
import urllib.error
import urllib.parse
import urllib.request

BASE = 'https://zernio.com/api/v1'
API_HOST = 'zernio.com'
from engine import PRODUCT_NAME, __version__

KEYCHAIN_SERVICE = PRODUCT_NAME+'-zernio'   # per-brand override: brand.json publisher.zernio.keychain_service
ENV_VAR = 'ZERNIO_API_KEY'
SECURITY = '/usr/bin/security'
USER_AGENT = f'{PRODUCT_NAME}/{__version__} (+stdlib urllib)'
MAX_IDEMPOTENCY_KEY = 255
DEFAULT_TIMEOUT = 60
UPLOAD_TIMEOUT = 600
CONTENT_TYPES = {'.mp4': 'video/mp4', '.mov': 'video/quicktime', '.m4v': 'video/x-m4v',
                 '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp'}


class KeyUnavailable(RuntimeError):
    """The Keychain item is missing or unreadable; no request was sent."""


class ZernioError(Exception):
    """An HTTP or transport failure, classified for the ledger.

    ``created`` says what the failure implies about the post:
    ``'no'`` (Zernio refused before creating anything), ``'maybe'`` (ambiguous:
    timeout, 5xx, still processing) or ``'n/a'`` (not a create call).
    """

    def __init__(self, kind, status=None, code=None, message='', retry_after=None, details=None,
                 request_id=None, sent=True):
        super().__init__(f'zernio_{kind}' + (f' (HTTP {status})' if status else ''))
        self.kind = kind
        self.status = status
        self.code = code
        self.message = (message or '')[:500]
        self.retry_after = retry_after
        self.details = details if isinstance(details, dict) else {}
        self.request_id = request_id
        self.sent = sent

    def evidence(self):
        out = {'kind': self.kind, 'http_status': self.status, 'code': self.code,
               'message': self.message, 'retry_after': self.retry_after, 'request_id': self.request_id}
        existing = self.details.get('existingPostId')
        if existing:
            out['existing_post_id'] = existing
        return out


def classify(status, body, headers):
    """Map an error response to (kind, code, message, retry_after, details)."""
    data = body if isinstance(body, dict) else {}
    code = data.get('code') if isinstance(data.get('code'), str) else None
    message = data.get('error') if isinstance(data.get('error'), str) else ''
    details = data.get('details') if isinstance(data.get('details'), dict) else {}
    retry_after = None
    raw = (headers or {}).get('retry-after')
    if raw is not None:
        try:
            retry_after = int(float(raw))
        except (TypeError, ValueError):
            retry_after = None
    if status is not None and 300 <= status < 400:
        kind = 'redirect'   # never followed; on a create the outcome is unknown
    elif status == 400:
        kind = 'validation'
    elif status == 401:
        kind = 'auth'
    elif status == 402:
        kind = 'payment_required'
    elif status == 403:
        kind = 'forbidden'
    elif status == 404:
        kind = 'not_found'
    elif status == 409:
        kind = 'idempotency_conflict' if code == 'idempotency_conflict' else (
            'duplicate_content' if details.get('existingPostId') or 'already' in message.lower() else 'conflict')
    elif status == 422:
        kind = 'idempotency_key_reused'
    elif status == 424:
        kind = 'publish_failed'
    elif status == 429:
        kind = 'rate_limited'
    elif status is not None and status >= 500:
        kind = 'server'
    else:
        kind = 'http_error'
    return kind, code, message, retry_after, details


def _lower(headers):
    return {str(k).lower(): v for k, v in (headers or {}).items()}


class RefuseRedirects(urllib.request.HTTPRedirectHandler):
    """Never follow a 3xx. urllib would re-send the bearer key and Idempotency-Key to the
    Location host (any host, http allowed); refusing makes the 3xx surface as an HTTPError."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def build_opener(*handlers):
    """An opener that refuses redirects. Extra handlers (tests) replace the default ones."""
    return urllib.request.build_opener(RefuseRedirects, *handlers)


_OPENER = build_opener()


def _open(request, timeout):
    """The only place a real request leaves this process (tests patch it)."""
    return _OPENER.open(request, timeout=timeout)


def urllib_transport(method, url, headers, body=None, timeout=DEFAULT_TIMEOUT):
    """Default transport. Returns (status, headers, bytes); raises ZernioError(kind='transport').

    Redirects are never followed: a 3xx is returned as-is and classified ``redirect``."""
    request = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with _open(request, timeout) as response:
            return response.status, _lower(dict(response.headers)), response.read()
    except urllib.error.HTTPError as error:
        try:
            payload = error.read()
        finally:
            error.close()
        return error.code, _lower(dict(error.headers or {})), payload
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        # Includes timeouts after the request left: the outcome is ambiguous.
        raise ZernioError('transport', message=type(error).__name__) from None


def key_available(runner=subprocess.run, service=KEYCHAIN_SERVICE, env=None):
    """True when the env var is set or the Keychain item exists. Never reads the secret (no -w), never prompts."""
    if (os.environ if env is None else env).get(ENV_VAR, '').strip():
        return True
    try:
        result = runner([SECURITY, 'find-generic-password', '-s', service],
                        stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=5)
        return result.returncode == 0
    except Exception:
        return False


def read_key(runner=subprocess.run, service=KEYCHAIN_SERVICE, env=None):
    """Read the bearer key from ``ZERNIO_API_KEY`` or the Keychain. The value is returned, never logged."""
    key = (os.environ if env is None else env).get(ENV_VAR, '').strip()
    if not key:
        try:
            result = runner([SECURITY, 'find-generic-password', '-s', service, '-w'],
                            stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10)
        except Exception:
            raise KeyUnavailable('Keychain item could not be read') from None
        key = (result.stdout or '').strip() if result.returncode == 0 else ''
    if not key or any(c.isspace() for c in key):
        raise KeyUnavailable('Zernio key is missing or empty (set '+ENV_VAR+' or the Keychain item)')
    return key


def content_type_for(path):
    suffix = Path(path).suffix.lower()
    if suffix not in CONTENT_TYPES:
        raise ValueError('Unsupported media extension for Zernio upload: '+suffix)
    return CONTENT_TYPES[suffix]


class Client:
    """Thin JSON client. ``transport(method, url, headers, body, timeout)`` -> (status, headers, bytes)."""

    def __init__(self, key_getter=read_key, transport=None, base=BASE, timeout=DEFAULT_TIMEOUT):
        parsed = urllib.parse.urlsplit(base)
        if parsed.scheme != 'https' or parsed.hostname != API_HOST:
            raise ValueError('Zernio base URL must be https://zernio.com/...')
        self._key_getter = key_getter
        self._key = None
        self.transport = transport or urllib_transport
        self.base = base.rstrip('/')
        self.timeout = timeout

    def __repr__(self):
        return f'Client(base={self.base!r}, key=<redacted>)'

    def ready(self):
        """Load the key now, so a missing key fails before any ledger attempt is reserved."""
        self._auth()
        return True

    def _auth(self):
        if self._key is None:
            self._key = self._key_getter()
        return 'Bearer '+self._key

    def request(self, method, path, query=None, body=None, headers=None, ok=(200, 201, 202, 207)):
        """Send one authenticated JSON request. Returns {'status', 'data', 'headers'}."""
        if not path.startswith('/') or '..' in path or '://' in path:
            raise ValueError('Relative API path required')
        url = self.base+path
        if query:
            url += '?'+urllib.parse.urlencode({k: v for k, v in query.items() if v is not None})
        sent = {'Authorization': self._auth(), 'Accept': 'application/json', 'User-Agent': USER_AGENT}
        payload = None
        if body is not None:
            payload = json.dumps(body, ensure_ascii=False).encode('utf-8')
            sent['Content-Type'] = 'application/json'
        sent.update(headers or {})
        status, got, raw = self.transport(method, url, sent, payload, self.timeout)
        got = _lower(got)
        try:
            data = json.loads(raw.decode('utf-8')) if raw else None
        except (UnicodeDecodeError, ValueError):
            data = None
        if status in ok:
            if data is None and status != 202:
                raise ZernioError('malformed_response', status=status, request_id=got.get('x-request-id'))
            # 'raw' keeps the exact response bytes for evidence files.
            return {'status': status, 'data': data, 'headers': got, 'raw': raw or b''}
        kind, code, message, retry_after, details = classify(status, data, got)
        raise ZernioError(kind, status, code, message, retry_after, details, got.get('x-request-id'))

    # -- publishing ---------------------------------------------------------------
    def presign(self, filename, content_type, size=None):
        out = self.request('POST', '/media/presign',
                           body={'filename': filename, 'contentType': content_type, 'size': size}, ok=(200,))
        data = out['data'] or {}
        for key in ('uploadUrl', 'publicUrl'):
            value = data.get(key)
            if not isinstance(value, str) or urllib.parse.urlsplit(value).scheme != 'https':
                raise ZernioError('malformed_response', status=out['status'], message='presign '+key)
        return data

    def upload(self, upload_url, path, content_type):
        """PUT the file to the presigned storage URL. Storage gets no Authorization header."""
        parsed = urllib.parse.urlsplit(upload_url)
        if parsed.scheme != 'https':
            raise ValueError('Presigned upload URL must be https')
        path = Path(path)
        size = path.stat().st_size
        with path.open('rb') as handle:
            status, got, _ = self.transport('PUT', upload_url,
                                            {'Content-Type': content_type, 'Content-Length': str(size),
                                             'User-Agent': USER_AGENT}, handle, UPLOAD_TIMEOUT)
        if status not in (200, 201, 204):
            raise ZernioError('upload_failed', status=status, request_id=_lower(got).get('x-request-id'))
        return {'status': status, 'etag': _lower(got).get('etag')}

    def create_post(self, body, idempotency_key):
        if not isinstance(idempotency_key, str) or not 0 < len(idempotency_key) <= MAX_IDEMPOTENCY_KEY:
            raise ValueError('Idempotency-Key must be 1-255 characters')
        if any(k in body for k in ('publishNow', 'isDraft', 'queuedFromProfile', 'queueId', 'dryRun')):
            raise ValueError('Exact-time posts never use publishNow, isDraft, queues or dryRun')
        return self.request('POST', '/posts', body=body, headers={'Idempotency-Key': idempotency_key},
                            ok=(200, 201, 202, 207))

    def get_post(self, post_id):
        return self.request('GET', '/posts/'+urllib.parse.quote(post_id, safe=''), ok=(200,))

    def sync_external(self, account_id, url=None, post_id=None):
        body = {'accountId': account_id}
        if url:
            body['url'] = url
        if post_id:
            body['postId'] = post_id
        return self.request('POST', '/posts/sync-external', body=body, ok=(200,))

    # -- reads ---------------------------------------------------------------------
    def list_accounts(self):
        return self.request('GET', '/accounts', ok=(200,))

    def instagram_publishing_limit(self, account_id):
        return self.request('GET', '/accounts/'+urllib.parse.quote(account_id, safe='')+'/instagram/publishing-limit',
                            ok=(200,))

    def analytics(self, post_id):
        """Single-post analytics. 202 (sync pending) is returned, not raised."""
        return self.request('GET', '/analytics', query={'postId': post_id}, ok=(200, 202))
