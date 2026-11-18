"""Ported from the private engine's ops-ledger tests, plus the default-on posting hold."""
import json
from pathlib import Path
import tempfile
import threading
import unittest

from engine import ledger as ops

ACCOUNT = '@demo_account'


class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.db = ops.connect(self.root/'ops.sqlite3')
        ops.clear_hold(self.db, 'test fixture: attempts allowed')

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def job(self, account=ACCOUNT, payload=None):
        return ops.create_job(self.db, 'post', account, payload or {'asset_hash': 'abc', 'caption': 'exact'})

    def test_stable_identity_includes_account_and_exact_payload(self):
        a = self.job(); b = self.job(); c = self.job('@other'); d = self.job(payload={'asset_hash': 'abc', 'caption': 'changed'})
        self.assertEqual(a['job_id'], b['job_id'])
        self.assertTrue(b['existing'])
        self.assertEqual(len({a['job_id'], c['job_id'], d['job_id']}), 3)

    def test_unknown_kinds_and_publishing_are_not_jobs(self):
        for kind in ('instagram_account_status', 'publishing'):
            with self.assertRaises(ValueError):
                ops.create_job(self.db, kind, ACCOUNT, {})

    def test_two_connections_cannot_reserve_same_attempt(self):
        job = self.job()['job_id']
        other = ops.connect(self.root/'ops.sqlite3')
        try:
            ops.begin(self.db, job, 'test authorization reference')
            with self.assertRaises(ValueError):
                ops.begin(other, job, 'same authorization')
        finally:
            other.close()

    def test_unknown_outcome_blocks_retry_until_reconciled(self):
        job = self.job()['job_id']
        a = ops.begin(self.db, job, 'test reference')
        ops.receipt(self.db, job, a['attempt_id'], 'unknown', {'reason': 'timeout'})
        with self.assertRaises(ValueError):
            ops.begin(self.db, job, 'retry')
        ops.reconcile(self.db, job, a['attempt_id'], True, {'native_check': 'fixture: no matching post'})
        b = ops.begin(self.db, job, 'same exact reference')
        self.assertNotEqual(a['attempt_id'], b['attempt_id'])

    def test_stale_reconciliation_cannot_clear_a_new_attempt(self):
        job = self.job()['job_id']
        a = ops.begin(self.db, job, 'test reference')
        ops.receipt(self.db, job, a['attempt_id'], 'unknown', {'reason': 'timeout'})
        ops.reconcile(self.db, job, a['attempt_id'], True, {'native_check': 'no post'})
        b = ops.begin(self.db, job, 'same reference')
        with self.assertRaises(ValueError):
            ops.reconcile(self.db, job, a['attempt_id'], True, {'native_check': 'stale A observation'})
        self.assertEqual(json.loads(ops.latest(self.db, job)['detail'])['attempt_id'], b['attempt_id'])
        with self.assertRaises(ValueError):
            ops.begin(self.db, job, 'third attempt')

    def test_concurrent_planning_returns_one_identity_without_errors(self):
        barrier = threading.Barrier(2); results = []; errors = []

        def worker():
            db = ops.connect(self.root/'ops.sqlite3')
            try:
                barrier.wait(timeout=5)
                results.append(ops.create_job(db, 'post', ACCOUNT, {'asset_hash': 'same'}))
            except Exception as exc:
                errors.append(exc)
            finally:
                db.close()
        threads = [threading.Thread(target=worker) for _ in range(2)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=10)
        self.assertFalse(errors)
        self.assertEqual(results[0]['job_id'], results[1]['job_id'])
        self.assertEqual(self.db.execute('SELECT count(*) FROM jobs').fetchone()[0], 1)

    def test_wrong_attempt_receipt_is_atomic(self):
        job = self.job()['job_id']
        ops.begin(self.db, job, 'test reference')
        with self.assertRaises(ValueError):
            ops.receipt(self.db, job, 'other', 'receipt_recorded', {'id': 'post'})
        self.assertEqual(ops.latest(self.db, job)['state'], 'attempting')

    def test_receipt_is_never_auto_promoted_to_native_verification(self):
        job = self.job()['job_id']
        a = ops.begin(self.db, job, 'test reference')
        ops.receipt(self.db, job, a['attempt_id'], 'receipt_recorded', {'post_id': 'fixture'})
        report = ops.overview(self.db)
        self.assertFalse(report['jobs'][0]['latest_event']['detail']['native_verified_by_ledger'])
        with self.assertRaises(ValueError):
            ops.begin(self.db, job, 'retry')

    def test_scope_labels_prevent_fixture_becoming_live_proof(self):
        ops.record_check(self.db, 'engagement', 'fixture', 'pass', 'temporary account fixture', {'test': 'ok'})
        self.assertIn('fixture', [c['scope'] for c in ops.overview(self.db)['checks']])
        with self.assertRaises(ValueError):
            ops.record_check(self.db, 'engagement', 'all_verified', 'pass', 'account', {'test': 'ok'})

    def test_cancel_planned_job_is_terminal(self):
        job = self.job()['job_id']
        self.assertEqual(ops.cancel(self.db, job, 'route changed'), {'job_id': job, 'cancelled': True})
        with self.assertRaisesRegex(ValueError, 'cancelled'):
            ops.begin(self.db, job, 'any reference')
        with self.assertRaises(ValueError):
            ops.cancel(self.db, job, 'again')
        again = self.job()
        self.assertEqual((again['job_id'], again['existing']), (job, True))
        self.assertTrue(ops.overview(self.db)['jobs'][0]['terminal'])

    def test_cancel_is_refused_after_any_attempt(self):
        job = self.job()['job_id']
        ops.begin(self.db, job, 'ref')
        with self.assertRaisesRegex(ValueError, 'never attempted'):
            ops.cancel(self.db, job, 'withdraw')

    def test_cancel_needs_a_known_job_and_a_reason(self):
        job = self.job()['job_id']
        with self.assertRaises(ValueError):
            ops.cancel(self.db, 'missing', 'reason')
        for reason in ('', ' ', 'x'*2001, None):
            with self.assertRaises(ValueError):
                ops.cancel(self.db, job, reason)


class HoldTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = ops.connect(Path(self.tmp.name)/'ops.sqlite3')

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_a_fresh_ledger_is_held(self):
        self.assertTrue(ops.posting_held(self.db))
        self.assertIn(ops.POSTING_HOLD, ops.tripped_breakers(self.db))
        job = ops.create_job(self.db, 'post', ACCOUNT, {'x': 1})['job_id']
        with self.assertRaisesRegex(ValueError, 'on hold'):
            ops.begin(self.db, job, 'approval a-1')
        self.assertEqual(ops.latest(self.db, job)['state'], 'planned')

    def test_clear_needs_a_reason_and_hold_can_be_reset(self):
        with self.assertRaises(ValueError):
            ops.clear_hold(self.db, ' ')
        ops.clear_hold(self.db, 'owner said go')
        self.assertFalse(ops.posting_held(self.db))
        ops.set_hold(self.db, 'pause for review')
        self.assertTrue(ops.posting_held(self.db))

    def test_named_breaker_blocks_only_when_tripped(self):
        ops.clear_hold(self.db, 'go')
        job = ops.create_job(self.db, 'post', ACCOUNT, {'x': 2})['job_id']
        ops.trip(self.db, 'instagram', 'rate limit spike')
        with self.assertRaisesRegex(ValueError, 'Breaker instagram'):
            ops.begin(self.db, job, 'ref', breakers=('instagram',))
        ops.clear(self.db, 'instagram', 'recovered')
        self.assertTrue(ops.begin(self.db, job, 'ref', breakers=('instagram',))['attempt_id'])


if __name__ == '__main__':
    unittest.main()
