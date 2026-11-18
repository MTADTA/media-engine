"""Approval binding: a Yes is bound to the exact package that was shown.

The package is the brand, item, media hash, caption, platform set and scheduled time.
Its SHA-256 digest is recorded with the Yes. Anything that changes any of those (a
re-render, one edited word, an added platform, a moved time) changes the digest, and the
old Yes no longer authorizes anything. Publishing recomputes the package from the current
item *and re-hashes the media file on disk*, so a file swapped after review is caught too.

Decisions are append-only (``data/reviews.jsonl``); the latest decision per item wins.
"""
import json

from engine import items as catalog_mod
from engine.util import digest, file_hash, iso

DECISIONS = ('yes', 'change', 'no')


class ApprovalError(ValueError):
    pass


def reviews_path(brand):
    return brand.data/'reviews.jsonl'


def package(brand, item):
    return {'brand': brand.slug, 'item_id': item['id'], 'media_sha256': item.get('media_sha256'),
            'caption': item.get('caption'), 'platforms': sorted(item.get('platforms') or []),
            'scheduled_at': item.get('scheduled_at')}


def package_digest(pkg):
    return digest(pkg)


def history(brand):
    path = reviews_path(brand)
    if not path.is_file():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def latest_decisions(brand):
    out = {}
    for rec in history(brand):
        out[rec['item_id']] = rec
    return out


def decide(brand, item_id, decision, expected_digest, notes='', now=None):
    """Record Yes/Change/No for exactly the package the reviewer saw.

    ``expected_digest`` is the digest the review screen displayed. If the item changed in the
    meantime the decision is refused, so nobody approves words they did not read.
    """
    if decision not in DECISIONS:
        raise ApprovalError('Decision must be yes, change or no')
    if not isinstance(notes, str) or len(notes) > 4000:
        raise ApprovalError('Notes must be text under 4000 characters')
    if decision == 'change' and not notes.strip():
        raise ApprovalError('Say what to change')
    item = catalog_mod.get(brand, item_id)
    pkg = package(brand, item)
    current = package_digest(pkg)
    if expected_digest != current:
        raise ApprovalError('This item changed since you opened it. Reload and review it again.')
    if decision == 'yes':
        missing = [k for k in ('caption', 'scheduled_at') if not pkg[k]] + ([] if pkg['platforms'] else ['platforms'])
        if missing:
            raise ApprovalError('Cannot approve without '+', '.join(missing))
    rec = {'item_id': item_id, 'decision': decision, 'notes': notes.strip(), 'digest': current,
           'package': pkg, 'at': iso(now)}
    path = reviews_path(brand)
    with path.open('a') as f:
        f.write(json.dumps(rec, sort_keys=True)+'\n')
    return rec


def verify(brand, item, check_media=True):
    """Return the approval record that authorizes this item exactly as it is now.

    Raises ApprovalError naming why not: no Yes, a later Change/No, or a package that differs.
    """
    rec = latest_decisions(brand).get(item['id'])
    if rec is None or rec['decision'] != 'yes':
        raise ApprovalError('Not approved' + (f' (latest decision: {rec["decision"]})' if rec else ''))
    pkg = package(brand, item)
    if package_digest(pkg) != rec['digest']:
        changed = sorted(k for k in pkg if pkg[k] != rec['package'].get(k))
        raise ApprovalError('Approval no longer matches: changed '+', '.join(changed or ['package']))
    if check_media and item.get('media'):
        path = catalog_mod.media_path(brand, item)
        if not path.is_file() or file_hash(path) != item['media_sha256']:
            raise ApprovalError('Approval no longer matches: the media file on disk changed or is missing')
    return rec


def queue(brand):
    """Items for the review screen, each with its current package digest and status."""
    cat = catalog_mod.load(brand)
    latest = latest_decisions(brand)
    out = []
    for item_id, item in sorted(cat['items'].items()):
        pkg = package(brand, item)
        d = package_digest(pkg)
        rec = latest.get(item_id)
        if rec is None:
            status = 'new'
        elif rec['digest'] != d:
            status = 'changed_since_'+rec['decision']
        else:
            status = rec['decision']
        out.append({'item': item, 'package': pkg, 'digest': d, 'status': status,
                    'last_notes': rec['notes'] if rec else ''})
    return out
