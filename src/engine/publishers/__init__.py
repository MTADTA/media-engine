"""Publisher interface and the default dry-run publisher.

Every publisher has three steps:

- ``prepare(brand, item, platform)``: verify the approval and build the exact request. No side effects.
- ``submit(prepared, live=False)``: send it, or explain why not. Only ``live=True`` may leave the machine.
- ``status(receipt)``: look up a submitted post.

``DryRunPublisher`` is the default route for every platform. It never touches the network
or the ledger's attempt states; it writes what *would* be sent to ``data/dry-run/``.
"""
from datetime import timedelta
from typing import Protocol, runtime_checkable

from engine import approval
from engine.util import digest, iso, utc, write_json


class PublishRefused(RuntimeError):
    """Nothing was sent. ``reason`` says which gate stopped it."""


@runtime_checkable
class Publisher(Protocol):
    name: str

    def prepare(self, brand, item, platform) -> dict: ...

    def submit(self, prepared: dict, live: bool = False) -> dict: ...

    def status(self, receipt: dict) -> dict: ...


def base_prepare(brand, item, platform, now=None):
    """Shared checks for every route: platform configured, approval current, time in the future."""
    if platform not in item['platforms']:
        raise PublishRefused(f'{platform} is not one of this item\'s approved platforms')
    try:
        rec = approval.verify(brand, item)
    except approval.ApprovalError as exc:
        raise PublishRefused(str(exc)) from None
    from engine.util import now as _now
    if utc(item['scheduled_at']) <= (now or _now()) + timedelta(minutes=5):
        raise PublishRefused('Scheduled time has passed or is too close; re-plan and re-approve')
    return {'brand': brand.slug, 'item_id': item['id'], 'platform': platform, 'approval_digest': rec['digest'],
            'caption': item['caption'], 'scheduled_at': item['scheduled_at'], 'timezone': brand.timezone,
            'media': item.get('media'), 'media_sha256': item.get('media_sha256'),
            'handle': brand.handles.get(platform)}


class DryRunPublisher:
    name = 'dry_run'

    def __init__(self, brand):
        self.brand = brand

    def prepare(self, brand, item, platform):
        return base_prepare(brand, item, platform)

    def submit(self, prepared, live=False):
        out = {'dry_run': True, 'sent': False, 'route': self.name, 'would_send': prepared,
               'note': 'Dry run: nothing left this machine.' + (' (--live has no effect on a dry_run route)' if live else ''),
               'at': iso()}
        name = f"{prepared['item_id']}-{prepared['platform']}-{digest(prepared)[:8]}.json"
        write_json(self.brand.data/'dry-run'/name, out)
        return out

    def status(self, receipt):
        return {'dry_run': True, 'state': 'not_sent'}


def for_route(brand, route, **kwargs):
    if route == 'dry_run':
        return DryRunPublisher(brand)
    if route == 'zernio':
        from engine.publishers.zernio import ZernioPublisher
        return ZernioPublisher(brand, **kwargs)
    raise PublishRefused(f'Unknown publisher route {route!r}; use dry_run or zernio')
