"""Two brands in one home never see or affect each other's data."""
from engine import approval, items, ledger, timing
from engine.models import FakeCaptionModel
from tests.helpers import HomeCase


class IsolationTests(HomeCase):
    def setUp(self):
        super().setUp()
        self.a = self.make_brand('alpha', voice={'notes': ['Alpha voice.'], 'avoid': []})
        self.b = self.make_brand('beta', timezone='Europe/London', voice={'notes': ['Beta voice.'], 'avoid': []})
        self.add_clip(self.a, 'shared-name', data=b'same bytes', title='A clip')
        self.add_clip(self.b, 'shared-name', data=b'same bytes', title='B clip')
        items.ingest(self.a)
        items.ingest(self.b)

    def test_catalogs_and_data_dirs_are_separate(self):
        self.assertNotEqual(self.a.data, self.b.data)
        a_titles = [i['title'] for i in items.load(self.a)['items'].values()]
        b_titles = [i['title'] for i in items.load(self.b)['items'].values()]
        self.assertEqual((a_titles, b_titles), (['A clip'], ['B clip']))
        self.assertTrue(all(i['brand'] == 'alpha' for i in items.load(self.a)['items'].values()))

    def test_same_item_id_in_both_brands_cannot_cross_approve(self):
        a_id = next(iter(items.load(self.a)['items']))
        b_id = next(iter(items.load(self.b)['items']))
        self.assertEqual(a_id, b_id)        # same stem + same bytes
        timing.apply_plan(self.a, __import__('datetime').datetime(2030, 1, 1, tzinfo=__import__('datetime').timezone.utc))
        items.draft_captions(self.a, FakeCaptionModel())
        a_item = items.get(self.a, a_id)
        a_digest = approval.package_digest(approval.package(self.a, a_item))
        approval.decide(self.a, a_id, 'yes', a_digest)
        self.assertEqual(approval.history(self.b), [])
        with self.assertRaises(approval.ApprovalError):
            approval.verify(self.b, items.get(self.b, b_id))
        # The brand is part of the package, so A's digest can never match B's package.
        b_pkg = approval.package(self.b, {**items.get(self.b, b_id), 'caption': a_item['caption'],
                                          'scheduled_at': a_item['scheduled_at']})
        self.assertNotEqual(approval.package_digest(b_pkg), a_digest)

    def test_hold_is_per_brand(self):
        da, db_ = ledger.connect(ledger.path_for(self.a)), ledger.connect(ledger.path_for(self.b))
        try:
            ledger.clear_hold(da, 'alpha go')
            self.assertFalse(ledger.posting_held(da))
            self.assertTrue(ledger.posting_held(db_))
        finally:
            da.close()
            db_.close()

    def test_caption_brief_only_carries_own_voice(self):
        item = next(iter(items.load(self.b)['items'].values()))
        brief = items.brief(self.b, item)
        self.assertEqual(brief['voice_notes'], ['Beta voice.'])
        self.assertNotIn('Alpha', repr(brief))
