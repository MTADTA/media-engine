import json
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest import mock

from engine import brand as brand_mod

BASE = {
    'kind': 'artist', 'timezone': 'America/Chicago',
    'handles': {'instagram': '@a_example', 'tiktok': '@a_example'},
    'platforms': ['instagram', 'tiktok'], 'content_types': ['original', 'live'],
    'caps': {'instagram': 1, 'tiktok': 1},
    'voice': {'notes': ['Warm.'], 'avoid': ['viral']},
    'timing': {'windows': [['12:00', '13:00'], ['18:00', '20:00']], 'quiet_hours': ['23:00', '08:00'],
               'min_gap_minutes': 120, 'horizon_days': 7},
    'publisher': {'default': 'dry_run'},
}


class HomeCase(unittest.TestCase):
    """A temp ENGINE home with helpers to create brands and inbox files. Network is forbidden."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        for target in ('urllib.request.urlopen', 'engine.publishers.zernio_client._open', 'socket.create_connection'):
            p = mock.patch(target, side_effect=AssertionError('network call in tests: '+target))
            p.start()
            self.addCleanup(p.stop)

    def tearDown(self):
        self.tmp.cleanup()

    def make_brand(self, slug, **overrides):
        root = self.home/'brands'/slug
        (root/'inbox').mkdir(parents=True, exist_ok=True)
        cfg = {**json.loads(json.dumps(BASE)), 'slug': slug, 'name': slug.title(), **overrides}
        (root/'brand.json').write_text(json.dumps(cfg))
        return brand_mod.load(slug, self.home)

    def add_clip(self, brand, stem, data=b'video-bytes', **sidecar):
        (brand.inbox/f'{stem}.mp4').write_bytes(data)
        if sidecar:
            (brand.inbox/f'{stem}.json').write_text(json.dumps(sidecar))

    def add_sidecar(self, brand, stem, **sidecar):
        (brand.inbox/f'{stem}.json').write_text(json.dumps(sidecar))
