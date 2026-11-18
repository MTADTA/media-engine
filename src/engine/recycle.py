"""Recycle lane: propose reposts of proven posts, with the private engine's guard rails.

Rewritten small from the source's repost lane. A source item may be recycled on a platform only if:

- it has measured proof: a winners label in ``recycle.proven_labels`` (default candidate/watch),
  never just "it was never scored";
- the root of its lineage last ran on that platform at least ``min_days_since_last_run`` days ago;
- the platform has had fewer than ``per_platform_per_week`` recycles in the trailing 7 days.

A proposal is a *new* catalog item (lineage ``repost_of``) with no caption and no time. It goes
through captioning, planning and review like any other item; the source's approval never carries over.
"""
from datetime import timedelta

from engine import items as catalog_mod
from engine.util import iso, utc


def root_source(item_id, by_id, limit=50):
    seen = set()
    while limit and item_id in by_id and item_id not in seen:
        seen.add(item_id)
        parent = (by_id[item_id].get('lineage') or {}).get('repost_of')
        if not parent:
            return item_id
        item_id = parent
        limit -= 1
    return item_id


def family(root, by_id):
    return {i for i in by_id if root_source(i, by_id) == root}


def check(brand, source_id, platform, at, labels, runs, catalog):
    """Refusals (empty list = allowed). ``labels``: {item_id: label}; ``runs``: [{'item_id','platform','at'}]."""
    by_id = catalog['items']
    at = utc(at)
    refusals = []
    if source_id not in by_id:
        return ['unknown source item']
    if platform not in brand.platforms:
        return [f'{platform} is not configured for this brand']
    root = root_source(source_id, by_id)
    fam = family(root, by_id)
    proven = brand.recycle_param('proven_labels')
    best = [labels.get(i) for i in fam if labels.get(i)]
    if not best:
        refusals.append('no measured result yet (never scored is not proof)')
    elif not any(lab in proven for lab in best):
        refusals.append('measured, but no post in this family is labelled ' + ' or '.join(proven))
    fam_runs = [utc(r['at']) for r in runs if r['platform'] == platform and r['item_id'] in fam]
    min_days = brand.recycle_param('min_days_since_last_run')
    if fam_runs and at - max(fam_runs) < timedelta(days=min_days):
        refusals.append(f'last ran on {platform} less than {min_days} days ago')
    week = [r for r in runs if r['platform'] == platform and (by_id.get(r['item_id'], {}).get('lineage') or {}).get('repost_of')
            and timedelta(0) <= at - utc(r['at']) < timedelta(days=7)]
    if len(week) >= brand.recycle_param('per_platform_per_week'):
        refusals.append(f'{platform} already has {len(week)} recycle(s) in the last 7 days')
    return refusals


def propose(brand, source_id, platforms, at, labels, runs):
    catalog = catalog_mod.load(brand)
    problems = {p: check(brand, source_id, p, at, labels, runs, catalog) for p in platforms}
    allowed = [p for p, r in problems.items() if not r]
    if not allowed:
        return {'created': None, 'refusals': problems}
    src = catalog['items'][source_id]
    n = sum(1 for i in catalog['items'].values() if (i.get('lineage') or {}).get('repost_of') == source_id) + 1
    new_id = f'{source_id}-r{n}'
    catalog['items'][new_id] = {**{k: src[k] for k in ('brand', 'title', 'content_type', 'notes', 'media',
                                                       'media_sha256', 'placeholder', 'duration_seconds')},
                                'id': new_id, 'platforms': allowed, 'lineage': {'repost_of': source_id},
                                'caption': None, 'caption_source': None, 'scheduled_at': None, 'created_at': iso(at)}
    catalog_mod.save(brand, catalog)
    return {'created': new_id, 'platforms': allowed, 'refusals': {p: r for p, r in problems.items() if r}}
