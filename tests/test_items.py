from engine import items
from engine.models import FakeCaptionModel
from tests.helpers import HomeCase


class IngestTests(HomeCase):
    def setUp(self):
        super().setUp()
        self.b = self.make_brand('a')

    def test_media_and_json_only_items(self):
        self.add_clip(self.b, 'song', title='Song', content_type='original')
        self.add_sidecar(self.b, 'idea', title='Idea', content_type='live')
        out = items.ingest(self.b)
        self.assertEqual(len(out['added']), 2)
        cat = items.load(self.b)['items']
        song = next(i for i in cat.values() if i['title'] == 'Song')
        idea = next(i for i in cat.values() if i['title'] == 'Idea')
        self.assertEqual(len(song['media_sha256']), 64)
        self.assertTrue(idea['placeholder'])
        self.assertIsNone(idea['media'])

    def test_reingest_is_idempotent_and_changed_media_is_a_new_item(self):
        self.add_clip(self.b, 'song', data=b'v1')
        first = items.ingest(self.b)['added']
        self.assertEqual(items.ingest(self.b)['added'], [])
        self.add_clip(self.b, 'song', data=b'v2')
        second = items.ingest(self.b)['added']
        self.assertEqual(len(second), 1)
        self.assertNotEqual(first, second)

    def test_unknown_content_type_and_platform_are_reported(self):
        self.add_sidecar(self.b, 'x', content_type='cover')
        self.add_sidecar(self.b, 'y', platforms=['youtube'])
        out = items.ingest(self.b)
        self.assertEqual(out['added'], [])
        self.assertEqual(len(out['problems']), 2)

    def test_bad_sidecar_keys_refused(self):
        self.add_sidecar(self.b, 'x', secret_field=1)
        with self.assertRaises(items.ItemError):
            items.ingest(self.b)

    def test_captions_drafted_only_when_missing(self):
        self.add_sidecar(self.b, 'x', title='X', caption='Mine.')
        self.add_sidecar(self.b, 'y', title='Y')
        items.ingest(self.b)
        drafted = items.draft_captions(self.b, FakeCaptionModel())
        self.assertEqual(len(drafted), 1)
        cat = items.load(self.b)['items']
        self.assertIn('Mine.', [i['caption'] for i in cat.values()])

    def test_media_path_cannot_escape_inbox(self):
        with self.assertRaises(items.ItemError):
            items.media_path(self.b, {'media': '../../brand.json'})
