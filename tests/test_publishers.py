"""Dry run is the default; Zernio sends only with --live AND a cleared hold AND every other gate."""
import json
from datetime import datetime, timedelta, timezone

from engine import approval, items, ledger, publish
from engine.publishers import DryRunPublisher, Publisher, PublishRefused, for_route
from engine.publishers import zernio_client as zc
from engine.publishers.zernio import ZernioPublisher
from tests.helpers import HomeCase

FUTURE = (datetime.now(timezone.utc) + timedelta(days=2)).replace(minute=0, second=0, microsecond=0).isoformat()
ZERNIO_CFG = {'default': 'dry_run', 'routes': {'instagram': 'zernio'},
              'zernio': {'accounts': {'instagram': 'acct-instagram-fixture'}}}


class Transport:
    def __init__(self, ledger_db=None):
        self.calls = []
        self.ledger_db = ledger_db
        self.states_seen = []

    def __call__(self, method, url, headers, body=None, timeout=None):
        if hasattr(body, 'read'):
            body = body.read()
        if self.ledger_db is not None:
            self.states_seen.append([r[0] for r in self.ledger_db.execute(
                'SELECT state FROM events ORDER BY id DESC LIMIT 1')])
        self.calls.append((method, url))
        if url.endswith('/media/presign'):
            return 200, {}, json.dumps({'uploadUrl': 'https://storage.example/u?sig=1',
                                        'publicUrl': 'https://media.example/x.mp4'}).encode()
        if method == 'PUT':
            return 200, {}, b''
        return 201, {}, json.dumps({'post': {'_id': 'post-1', 'status': 'scheduled'}}).encode()


class PublishCase(HomeCase):
    def setUp(self):
        super().setUp()
        self.b = self.make_brand('a', platforms=['instagram'], publisher=ZERNIO_CFG)
        self.add_clip(self.b, 'song', title='Song', caption='Exact words.')
        items.ingest(self.b)
        cat = items.load(self.b)
        self.item_id = next(iter(cat['items']))
        cat['items'][self.item_id]['scheduled_at'] = FUTURE
        items.save(self.b, cat)
        approval.decide(self.b, self.item_id, 'yes', self.digest())
        self.db = ledger.connect(ledger.path_for(self.b))
        self.addCleanup(self.db.close)

    def digest(self):
        return approval.package_digest(approval.package(self.b, items.get(self.b, self.item_id)))

    def zernio(self, transport=None):
        transport = transport or Transport(self.db)
        client = zc.Client(key_getter=lambda: 'fake-key-for-tests', transport=transport)
        return ZernioPublisher(self.b, client=client, db=self.db), transport

    def prepared(self, pub):
        return pub.prepare(self.b, items.get(self.b, self.item_id), 'instagram')


class DryRunTests(PublishCase):
    def test_every_route_defaults_to_dry_run(self):
        b = self.make_brand('plain')
        self.assertEqual({b.route(p) for p in ('instagram', 'tiktok', 'youtube')}, {'dry_run'})
        self.assertIsInstance(for_route(b, 'dry_run'), DryRunPublisher)
        self.assertIsInstance(DryRunPublisher(b), Publisher)
        self.assertIsInstance(ZernioPublisher(b), Publisher)

    def test_dry_run_writes_preview_and_never_sends_even_with_live(self):
        b = self.make_brand('d')
        self.add_sidecar(b, 'x', title='X', caption='Words.')
        items.ingest(b)
        cat = items.load(b)
        item_id = next(iter(cat['items']))
        cat['items'][item_id]['scheduled_at'] = FUTURE
        items.save(b, cat)
        approval.decide(b, item_id, 'yes', approval.package_digest(approval.package(b, items.get(b, item_id))))
        results = publish.run(b, live=True)
        self.assertEqual(len(results), 2)
        for r in results:
            self.assertTrue(r['ok'])
            self.assertTrue(r['result']['dry_run'])
            self.assertFalse(r['result']['sent'])
        self.assertEqual(len(list((b.data/'dry-run').glob('*.json'))), 2)
        db = ledger.connect(ledger.path_for(b))
        self.assertEqual(ledger.overview(db)['jobs'], [])      # dry run reserves nothing
        db.close()

    def test_unapproved_items_are_skipped(self):
        b = self.make_brand('u')
        self.add_sidecar(b, 'x', title='X', caption='Words.')
        items.ingest(b)
        self.assertEqual(publish.run(b), [])

    def test_changed_caption_is_refused_at_publish(self):
        items.set_caption(self.b, self.item_id, 'Different words.')
        approval_rec = approval.latest_decisions(self.b)[self.item_id]
        self.assertEqual(approval_rec['decision'], 'yes')
        with self.assertRaisesRegex(PublishRefused, 'changed caption'):
            DryRunPublisher(self.b).prepare(self.b, items.get(self.b, self.item_id), 'instagram')


