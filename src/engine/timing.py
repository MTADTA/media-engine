"""Timing engine: suggest exact send times in each brand's own timezone.

A rewrite of the private engine's planner, keeping its rules and dropping its
single-account statistics:

- Deterministic: the same (now, items, brand, seed) always gives the same plan. Choices come
  from ``random.Random`` instances seeded by (seed, item id).
- Wall-clock times are converted with the brand's zone; ambiguous and nonexistent local times
  (DST changes) are never used (same rule as the source's ``local_to_utc``).
- Hard constraints: posting windows, quiet hours, a minimum gap between any two posts, the
  per-platform daily cap (0 means the platform gets nothing), a minimum lead time, a horizon.
- Times already carried by an approved item are never moved; they occupy their slots.

Nothing here approves or posts. The suggested time is part of the approval package, so a
reviewer approves the time too.
"""
from datetime import datetime, time as dtime, timedelta, timezone
import random

from engine.util import iso, utc

GRID_MINUTES = 15
LEAD_MINUTES = 30


def _hm(text):
    h, m = str(text).split(':')
    return int(h)*60 + int(m)


def local_to_utc(local, tz):
    """Naive wall time in ``tz`` -> aware UTC, or None when ambiguous or nonexistent."""
    if not isinstance(local, datetime) or local.tzinfo is not None:
        return None
    found = set()
    for fold in (0, 1):
        instant = local.replace(tzinfo=tz, fold=fold).astimezone(timezone.utc)
        if instant.astimezone(tz).replace(tzinfo=None) == local:
            found.add(instant)
    return found.pop() if len(found) == 1 else None


def in_quiet(minute, quiet):
    if not quiet:
        return False
    start, end = _hm(quiet[0]), _hm(quiet[1])
    return (start <= minute < end) if start <= end else (minute >= start or minute < end)


def grid(brand, local_day):
    """Candidate wall-clock times for one local day, in window order."""
    quiet = brand.timing_param('quiet_hours')
    points = []
    for start, end in brand.timing_param('windows'):
        for m in range(_hm(start), _hm(end)+1, GRID_MINUTES):
            if m < 24*60 and not in_quiet(m, quiet):
                points.append(datetime.combine(local_day, dtime(m // 60, m % 60)))
    return points


def _local_day(dt, tz):
    return utc(dt).astimezone(tz).date()


def plan(brand, items, now, seed=0, keep=()):
    """Return {item_id: {'scheduled_at': iso|None, 'reason': str}} for ``items`` needing a time.

    ``keep``: [(utc datetime, [platforms])] slots already taken (approved or posted items).
    """
    tz = brand.tz
    now = utc(now)
    gap = timedelta(minutes=brand.timing_param('min_gap_minutes'))
    horizon = brand.timing_param('horizon_days')
    taken = [(utc(t), list(p)) for t, p in keep]
    out = {}
    for item in sorted(items, key=lambda i: (i.get('created_at') or '', i['id'])):
        zero = [p for p in item['platforms'] if brand.cap(p) == 0]
        if zero:
            out[item['id']] = {'scheduled_at': None, 'reason': 'cap is 0 for '+', '.join(zero)}
            continue
        rng = random.Random(f'{seed}|{brand.slug}|{item["id"]}')
        chosen = None
        first_day = _local_day(now, tz)
        for offset in range(horizon):
            day = first_day + timedelta(days=offset)
            counts = {}
            for t, plats in taken:
                if _local_day(t, tz) == day:
                    for p in plats:
                        counts[p] = counts.get(p, 0) + 1
            if any(counts.get(p, 0) >= brand.cap(p) for p in item['platforms']):
                continue
            feasible = []
            for local in grid(brand, day):
                instant = local_to_utc(local, tz)
                if instant is None or instant < now + timedelta(minutes=LEAD_MINUTES):
                    continue
                if any(abs(instant - t) < gap for t, _ in taken):
                    continue
                feasible.append(instant)
            if feasible:
                chosen = rng.choice(feasible)
                break
        if chosen is None:
            out[item['id']] = {'scheduled_at': None, 'reason': f'no feasible slot in {horizon} days'}
            continue
        taken.append((chosen, item['platforms']))
        out[item['id']] = {'scheduled_at': iso(chosen),
                           'local': chosen.astimezone(tz).strftime('%a %Y-%m-%d %H:%M %Z'), 'reason': 'ok'}
    return out


def apply_plan(brand, now, seed=0):
    """Fill times for items that have none (or a past one) and no current approval. Approved times stay put."""
    from engine import approval, items as catalog_mod
    catalog = catalog_mod.load(brand)
    latest = approval.latest_decisions(brand)
    keep, todo = [], []
    for item in catalog['items'].values():
        rec = latest.get(item['id'])
        approved = rec and rec['decision'] == 'yes' and rec['digest'] == approval.package_digest(approval.package(brand, item))
        rejected = rec and rec['decision'] == 'no' and rec['digest'] == approval.package_digest(approval.package(brand, item))
        when = item.get('scheduled_at')
        if approved and when:
            keep.append((when, item['platforms']))
        elif rejected:
            continue
        elif not when or utc(when) <= utc(now):
            todo.append(item)
        else:
            keep.append((when, item['platforms']))
    result = plan(brand, todo, now, seed, keep)
    for item_id, r in result.items():
        catalog['items'][item_id]['scheduled_at'] = r['scheduled_at']
    catalog_mod.save(brand, catalog)
    return result
