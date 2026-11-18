from datetime import datetime, timedelta, timezone

from engine import items, recycle, taste, approval
from tests.helpers import HomeCase

NOW = datetime(2030, 6, 1, 12, tzinfo=timezone.utc)


class RecycleTests(HomeCase):
    def setUp(self):
        super().setUp()
        self.b = self.make_brand('a')
        self.add_sidecar(self.b, 'song', title='Song', caption='c')
        items.ingest(self.b)
        self.src = next(iter(items.load(self.b)['items']))

    def runs(self, days_ago, item=None, platform='instagram'):
        return [{'item_id': item or self.src, 'platform': platform, 'at': (NOW - timedelta(days=days_ago)).isoformat()}]

    def test_never_scored_is_not_proof(self):
        out = recycle.propose(self.b, self.src, ['instagram'], NOW, {}, self.runs(60))
        self.assertIsNone(out['created'])
        self.assertIn('never scored', out['refusals']['instagram'][0])

    def test_underperformer_is_refused(self):
        out = recycle.propose(self.b, self.src, ['instagram'], NOW, {self.src: 'underperformer'}, self.runs(60))
        self.assertIsNone(out['created'])

    def test_too_soon_is_refused_per_platform(self):
        labels = {self.src: 'candidate'}
        out = recycle.propose(self.b, self.src, ['instagram', 'tiktok'], NOW, labels, self.runs(5))
        self.assertEqual(out['platforms'], ['tiktok'])
        self.assertIn('less than 21 days', out['refusals']['instagram'][0])

    def test_proposal_is_a_new_unapproved_item(self):
        out = recycle.propose(self.b, self.src, ['instagram'], NOW, {self.src: 'candidate'}, self.runs(60))
        new = items.get(self.b, out['created'])
        self.assertEqual(new['lineage'], {'repost_of': self.src})
        self.assertIsNone(new['caption'])
        self.assertIsNone(new['scheduled_at'])
        with self.assertRaises(approval.ApprovalError):
            approval.verify(self.b, new)

    def test_weekly_recycle_cap_and_family_root(self):
        labels = {self.src: 'candidate'}
        first = recycle.propose(self.b, self.src, ['instagram'], NOW, labels, self.runs(60))['created']
        runs = self.runs(60) + self.runs(2, item=first)
        cat = items.load(self.b)
        self.assertEqual(recycle.root_source(first, cat['items']), self.src)
        refusals = recycle.check(self.b, first, 'instagram', NOW, labels, runs, cat)
        self.assertTrue(any('recycle' in r for r in refusals))


class TasteTests(HomeCase):
    def test_deterministic_and_scrubbed(self):
        b = self.make_brand('a')
        self.add_sidecar(b, 'x', title='X', caption='c')
        items.ingest(b)
        cat = items.load(b)
        item_id = next(iter(cat['items']))
        cat['items'][item_id]['scheduled_at'] = '2030-01-01T18:00:00+00:00'
        items.save(b, cat)
        d = approval.package_digest(approval.package(b, items.get(b, item_id)))
        approval.decide(b, item_id, 'change', d, 'Shorter. Ask @someone or mail x@mail.test or 555-123-4567, see https://x.y')
        g1, g2 = taste.build(b), taste.build(b)
        self.assertEqual(g1, g2)
        note = g1['reviewer_notes'][0]['note']
        for leaked in ('@someone', 'x@mail.test', '555-123-4567', 'https://'):
            self.assertNotIn(leaked, note)
        self.assertTrue(note.startswith('Shorter.'))
        self.assertEqual(g1['voice_rules'], ['Warm.'])
        path = taste.write(b, g1)
        self.assertTrue(str(path).startswith(str(b.data)))
