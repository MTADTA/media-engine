"""Durable operations ledger: jobs, attempts, receipts, reconciliation, breakers and the posting hold.

Ported from the private engine's ops ledger. One SQLite file per brand
(``brands/<slug>/data/ops.sqlite3``), so brands never share state.

The ledger does not send, post or grant approval. A publisher must reserve an attempt
with ``begin()`` before any mutation, and reconcile an unknown outcome before retrying.

**The posting hold is ON by default.** A brand that has never recorded a hold decision is
held; only an explicit ``clear_hold()`` (with a reason) lets ``begin()`` reserve anything.
"""
import json
from pathlib import Path
import sqlite3
import uuid

from engine.util import digest, iso

KINDS = {'post', 'metrics_read', 'review', 'engagement',
         # Not a job kind: the capability the posting hold and breakers are recorded under.
         'publishing'}
SCOPES = {'local_check', 'fixture', 'live_read', 'external_receipt', 'native_observation', 'operator'}
OUTCOMES = {'pass', 'fail', 'blocked', 'unknown'}
TERMINAL_STATES = ('cancelled',)
CANCELLED_REFUSAL = 'Job was cancelled before any attempt; it is terminal and is never attempted'
POSTING_HOLD = 'breaker:posting_hold'
HOLD_REFUSAL = 'All posting is on hold (breaker:posting_hold); nothing was attempted. Clear the hold explicitly first.'
SCHEMA = '''
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,fingerprint TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,account TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,job TEXT REFERENCES jobs(id),state TEXT NOT NULL,detail TEXT NOT NULL,at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS checks(id INTEGER PRIMARY KEY,capability TEXT NOT NULL,scope TEXT NOT NULL,outcome TEXT NOT NULL,subject TEXT NOT NULL,evidence TEXT NOT NULL,at TEXT NOT NULL);
'''


def path_for(brand):
    return brand.data/'ops.sqlite3'


