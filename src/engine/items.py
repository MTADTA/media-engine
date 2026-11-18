"""Ingest: turn a brand's inbox into catalog items, then draft caption briefs.

An item is one piece of source media (or, for JSON-only demos, a sidecar describing one).
``brands/<slug>/data/items.json`` holds the catalog. Re-ingesting is idempotent: an item's
identity includes its media hash, so changed media becomes a new item and can never inherit
an approval that was given to the old file.
"""
import json
from pathlib import Path
import re

from engine.util import digest, file_hash, iso, read_json, write_json

MEDIA_SUFFIXES = ('.mp4', '.mov', '.m4v', '.jpg', '.jpeg', '.png', '.webp')
SIDECAR_KEYS = {'title', 'content_type', 'notes', 'platforms', 'duration_seconds', 'caption', 'lineage'}


class ItemError(ValueError):
    pass


def catalog_path(brand):
    return brand.data/'items.json'


def load(brand):
    return read_json(catalog_path(brand), {'items': {}}) or {'items': {}}


def save(brand, catalog):
    write_json(catalog_path(brand), catalog)


def get(brand, item_id, catalog=None):
    item = (catalog or load(brand))['items'].get(item_id)
    if item is None:
        raise ItemError('Unknown item: '+str(item_id))
    return item


def media_path(brand, item):
    """Absolute path of the item's media inside the brand inbox, or None for JSON-only items."""
    if not item.get('media'):
        return None
    path = (brand.inbox/item['media']).resolve()
    if brand.inbox.resolve() not in path.parents:
        raise ItemError('Media path escapes the brand inbox')
    return path


def _slug(text):
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')[:40] or 'item'


def scan(brand):
    """Pair media files with same-stem JSON sidecars. Returns [(stem, media Path|None, sidecar dict)]."""
    if not brand.inbox.is_dir():
        return []
    stems = {}
    for path in sorted(brand.inbox.iterdir()):
        if path.name.startswith('.'):
            continue
        entry = stems.setdefault(path.stem, {'media': None, 'sidecar': {}})
        if path.suffix.lower() in MEDIA_SUFFIXES:
            entry['media'] = path
        elif path.suffix.lower() == '.json':
            try:
                data = json.loads(path.read_text())
            except ValueError as exc:
                raise ItemError(f'{path.name}: invalid JSON ({exc})') from None
            if not isinstance(data, dict) or set(data) - SIDECAR_KEYS:
                raise ItemError(f'{path.name}: sidecar keys must be among {sorted(SIDECAR_KEYS)}')
            entry['sidecar'] = data
    return [(stem, e['media'], e['sidecar']) for stem, e in sorted(stems.items())]


def ingest(brand, now=None):
    catalog = load(brand)
    added, kept, problems = [], [], []
    for stem, media, side in scan(brand):
        content_type = side.get('content_type', brand.content_types[0])
        if content_type not in brand.content_types:
            problems.append(f'{stem}: content type {content_type!r} is not one of {list(brand.content_types)}')
            continue
        platforms = list(side.get('platforms') or brand.platforms)
        unknown = [p for p in platforms if p not in brand.platforms]
        if unknown:
            problems.append(f'{stem}: platforms {unknown} are not configured for this brand')
            continue
        sha = file_hash(media) if media else None
        identity = sha or digest({'stem': stem, 'sidecar': side})
        item_id = f'{_slug(stem)}-{identity[:8]}'
        if item_id in catalog['items']:
            kept.append(item_id)
            continue
        catalog['items'][item_id] = {
            'id': item_id, 'brand': brand.slug, 'title': side.get('title') or stem,
            'content_type': content_type, 'notes': side.get('notes', ''), 'platforms': platforms,
            'media': media.name if media else None, 'media_sha256': sha, 'placeholder': media is None,
            'duration_seconds': side.get('duration_seconds'), 'lineage': side.get('lineage') or {},
            'caption': side.get('caption'), 'caption_source': 'sidecar' if side.get('caption') else None,
            'scheduled_at': None, 'created_at': iso(now)}
        added.append(item_id)
    save(brand, catalog)
    return {'added': added, 'kept': kept, 'problems': problems, 'total': len(catalog['items'])}


def brief(brand, item):
    """What the caption model sees: the brand's voice and the item, never other brands' data."""
    return {'brand_name': brand.name, 'brand_kind': brand.kind, 'voice_notes': list(brand.voice.get('notes', [])),
            'avoid': list(brand.voice.get('avoid', [])), 'title': item['title'],
            'content_type': item['content_type'], 'notes': item.get('notes', ''), 'platforms': item['platforms']}


def draft_captions(brand, model, only_missing=True, catalog=None):
    """Ask the caption model for a draft per item. A changed caption invalidates any approval (see approval.py)."""
    catalog = catalog or load(brand)
    drafted = []
    for item_id, item in sorted(catalog['items'].items()):
        if only_missing and item.get('caption'):
            continue
        text = model.draft_caption(brief(brand, item))
        if not isinstance(text, str) or not text.strip():
            raise ItemError('Caption model returned no text for '+item_id)
        item['caption'] = text.strip()
        item['caption_source'] = getattr(model, 'name', type(model).__name__)
        drafted.append(item_id)
    save(brand, catalog)
    return drafted


def set_caption(brand, item_id, caption):
    catalog = load(brand)
    item = get(brand, item_id, catalog)
    if not isinstance(caption, str) or not caption.strip() or len(caption) > 5000:
        raise ItemError('Caption must be 1-5000 characters')
    item['caption'] = caption.strip()
    item['caption_source'] = 'human'
    save(brand, catalog)
    return item
