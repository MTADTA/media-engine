"""Zernio publisher: guarded, ledgered, exact-time posts through the official API.

``submit`` refuses (and sends nothing) unless every gate passes, in this order:

1. ``live=True`` was given explicitly (CLI: ``--live``).
2. The brand's posting hold is cleared (it is ON by default) and no ``zernio`` or platform breaker is tripped.
3. The platform's daily cap is above 0 and not yet used up for that local day.
4. The approval still matches the exact package (media hash re-checked on disk).
5. The brand config names a Zernio account for the platform and a key is available.

Then it plans a ledger job and reserves an attempt (``ledger.begin``) *before* any request,
records a receipt or an ``unknown`` outcome after, and refuses to retry an unknown outcome
until it is reconciled.
"""
import json

from engine import PRODUCT_NAME, approval, items as catalog_mod, ledger
from engine.publishers import PublishRefused, base_prepare
from engine.publishers import zernio_client as zc
from engine.util import utc

MEDIA_TYPES = {'video/mp4': 'video', 'video/quicktime': 'video', 'video/x-m4v': 'video'}


class ZernioPublisher:
    name = 'zernio'

    def __init__(self, brand, client=None, db=None):
        self.brand = brand
        cfg = (brand.publisher.get('zernio') or {})
        self.accounts = cfg.get('accounts') or {}
        self.service = cfg.get('keychain_service') or zc.KEYCHAIN_SERVICE
        self._client = client
        self.db = db

    @property
    def client(self):
        if self._client is None:
            self._client = zc.Client(key_getter=lambda: zc.read_key(service=self.service))
        return self._client

    def _db(self):
        if self.db is None:
            self.db = ledger.connect(ledger.path_for(self.brand))
        return self.db

    def prepare(self, brand, item, platform):
        prepared = base_prepare(brand, item, platform)
        account = self.accounts.get(platform)
        if not account:
            raise PublishRefused(f'No Zernio account configured for {platform} (brand.json publisher.zernio.accounts)')
        prepared['zernio_account_id'] = account
        prepared['idempotency_key'] = f"{PRODUCT_NAME}-{brand.slug}-{platform}-{prepared['approval_digest'][:40]}"
        return prepared

    def _used_today(self, db, platform, scheduled_at):
        day = utc(scheduled_at).astimezone(self.brand.tz).date().isoformat()
        n = 0
        for job in ledger.overview(db)['jobs']:
            if job['account'] != f'zernio:{platform}':
                continue
            row = db.execute('SELECT payload FROM jobs WHERE id=?', (job['id'],)).fetchone()
            payload = json.loads(row['payload'])
            if payload.get('local_day') == day and job['latest_event']['state'] not in ('planned', 'cancelled',
                                                                                       'reconciled_not_executed'):
                n += 1
        return n, day

    def submit(self, prepared, live=False):
        if live is not True:
            raise PublishRefused('Not sent: Zernio needs an explicit --live (live=True)')
        db = self._db()
        platform = prepared['platform']
        if ledger.posting_held(db):
            raise PublishRefused(ledger.HOLD_REFUSAL)
        cap = self.brand.cap(platform)
        if cap == 0:
            raise PublishRefused(f'Not sent: the daily cap for {platform} is 0')
        used, day = self._used_today(db, platform, prepared['scheduled_at'])
        if used >= cap:
            raise PublishRefused(f'Not sent: {platform} already has {used}/{cap} posts on {day}')
        item = catalog_mod.get(self.brand, prepared['item_id'])
        try:
            rec = approval.verify(self.brand, item)
        except approval.ApprovalError as exc:
            raise PublishRefused(str(exc)) from None
        if rec['digest'] != prepared['approval_digest']:
            raise PublishRefused('Approval changed after prepare; prepare again')
        try:
            self.client.ready()
        except zc.KeyUnavailable as exc:
            raise PublishRefused(str(exc)) from None
        job = ledger.create_job(db, 'post', f'zernio:{platform}',
                                {'item_id': prepared['item_id'], 'approval_digest': prepared['approval_digest'],
                                 'platform': platform, 'local_day': day})
        try:
            attempt = ledger.begin(db, job['job_id'], 'approval:'+prepared['approval_digest'],
                                   breakers=('zernio', platform))['attempt_id']
        except ValueError as exc:
            raise PublishRefused(str(exc)) from None
        try:
            media_urls = []
            if prepared.get('media'):
                path = catalog_mod.media_path(self.brand, item)
                ctype = zc.content_type_for(path)
                signed = self.client.presign(path.name, ctype, path.stat().st_size)
                self.client.upload(signed['uploadUrl'], path, ctype)
                media_urls.append({'type': MEDIA_TYPES.get(ctype, 'image'), 'url': signed['publicUrl']})
            body = {'content': prepared['caption'], 'mediaItems': media_urls,
                    'platforms': [{'platform': platform, 'accountId': prepared['zernio_account_id']}],
                    'scheduledFor': prepared['scheduled_at'], 'timezone': prepared['timezone'],
                    'metadata': {'job_id': job['job_id'], 'item_id': prepared['item_id']}}
            out = self.client.create_post(body, prepared['idempotency_key'])
        except zc.ZernioError as exc:
            ambiguous = exc.kind in ('transport', 'server', 'redirect', 'idempotency_conflict', 'malformed_response')
            ledger.receipt(db, job['job_id'], attempt, 'unknown' if ambiguous else 'failed', exc.evidence())
            raise PublishRefused(f'Zernio {exc.kind}; outcome recorded as '
                                 + ('unknown (reconcile before retrying)' if ambiguous else 'failed')) from None
        post = (out['data'] or {}).get('post') or {}
        evidence = {'http_status': out['status'], 'post_id': post.get('_id'), 'status': post.get('status')}
        ledger.receipt(db, job['job_id'], attempt, 'receipt_recorded', evidence)
        return {'dry_run': False, 'sent': True, 'route': self.name, 'job_id': job['job_id'], **evidence}

    def status(self, receipt):
        return self.client.get_post(receipt['post_id'])['data']
