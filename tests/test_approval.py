"""Approval is bound to the exact package: media, words, platforms and time."""
from engine import approval, items
from tests.helpers import HomeCase

WHEN = '2030-01-02T18:00:00+00:00'


class ApprovalTests(HomeCase):
    def setUp(self):
        super().setUp()
        self.b = self.make_brand('a')
        self.add_clip(self.b, 'song', title='Song', caption='Exact words.')
        items.ingest(self.b)
        cat = items.load(self.b)
        self.item_id = next(iter(cat['items']))
        cat['items'][self.item_id]['scheduled_at'] = WHEN
        items.save(self.b, cat)

    def item(self):
        return items.get(self.b, self.item_id)

    def approve(self):
        d = approval.package_digest(approval.package(self.b, self.item()))
        return approval.decide(self.b, self.item_id, 'yes', d)

    def test_yes_verifies_for_the_exact_package(self):
        self.approve()
        self.assertEqual(approval.verify(self.b, self.item())['decision'], 'yes')

    def test_caption_change_invalidates(self):
        self.approve()
        items.set_caption(self.b, self.item_id, 'Exact words!')
        with self.assertRaisesRegex(approval.ApprovalError, 'changed caption'):
            approval.verify(self.b, self.item())
        self.assertEqual(approval.queue(self.b)[0]['status'], 'changed_since_yes')

    def test_platform_and_time_changes_invalidate(self):
        for field, value in (('platforms', ['instagram']), ('scheduled_at', '2030-01-02T19:00:00+00:00')):
            self.approve()
            cat = items.load(self.b)
            old = cat['items'][self.item_id][field]
            cat['items'][self.item_id][field] = value
            items.save(self.b, cat)
            with self.assertRaisesRegex(approval.ApprovalError, 'changed '+field):
                approval.verify(self.b, self.item())
            cat['items'][self.item_id][field] = old
            items.save(self.b, cat)

    def test_media_swapped_on_disk_invalidates(self):
        self.approve()
        (self.b.inbox/'song.mp4').write_bytes(b'different bytes')
        with self.assertRaisesRegex(approval.ApprovalError, 'media file'):
            approval.verify(self.b, self.item())

    def test_stale_digest_is_refused(self):
        with self.assertRaisesRegex(approval.ApprovalError, 'changed since you opened'):
            approval.decide(self.b, self.item_id, 'yes', 'f'*64)
        self.assertEqual(approval.history(self.b), [])

    def test_later_change_or_no_revokes(self):
        self.approve()
        d = approval.package_digest(approval.package(self.b, self.item()))
        approval.decide(self.b, self.item_id, 'change', d, 'shorter please')
        with self.assertRaisesRegex(approval.ApprovalError, 'latest decision: change'):
            approval.verify(self.b, self.item())

    def test_yes_needs_caption_and_time_and_change_needs_notes(self):
        cat = items.load(self.b)
        cat['items'][self.item_id]['scheduled_at'] = None
        items.save(self.b, cat)
        d = approval.package_digest(approval.package(self.b, self.item()))
        with self.assertRaisesRegex(approval.ApprovalError, 'scheduled_at'):
            approval.decide(self.b, self.item_id, 'yes', d)
        with self.assertRaisesRegex(approval.ApprovalError, 'what to change'):
            approval.decide(self.b, self.item_id, 'change', d, '  ')
        with self.assertRaises(approval.ApprovalError):
            approval.decide(self.b, self.item_id, 'maybe', d)
