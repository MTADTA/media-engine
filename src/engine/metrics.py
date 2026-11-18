"""Metrics store: post identities and append-only metric snapshots, one SQLite file per brand.

Rewritten small from the private engine's performance store, keeping its conventions:

- Every metric is ``{value, precision, display_text, availability}``. Unavailable is ``None``, never 0.
  A rounded UI reading ("1.2K") keeps ``precision: display_rounded``.
- Snapshots are append-only. A correction is a new snapshot with ``supersedes``; nothing is updated or deleted.
- A window value (24h, 72h, 7d) comes from the nearest read within tolerance; otherwise it is
  interpolated between the two bracketing reads and flagged ``interpolated``. Never extrapolated, never stored.
"""
from datetime import timedelta
import json
from pathlib import Path
import sqlite3
import uuid

from engine.util import iso, utc

SCHEMA = '''
CREATE TABLE IF NOT EXISTS posts(post_key TEXT PRIMARY KEY, item_id TEXT, platform TEXT NOT NULL,
  native_id TEXT, published_at TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS snapshots(snapshot_id TEXT PRIMARY KEY, post_key TEXT NOT NULL REFERENCES posts(post_key),
  read_at TEXT NOT NULL, source TEXT NOT NULL, metrics TEXT NOT NULL, supersedes TEXT, created_at TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS snapshots_no_update BEFORE UPDATE ON snapshots BEGIN SELECT RAISE(ABORT, 'append-only'); END;
CREATE TRIGGER IF NOT EXISTS snapshots_no_delete BEFORE DELETE ON snapshots BEGIN SELECT RAISE(ABORT, 'append-only'); END;
'''
WINDOWS = {'24h': 24, '72h': 72, '7d': 168}
TOLERANCE_HOURS = {'24h': 4, '72h': 8, '7d': 24}
PRECISIONS = ('exact', 'display_rounded')


def path_for(brand):
    return brand.data/'metrics.sqlite3'


def connect(path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    db.executescript(SCHEMA)
    return db


def metric(value, precision='exact', display_text=None):
    if value is None:
        return {'value': None, 'precision': None, 'display_text': display_text, 'availability': 'unavailable'}
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value < 0:
        raise ValueError('A metric value is a non-negative number or None')
    if precision not in PRECISIONS:
        raise ValueError('precision must be exact or display_rounded')
    return {'value': value, 'precision': precision, 'display_text': display_text, 'availability': 'available'}


def normalize(metrics):
    out = {}
    for name, v in (metrics or {}).items():
        out[name] = v if isinstance(v, dict) and 'availability' in v else metric(v)
    return out


def add_post(db, platform, published_at, item_id=None, native_id=None):
    key = f'{platform}:{native_id or item_id or uuid.uuid4().hex}'
    with db:
        db.execute('INSERT OR IGNORE INTO posts VALUES(?,?,?,?,?,?)',
                   (key, item_id, platform, native_id, iso(utc(published_at)), iso()))
    return key


def add_snapshot(db, post_key, read_at, metrics, source='manual_entry', supersedes=None):
    if db.execute('SELECT 1 FROM posts WHERE post_key=?', (post_key,)).fetchone() is None:
        raise ValueError('Unknown post')
    if supersedes and db.execute('SELECT 1 FROM snapshots WHERE snapshot_id=? AND post_key=?',
                                 (supersedes, post_key)).fetchone() is None:
        raise ValueError('supersedes must name an earlier snapshot of the same post')
    sid = uuid.uuid4().hex
    with db:
        db.execute('INSERT INTO snapshots VALUES(?,?,?,?,?,?,?)',
                   (sid, post_key, iso(utc(read_at)), source, json.dumps(normalize(metrics)), supersedes, iso()))
    return sid


def live_snapshots(db, post_key):
    """Snapshots not superseded by a later correction, oldest first."""
    rows = [dict(r) for r in db.execute('SELECT * FROM snapshots WHERE post_key=? ORDER BY read_at, created_at',
                                         (post_key,))]
    dead = {r['supersedes'] for r in rows if r['supersedes']}
    out = []
    for r in rows:
        if r['snapshot_id'] in dead:
            continue
        r['metrics'] = json.loads(r['metrics'])
        out.append(r)
    return out


def _value(snap, name):
    m = snap['metrics'].get(name)
    return m['value'] if m and m['availability'] == 'available' else None


def window_value(db, post_key, label, name):
    """{'value', 'how': 'nearest'|'interpolated', 'read_at'} or None."""
    post = db.execute('SELECT published_at FROM posts WHERE post_key=?', (post_key,)).fetchone()
    if post is None:
        raise ValueError('Unknown post')
    target = utc(post['published_at']) + timedelta(hours=WINDOWS[label])
    tol = timedelta(hours=TOLERANCE_HOURS[label])
    snaps = [(utc(s['read_at']), _value(s, name)) for s in live_snapshots(db, post_key)]
    snaps = [(t, v) for t, v in snaps if v is not None]
    near = [(abs(t - target), t, v) for t, v in snaps if abs(t - target) <= tol]
    if near:
        _, t, v = min(near)
        return {'value': v, 'how': 'nearest', 'read_at': iso(t)}
    before = [(t, v) for t, v in snaps if t < target]
    after = [(t, v) for t, v in snaps if t > target]
    if before and after:
        (ta, va), (tb, vb) = before[-1], after[0]
        frac = (target - ta)/(tb - ta)
        return {'value': va + (vb - va)*frac, 'how': 'interpolated', 'read_at': None}
    return None


def posts(db):
    return [dict(r) for r in db.execute('SELECT * FROM posts ORDER BY published_at')]
