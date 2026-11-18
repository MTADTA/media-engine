import email
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
import urllib.error
import urllib.request
import urllib.response

from engine.publishers import zernio_client as zc

KEY = 'fake-test-key-never-logged-1234'


class Transport:
    """Offline transport: scripted (status, headers, body) per call; records every request."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.calls = []

    def __call__(self, method, url, headers, body=None, timeout=None):
        if hasattr(body, 'read'):
            body = body.read()
        self.calls.append({'method': method, 'url': url, 'headers': dict(headers), 'body': body})
        status, headers_out, payload = self.responses.pop(0)
        raw = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        return status, headers_out, raw


def client(*responses):
    t = Transport(*responses)
    return zc.Client(key_getter=lambda: KEY, transport=t), t


class NoNetwork(unittest.TestCase):
    def setUp(self):
        for target in ('urllib.request.urlopen', 'engine.publishers.zernio_client._open'):
            patcher = mock.patch(target, side_effect=AssertionError('network call in tests'))
            patcher.start()
            self.addCleanup(patcher.stop)


class KeychainTests(NoNetwork):
    def test_key_available_checks_existence_without_reading_secret(self):
        seen = []
        def runner(argv, **kw):
            seen.append((argv, kw))
            return subprocess.CompletedProcess(argv, 0, 'keychain: attributes only', '')
        self.assertTrue(zc.key_available(env={}, runner=runner))
        argv, kw = seen[0]
        self.assertNotIn('-w', argv)
        self.assertEqual(argv[-2:], ['-s', zc.KEYCHAIN_SERVICE])
        self.assertIs(kw['stdin'], subprocess.DEVNULL)
        self.assertIn('timeout', kw)

    def test_key_available_fails_closed(self):
        self.assertFalse(zc.key_available(env={}, runner=lambda a, **k: subprocess.CompletedProcess(a, 44, '', 'not found')))
        def boom(*a, **k):
            raise FileNotFoundError('security')
        self.assertFalse(zc.key_available(env={}, runner=boom))

    def test_read_key_strips_and_rejects_empty(self):
        ok = lambda a, **k: subprocess.CompletedProcess(a, 0, KEY+'\n', '')
        self.assertEqual(zc.read_key(env={}, runner=ok), KEY)
        for out in ('', '   \n', 'two words'):
            with self.assertRaises(zc.KeyUnavailable):
                zc.read_key(env={}, runner=lambda a, o=out, **k: subprocess.CompletedProcess(a, 0, o, ''))
        with self.assertRaises(zc.KeyUnavailable):
            zc.read_key(env={}, runner=lambda a, **k: subprocess.CompletedProcess(a, 44, '', ''))


    def test_env_var_wins_and_never_touches_keychain(self):
        def boom(*a, **k):
            raise AssertionError('keychain read')
        self.assertEqual(zc.read_key(runner=boom, env={zc.ENV_VAR: KEY}), KEY)
        self.assertTrue(zc.key_available(runner=boom, env={zc.ENV_VAR: KEY}))


class RequestTests(NoNetwork):
    def test_base_must_be_zernio_https(self):
        for base in ('http://zernio.com/api/v1', 'https://evil.example/api/v1', 'https://zernio.com.evil/api'):
            with self.assertRaises(ValueError):
                zc.Client(key_getter=lambda: KEY, transport=Transport(), base=base)

    def test_bearer_sent_only_to_api_and_never_to_storage(self):
        c, t = client((200, {}, {'uploadUrl': 'https://bucket.r2.cloudflarestorage.com/temp/x?sig=1',
                                 'publicUrl': 'https://media.zernio.com/temp/x.mp4', 'key': 'temp/x', 'expiresIn': 3600}),
                      (200, {'etag': '"abc"'}, b''))
        signed = c.presign('eng-item-01.mp4', 'video/mp4', 12)
        self.assertEqual(t.calls[0]['url'], 'https://zernio.com/api/v1/media/presign')
        self.assertEqual(t.calls[0]['headers']['Authorization'], 'Bearer '+KEY)
        with tempfile.TemporaryDirectory() as d:
            f = Path(d)/'a.mp4'
            f.write_bytes(b'bytes')
            c.upload(signed['uploadUrl'], f, 'video/mp4')
        put = t.calls[1]
        self.assertEqual(put['method'], 'PUT')
        self.assertNotIn('Authorization', put['headers'])
        self.assertEqual(put['body'], b'bytes')
        self.assertEqual(put['headers']['Content-Type'], 'video/mp4')

    def test_presign_requires_https_urls(self):
        c, _ = client((200, {}, {'uploadUrl': 'http://x/y', 'publicUrl': 'https://media.zernio.com/a'}))
        with self.assertRaises(zc.ZernioError):
            c.presign('a.mp4', 'video/mp4')

    def test_create_post_sends_idempotency_key_and_refuses_shortcuts(self):
        post = {'post': {'_id': 'p1', 'status': 'scheduled'}, 'message': 'Post scheduled successfully'}
        c, t = client((201, {}, post))
        out = c.create_post({'content': 'x', 'scheduledFor': '2026-11-03T17:15:00+00:00'}, 'eng-zernio-job-v1')
        self.assertEqual(out['status'], 201)
        self.assertEqual(t.calls[0]['headers']['Idempotency-Key'], 'eng-zernio-job-v1')
        self.assertEqual(json.loads(t.calls[0]['body'])['content'], 'x')
        with self.assertRaises(ValueError):
            c.create_post({}, 'k'*256)
        for bad in ('publishNow', 'isDraft', 'queuedFromProfile', 'dryRun'):
            with self.assertRaises(ValueError):
                c.create_post({bad: True}, 'k')
        self.assertEqual(len(t.calls), 1)

    def test_200_replay_and_207_are_returned_not_raised(self):
        c, _ = client((200, {}, {'message': 'Post already exists (idempotent retry)', 'post': {'_id': 'p1'}}),
                      (207, {}, {'post': {'_id': 'p2', 'status': 'failed'}, 'error': 'All platforms failed'}))
        self.assertEqual(c.create_post({}, 'k')['status'], 200)
        self.assertEqual(c.create_post({}, 'k')['status'], 207)

    def test_error_classification(self):
        cases = [
            (409, {'retry-after': '7'}, {'error': 'still processing', 'code': 'idempotency_conflict'}, 'idempotency_conflict', 7),
            (409, {}, {'error': 'This exact content is already scheduled', 'details': {'existingPostId': 'old1'}}, 'duplicate_content', None),
            (402, {}, {'error': 'Analytics add-on required', 'code': 'analytics_addon_required'}, 'payment_required', None),
            (429, {'Retry-After': '30'}, {'error': 'Rate limit exceeded'}, 'rate_limited', 30),
            (400, {}, {'error': 'Invalid', 'code': 'invalid_field_value'}, 'validation', None),
            (401, {}, {'error': 'Missing API key', 'code': 'missing_credentials'}, 'auth', None),
            (403, {}, {'error': 'disconnected', 'code': 'ACCOUNT_DISCONNECTED'}, 'forbidden', None),
            (503, {}, {'error': 'Temporary', 'code': 'temporarily_unavailable'}, 'server', None),
        ]
        for status, headers, body, kind, retry in cases:
            c, _ = client((status, headers, body))
            with self.assertRaises(zc.ZernioError) as caught:
                c.create_post({}, 'k')
            self.assertEqual(caught.exception.kind, kind, status)
            self.assertEqual(caught.exception.retry_after, retry)
        c, _ = client((409, {}, {'error': 'dup', 'details': {'existingPostId': 'old1'}}))
        with self.assertRaises(zc.ZernioError) as caught:
            c.create_post({}, 'k')
        self.assertEqual(caught.exception.evidence()['existing_post_id'], 'old1')

    def test_analytics_202_is_a_result(self):
        c, t = client((202, {}, {'postId': 'p1', 'syncStatus': 'pending'}))
        self.assertEqual(c.analytics('p1')['status'], 202)
        self.assertEqual(t.calls[0]['url'], 'https://zernio.com/api/v1/analytics?postId=p1')

    def test_malformed_success_body_raises(self):
        c, _ = client((201, {}, b'<html>'))
        with self.assertRaises(zc.ZernioError) as caught:
            c.create_post({}, 'k')
        self.assertEqual(caught.exception.kind, 'malformed_response')

    def test_key_never_appears_in_repr_or_error_evidence(self):
        c, _ = client((401, {}, {'error': 'Invalid key '+'x'}))
        self.assertNotIn(KEY, repr(c))
        with self.assertRaises(zc.ZernioError) as caught:
            c.get_post('p1')
        self.assertNotIn(KEY, json.dumps(caught.exception.evidence()))
        self.assertNotIn(KEY, str(caught.exception))

    def test_path_injection_refused_and_ids_quoted(self):
        c, t = client((200, {}, {'post': {'_id': 'a/b'}}))
        c.get_post('a/b')
        self.assertEqual(t.calls[0]['url'], 'https://zernio.com/api/v1/posts/a%2Fb')
        with self.assertRaises(ValueError):
            c.get_post('a/../b')
        with self.assertRaises(ValueError):
            c.request('GET', 'https://evil.example/x')


class FakeHTTPS(urllib.request.HTTPSHandler):
    """Socket-free HTTPS handler: zernio.com answers 302 to another host; every request is recorded."""

    def __init__(self, status=302, location='https://evil.example/steal'):
        super().__init__()
        self.status, self.location, self.seen = status, location, []

    def https_open(self, req):
        self.seen.append((req.get_method(), req.host, dict(req.header_items())))
        if req.host == 'zernio.com':
            headers = email.message_from_string(f'Location: {self.location}\nContent-Length: 0\n')
            response = urllib.response.addinfourl(io.BytesIO(b''), headers, req.full_url, self.status)
        else:
            response = urllib.response.addinfourl(io.BytesIO(b'{"ok":true}'), email.message_from_string(''), req.full_url, 200)
        response.msg = 'fake'
        return response


class UrllibTransportTests(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch('urllib.request.urlopen', side_effect=AssertionError('transport must use zc._open'))
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_http_error_becomes_response(self):
        err = urllib.error.HTTPError('https://zernio.com/api/v1/posts', 429, 'Too Many', {'Retry-After': '3'},
                                     io.BytesIO(b'{"error":"slow"}'))
        with mock.patch('engine.publishers.zernio_client._open', side_effect=err):
            status, headers, body = zc.urllib_transport('GET', 'https://zernio.com/api/v1/posts', {})
        self.assertEqual(status, 429)
        self.assertEqual(headers['retry-after'], '3')
        self.assertEqual(json.loads(body)['error'], 'slow')

    def test_timeout_is_ambiguous_transport_error(self):
        with mock.patch('engine.publishers.zernio_client._open', side_effect=TimeoutError()):
            with self.assertRaises(zc.ZernioError) as caught:
                zc.urllib_transport('POST', 'https://zernio.com/api/v1/posts', {}, b'{}')
        self.assertEqual(caught.exception.kind, 'transport')
        with mock.patch('engine.publishers.zernio_client._open', side_effect=urllib.error.URLError('reset')):
            with self.assertRaises(zc.ZernioError):
                zc.urllib_transport('POST', 'https://zernio.com/api/v1/posts', {}, b'{}')

    def test_redirect_never_reaches_a_second_host(self):
        auth = {'Authorization': 'Bearer '+KEY, 'Idempotency-Key': 'eng-zernio-j-v1'}
        # Sanity: plain urllib would follow the 302 and hand the bearer key to evil.example.
        plain = FakeHTTPS()
        with urllib.request.build_opener(plain).open(urllib.request.Request('https://zernio.com/api/v1/posts', headers=auth)):
            pass
        self.assertEqual([s[1] for s in plain.seen], ['zernio.com', 'evil.example'])
        self.assertIn(KEY, plain.seen[1][2].get('Authorization', ''))
        for status, method, body in ((302, 'GET', None), (301, 'POST', b'{}'), (303, 'POST', b'{}'), (307, 'POST', b'{}')):
            fake = FakeHTTPS(status)
            with mock.patch.object(zc, '_OPENER', zc.build_opener(fake)):
                got, headers, _ = zc.urllib_transport(method, 'https://zernio.com/api/v1/posts', auth, body)
            self.assertEqual(got, status)
            self.assertEqual(headers['location'], 'https://evil.example/steal')
            self.assertEqual([s[1] for s in fake.seen], ['zernio.com'], status)

    def test_redirect_on_create_is_a_classified_error(self):
        fake = FakeHTTPS(302)
        with mock.patch.object(zc, '_OPENER', zc.build_opener(fake)):
            c = zc.Client(key_getter=lambda: KEY)
            with self.assertRaises(zc.ZernioError) as caught:
                c.create_post({'content': 'x'}, 'eng-zernio-j-v1')
        self.assertEqual((caught.exception.kind, caught.exception.status), ('redirect', 302))
        self.assertEqual(len(fake.seen), 1)

    def test_content_types(self):
        self.assertEqual(zc.content_type_for('a.MP4'), 'video/mp4')
        self.assertEqual(zc.content_type_for('a.jpeg'), 'image/jpeg')
        with self.assertRaises(ValueError):
            zc.content_type_for('a.gif')


if __name__ == '__main__':
    unittest.main()