def connect(path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    db.executescript(SCHEMA)
    return db


def event(db, job, state, detail):
    db.execute('INSERT INTO events(job,state,detail,at) VALUES(?,?,?,?)', (job, state, json.dumps(detail), iso()))


def create_job(db, kind, account, payload):
    if kind not in KINDS or kind == 'publishing' or not isinstance(account, str) or not account.strip() \
            or len(account) > 256 or not isinstance(payload, dict):
        raise ValueError('Known job kind, exact account label and object payload required')
    if len(json.dumps(payload)) > 100000:
        raise ValueError('Payload too large; use artifact references')
    fp = digest({'kind': kind, 'account': account, 'payload': payload})
    with db:
        ident = uuid.uuid4().hex
        inserted = db.execute('INSERT INTO jobs VALUES(?,?,?,?,?,?) ON CONFLICT(fingerprint) DO NOTHING',
                              (ident, fp, kind, account, json.dumps(payload), iso())).rowcount
        if not inserted:
            row = db.execute('SELECT id FROM jobs WHERE fingerprint=?', (fp,)).fetchone()
            return {'job_id': row['id'], 'existing': True, 'fingerprint': fp}
        event(db, ident, 'planned', {'execution_authorized': False})
    return {'job_id': ident, 'existing': False, 'fingerprint': fp}


def latest(db, ident):
    if db.execute('SELECT 1 FROM jobs WHERE id=?', (ident,)).fetchone() is None:
        raise ValueError('Unknown job')
    return db.execute('SELECT * FROM events WHERE job=? ORDER BY id DESC LIMIT 1', (ident,)).fetchone()


# ---------------------------------------------------------------- breakers and the posting hold

def _latest_check(db, subject):
    return db.execute('SELECT outcome, evidence, at FROM checks WHERE subject=? ORDER BY id DESC LIMIT 1',
                      (subject,)).fetchone()


def posting_held(db):
    """True unless the latest hold decision is an explicit clear. No record at all means held."""
    row = _latest_check(db, POSTING_HOLD)
    return row is None or row['outcome'] == 'blocked'


def breaker_tripped(db, name):
    """Named breakers (other than the hold) are open only once tripped."""
    row = _latest_check(db, 'breaker:'+name)
    return row is not None and row['outcome'] == 'blocked'


def trip(db, name, reason):
    subject = name if name.startswith('breaker:') else 'breaker:'+name
    record_check(db, 'publishing', 'operator', 'blocked', subject, {'reason': _reason(reason)})


def clear(db, name, reason):
    subject = name if name.startswith('breaker:') else 'breaker:'+name
    record_check(db, 'publishing', 'operator', 'pass', subject, {'reason': _reason(reason)})


def set_hold(db, reason):
    trip(db, POSTING_HOLD, reason)


def clear_hold(db, reason):
    clear(db, POSTING_HOLD, reason)


def tripped_breakers(db):
    rows = db.execute("SELECT subject FROM checks WHERE subject LIKE 'breaker:%' GROUP BY subject").fetchall()
    out = [r['subject'] for r in rows if _latest_check(db, r['subject'])['outcome'] == 'blocked']
    if posting_held(db) and POSTING_HOLD not in out:
        out.insert(0, POSTING_HOLD)
    return sorted(out)


def _reason(reason):
    if not isinstance(reason, str) or not reason.strip() or len(reason) > 2000:
        raise ValueError('Record a reason (1-2000 characters)')
    return reason.strip()


# ---------------------------------------------------------------- attempts

def begin(db, ident, authorization_reference, breakers=()):
    if posting_held(db):
        raise ValueError(HOLD_REFUSAL)
    for name in breakers:
        if breaker_tripped(db, name):
            raise ValueError('Breaker '+name+' is tripped; nothing was attempted')
    if not isinstance(authorization_reference, str) or not authorization_reference.strip() \
            or len(authorization_reference) > 2000:
        raise ValueError('Record the actual authorization reference before attempting an action')
    db.execute('BEGIN IMMEDIATE')
    try:
        previous = latest(db, ident)
        if previous['state'] in TERMINAL_STATES:
            raise ValueError(CANCELLED_REFUSAL)
        if previous['state'] not in ('planned', 'reconciled_not_executed'):
            raise ValueError('Attempt already exists; reconcile it rather than retrying')
        attempt = uuid.uuid4().hex
        event(db, ident, 'attempting', {'attempt_id': attempt, 'authorization_reference': authorization_reference,
                                        'approval_validated_by_ledger': False})
        db.commit()
        return {'attempt_id': attempt, 'job_id': ident, 'ledger_only': True}
    except Exception:
        db.rollback()
        raise


def receipt(db, ident, attempt, outcome, evidence):
    if outcome not in ('receipt_recorded', 'failed', 'unknown') or not isinstance(evidence, dict) or not evidence:
        raise ValueError('Record a receipt, failure or unknown outcome with evidence')
    db.execute('BEGIN IMMEDIATE')
    try:
        previous = latest(db, ident)
        detail = json.loads(previous['detail'])
        if previous['state'] != 'attempting' or detail['attempt_id'] != attempt:
            raise ValueError('Receipt does not match the current reserved attempt')
        event(db, ident, outcome, {'attempt_id': attempt, 'evidence': evidence, 'native_verified_by_ledger': False})
        db.commit()
    except Exception:
        db.rollback()
        raise


def reconcile(db, ident, attempt, not_executed, evidence):
    if not evidence or not isinstance(evidence, dict):
        raise ValueError('Reconciliation evidence required')
    db.execute('BEGIN IMMEDIATE')
    try:
        previous = latest(db, ident)
        if previous['state'] not in ('attempting', 'unknown', 'failed', 'receipt_recorded'):
            raise ValueError('No attempt needs reconciliation')
        if json.loads(previous['detail']).get('attempt_id') != attempt:
            raise ValueError('Stale reconciliation: evidence must match the current attempt')
        event(db, ident, 'reconciled_not_executed' if not_executed else 'reconciled_observation',
              {'attempt_id': attempt, 'evidence': evidence, 'operator_assertion': True,
               'native_verified_by_ledger': False})
        db.commit()
    except Exception:
        db.rollback()
        raise


def cancel(db, ident, reason):
    """Withdraw a job that is still 'planned' (never attempted). Terminal; refused after any attempt."""
    reason = _reason(reason)
    db.execute('BEGIN IMMEDIATE')
    try:
        previous = latest(db, ident)
        if previous['state'] != 'planned':
            raise ValueError('Only a planned job that was never attempted can be cancelled (latest state: '
                             + previous['state']+')')
        event(db, ident, 'cancelled', {'reason': reason, 'execution_authorized': False, 'terminal': True})
        db.commit()
        return {'job_id': ident, 'cancelled': True}
    except Exception:
        db.rollback()
        raise


def record_check(db, capability, scope, outcome, subject, evidence):
    if capability not in KINDS or scope not in SCOPES or outcome not in OUTCOMES or not str(subject).strip() \
            or not isinstance(evidence, dict) or not evidence:
        raise ValueError('Capability, scope, outcome, subject and evidence are required')
    with db:
        db.execute('INSERT INTO checks(capability,scope,outcome,subject,evidence,at) VALUES(?,?,?,?,?,?)',
                   (capability, scope, outcome, subject, json.dumps(evidence), iso()))


def overview(db):
    checks = [dict(r) for r in db.execute('SELECT * FROM checks ORDER BY id')]
    for row in checks:
        row['evidence'] = json.loads(row['evidence'])
    jobs = []
    for row in db.execute('SELECT id,kind,account,created_at FROM jobs ORDER BY created_at'):
        item = dict(row)
        item['latest_event'] = dict(latest(db, row['id']))
        item['latest_event']['detail'] = json.loads(item['latest_event']['detail'])
        item['terminal'] = item['latest_event']['state'] in TERMINAL_STATES
        jobs.append(item)
    return {'generated_at': iso(), 'posting_held': posting_held(db), 'breakers': tripped_breakers(db),
            'checks': checks, 'jobs': jobs}
