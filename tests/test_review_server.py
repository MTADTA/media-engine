"""Loopback-only review server: token (CSRF), Host check, JSON-only, decisions bound to the shown package."""
import http.client
import json
import threading

from engine import approval, items
from engine.review.server import make_server
from tests.helpers import HomeCase


class ReviewServerTests(HomeCase):
    def setUp(self):
        super().setUp()
        from unittest import mock
        mock.patch.stopall()           # this test needs real loopback sockets; network mocks are re-added below
        self.b = self.make_brand('a')
        self.other = self.make_brand('other')
        self.add_clip(self.b, 'song', title='Song', caption='Words.')
        self.add_clip(self.other, 'secret', title='Other brand', caption='x')
        items.ingest(self.b)
        items.ingest(self.other)
        cat = items.load(self.b)
        self.item_id = next(iter(cat['items']))
        cat['items'][self.item_id]['scheduled_at'] = '2030-01-01T18:00:00+00:00'
        items.save(self.b, cat)
        self.server = make_server(self.b, 0)
        self.port = self.server.server_address[1]
        self.assertEqual(self.server.server_address[0], '127.0.0.1')
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def req(self, method, path, body=None, headers=None, token=True, host=None):
        conn = http.client.HTTPConnection('127.0.0.1', self.port, timeout=5)
        h = {'Host': host or f'127.0.0.1:{self.port}'}
        if token:
            h['X-Engine-Token'] = self.server.token
        data = None
        if body is not None:
            data = body if isinstance(body, bytes) else json.dumps(body).encode()
            h['Content-Type'] = 'application/json'
        h.update(headers or {})
        conn.request(method, path, body=data, headers=h)
        r = conn.getresponse()
        raw = r.read()
        conn.close()
        try:
            payload = json.loads(raw)
        except ValueError:
            payload = raw.decode('utf-8', 'replace')
        return r.status, payload, r

    def test_page_embeds_token_and_security_headers(self):
        status, page, r = self.req('GET', '/', token=False)
        self.assertEqual(status, 200)
        self.assertIn(self.server.token, page)
        self.assertIn("default-src 'self'", r.getheader('Content-Security-Policy'))
        self.assertEqual(r.getheader('X-Frame-Options'), 'DENY')
        self.assertIn("media-src 'self' blob:", r.getheader('Content-Security-Policy'))   # app.js plays blob: URLs
        self.assertEqual(self.req('GET', '/static/app.js', token=False)[0], 200)

    def test_api_needs_token(self):
        self.assertEqual(self.req('GET', '/api/queue', token=False)[0], 403)
        self.assertEqual(self.req('GET', '/api/queue', headers={'X-Engine-Token': 'wrong'})[0], 403)
        status, data, _ = self.req('GET', '/api/queue')
        self.assertEqual(status, 200)
        self.assertEqual([q['item']['title'] for q in data['queue']], ['Song'])

    def test_foreign_host_header_refused(self):
        self.assertEqual(self.req('GET', '/', host='evil.example')[0], 421)
        self.assertEqual(self.req('GET', '/', host=f'localhost:{self.port}')[0], 200)

    def test_post_rules(self):
        self.assertEqual(self.req('POST', '/api/decision', b'x=1', headers={'Content-Type': 'text/plain'})[0], 415)
        self.assertEqual(self.req('POST', '/api/decision', {'a': 1}, token=False)[0], 403)
        self.assertEqual(self.req('POST', '/api/decision', {'a': 1}, headers={'Origin': 'https://evil.example'})[0], 403)
        self.assertEqual(self.req('POST', '/api/decision', {'a': 'x'*70000})[0], 413)
        self.assertEqual(self.req('PUT', '/api/decision', {})[0], 405)

    def test_decision_bound_to_shown_digest(self):
        _, data, _ = self.req('GET', '/api/queue')
        digest = data['queue'][0]['digest']
        status, out, _ = self.req('POST', '/api/caption', {'item_id': self.item_id, 'caption': 'New words.'})
        self.assertEqual(status, 200)
        status, out, _ = self.req('POST', '/api/decision', {'item_id': self.item_id, 'decision': 'yes', 'digest': digest})
        self.assertEqual(status, 409)
        self.assertIn('changed since you opened', out['error'])
        _, data, _ = self.req('GET', '/api/queue')
        status, out, _ = self.req('POST', '/api/decision', {'item_id': self.item_id, 'decision': 'yes',
                                                            'digest': data['queue'][0]['digest']})
        self.assertEqual(status, 200)
        approval.verify(self.b, items.get(self.b, self.item_id))

    def test_media_needs_token_and_stays_in_brand(self):
        self.assertEqual(self.req('GET', f'/media/{self.item_id}', token=False)[0], 403)
        status, body, r = self.req('GET', f'/media/{self.item_id}')
        self.assertEqual((status, r.getheader('Content-Type')), (200, 'video/mp4'))
        other_id = next(iter(items.load(self.other)['items']))
        self.assertEqual(self.req('GET', f'/media/{other_id}')[0], 404)
        self.assertEqual(self.req('GET', '/media/..%2F..%2Fbrand.json')[0], 404)