class ZernioGateTests(PublishCase):
    def test_refuses_without_live_even_when_hold_cleared(self):
        ledger.clear_hold(self.db, 'test')
        pub, t = self.zernio()
        with self.assertRaisesRegex(PublishRefused, '--live'):
            pub.submit(self.prepared(pub))
        with self.assertRaisesRegex(PublishRefused, '--live'):
            pub.submit(self.prepared(pub), live='yes')     # truthy is not enough
        self.assertEqual(t.calls, [])

    def test_hold_blocks_sending_by_default(self):
        pub, t = self.zernio()
        self.assertTrue(ledger.posting_held(self.db))
        with self.assertRaisesRegex(PublishRefused, 'on hold'):
            pub.submit(self.prepared(pub), live=True)
        self.assertEqual(t.calls, [])
        self.assertEqual(ledger.overview(self.db)['jobs'], [])

    def test_reset_hold_blocks_again(self):
        ledger.clear_hold(self.db, 'go')
        ledger.set_hold(self.db, 'stop')
        pub, t = self.zernio()
        with self.assertRaisesRegex(PublishRefused, 'on hold'):
            pub.submit(self.prepared(pub), live=True)
        self.assertEqual(t.calls, [])

    def test_cap_zero_blocks(self):
        b = self.make_brand('c', platforms=['instagram'], publisher=ZERNIO_CFG, caps={'instagram': 0})
        db = ledger.connect(ledger.path_for(b))
        ledger.clear_hold(db, 'go')
        pub = ZernioPublisher(b, client=zc.Client(key_getter=lambda: 'k', transport=Transport()), db=db)
        prepared = {'platform': 'instagram', 'scheduled_at': FUTURE, 'item_id': 'x', 'approval_digest': 'd'}
        with self.assertRaisesRegex(PublishRefused, 'cap for instagram is 0'):
            pub.submit(prepared, live=True)
        db.close()

    def test_approval_change_after_prepare_blocks(self):
        ledger.clear_hold(self.db, 'go')
        pub, t = self.zernio()
        prepared = self.prepared(pub)
        items.set_caption(self.b, self.item_id, 'Edited after prepare.')
        with self.assertRaisesRegex(PublishRefused, 'no longer matches'):
            pub.submit(prepared, live=True)
        self.assertEqual(t.calls, [])

    def test_missing_account_refused_at_prepare(self):
        b = self.make_brand('n', platforms=['instagram'], publisher={'routes': {'instagram': 'zernio'}})
        self.add_sidecar(b, 'x', title='X', caption='c')
        items.ingest(b)
        cat = items.load(b)
        item = next(iter(cat['items'].values()))
        item['scheduled_at'] = FUTURE
        items.save(b, cat)
        approval.decide(b, item['id'], 'yes', approval.package_digest(approval.package(b, item)))
        with self.assertRaisesRegex(PublishRefused, 'No Zernio account'):
            ZernioPublisher(b).prepare(b, item, 'instagram')

    def test_all_gates_pass_reserves_attempt_before_any_request(self):
        ledger.clear_hold(self.db, 'owner go')
        pub, t = self.zernio()
        out = pub.submit(self.prepared(pub), live=True)
        self.assertTrue(out['sent'])
        self.assertEqual(out['post_id'], 'post-1')
        self.assertEqual([c[0] for c in t.calls], ['POST', 'PUT', 'POST'])
        self.assertTrue(all(s == ['attempting'] for s in t.states_seen), t.states_seen)
        job = ledger.overview(self.db)['jobs'][0]
        self.assertEqual(job['latest_event']['state'], 'receipt_recorded')
        with self.assertRaisesRegex(PublishRefused, 'already has 1/1'):
            pub.submit(self.prepared(pub), live=True)          # daily cap used up

    def test_ambiguous_failure_is_unknown_and_blocks_retry(self):
        ledger.clear_hold(self.db, 'go')

        def boom(method, url, headers, body=None, timeout=None):
            raise zc.ZernioError('transport', message='TimeoutError')
        pub, _ = self.zernio(transport=boom)
        with self.assertRaisesRegex(PublishRefused, 'unknown'):
            pub.submit(self.prepared(pub), live=True)
        self.assertEqual(ledger.overview(self.db)['jobs'][0]['latest_event']['state'], 'unknown')
        with self.assertRaises(PublishRefused):
            pub.submit(self.prepared(pub), live=True)

    def test_publish_run_with_live_respects_hold(self):
        pub, t = self.zernio()
        results = publish.run(self.b, live=True, publisher_kwargs={'zernio': {'client': pub.client, 'db': self.db}})
        self.assertEqual(len(results), 1)
        self.assertFalse(results[0]['ok'])
        self.assertIn('on hold', results[0]['refused'])
        self.assertEqual(t.calls, [])
