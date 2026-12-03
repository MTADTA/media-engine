"""Brand configuration and per-brand data directories.

Layout (``home`` defaults to $<PRODUCT>_HOME (NOSLOP_HOME), else the current directory)::

    <home>/brands/<slug>/brand.json   configuration (committed)
    <home>/brands/<slug>/inbox/       source media + optional JSON sidecars
    <home>/brands/<slug>/data/        ledger, items, reviews, metrics (never committed)

Nothing brand-specific lives in code. Every default here is the safe one: no caps
(nothing posts), dry-run publisher, a fake model.
"""
from dataclasses import dataclass, field
import json
import os
from pathlib import Path
import re
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from engine import PRODUCT_NAME

HOME_ENV = PRODUCT_NAME.upper().replace('-', '_')+'_HOME'

SLUG_RE = re.compile(r'^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$')
PLATFORMS = ('instagram', 'tiktok', 'youtube', 'facebook', 'threads')
DEFAULT_MODEL = 'claude-sonnet-5-5'
DEFAULT_TIMING = {'windows': [['11:00', '13:00'], ['18:00', '21:00']],
                  'quiet_hours': ['23:00', '07:00'], 'min_gap_minutes': 120, 'horizon_days': 7}
DEFAULT_RECYCLE = {'min_days_since_last_run': 21, 'per_platform_per_week': 1, 'proven_labels': ['candidate', 'watch']}


class BrandError(ValueError):
    pass


def home(path=None):
    return Path(path or os.environ.get(HOME_ENV) or os.environ.get('MEDIA_ENGINE_HOME') or Path.cwd()).resolve()


def check_slug(slug):
    if not isinstance(slug, str) or not SLUG_RE.match(slug):
        raise BrandError('Brand slug must be lowercase letters, digits and hyphens: '+repr(slug))
    return slug


@dataclass(frozen=True)
class Brand:
    slug: str
    name: str
    root: Path
    kind: str = 'artist'
    timezone: str = 'UTC'
    handles: dict = field(default_factory=dict)
    platforms: tuple = ()
    content_types: tuple = ('original',)
    caps: dict = field(default_factory=dict)
    voice: dict = field(default_factory=dict)
    timing: dict = field(default_factory=dict)
    publisher: dict = field(default_factory=dict)
    model: dict = field(default_factory=dict)
    recycle: dict = field(default_factory=dict)

    @property
    def tz(self):
        return ZoneInfo(self.timezone)

    @property
    def inbox(self):
        return self.root/'inbox'

    @property
    def data(self):
        path = self.root/'data'
        path.mkdir(parents=True, exist_ok=True)
        return path

    def cap(self, platform):
        """Posts per local day on ``platform``. Missing or invalid means 0: nothing posts."""
        value = self.caps.get(platform, 0)
        return value if isinstance(value, int) and value > 0 else 0

    def route(self, platform):
        routes = self.publisher.get('routes') or {}
        return routes.get(platform) or self.publisher.get('default') or 'dry_run'

    def timing_param(self, key):
        return self.timing.get(key, DEFAULT_TIMING[key])

    def recycle_param(self, key):
        return self.recycle.get(key, DEFAULT_RECYCLE[key])

    @property
    def model_id(self):
        return self.model.get('id') or DEFAULT_MODEL


def load(slug, base=None):
    check_slug(slug)
    root = home(base)/'brands'/slug
    path = root/'brand.json'
    try:
        raw = json.loads(path.read_text())
    except FileNotFoundError:
        raise BrandError('No brand config at brands/'+slug+'/brand.json') from None
    except ValueError as exc:
        raise BrandError('brand.json is not valid JSON: '+str(exc)) from None
    return from_dict(raw, root, slug)


def from_dict(raw, root, slug=None):
    if not isinstance(raw, dict):
        raise BrandError('brand.json must be an object')
    slug = check_slug(raw.get('slug', slug))
    if slug != (raw.get('slug') or slug):
        raise BrandError('slug mismatch')
    tz = raw.get('timezone', 'UTC')
    try:
        ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError):
        raise BrandError('Unknown timezone: '+repr(tz)) from None
    platforms = tuple(raw.get('platforms') or ())
    bad = [p for p in platforms if p not in PLATFORMS]
    if bad:
        raise BrandError('Unknown platforms: '+', '.join(bad))
    caps = raw.get('caps') or {}
    if any(not isinstance(v, int) or v < 0 for v in caps.values()):
        raise BrandError('caps must be non-negative integers (posts per local day)')
    return Brand(slug=slug, name=str(raw.get('name') or slug), root=Path(root), kind=raw.get('kind', 'artist'),
                 timezone=tz, handles=dict(raw.get('handles') or {}), platforms=platforms,
                 content_types=tuple(raw.get('content_types') or ('original',)), caps=dict(caps),
                 voice=dict(raw.get('voice') or {}), timing=dict(raw.get('timing') or {}),
                 publisher=dict(raw.get('publisher') or {}), model=dict(raw.get('model') or {}),
                 recycle=dict(raw.get('recycle') or {}))


def list_brands(base=None):
    root = home(base)/'brands'
    if not root.is_dir():
        return []
    return sorted(p.name for p in root.iterdir() if (p/'brand.json').is_file() and SLUG_RE.match(p.name))
