from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from engine import approval, items, timing
from engine.util import utc
from tests.helpers import HomeCase

NOW = datetime(2030, 3, 4, 6, 0, tzinfo=timezone.utc)   # a Monday


def fake_items(n, platforms=('instagram',)):
    return [{'id': f'i{k}', 'platforms': list(platforms), 'created_at': f'2030-01-0{k+1}'} for k in range(n)]


class TimingTests(HomeCase):
    def setUp(self):
        super().setUp()
        self.b = self.make_brand('a')

    def test_deterministic_for_same_seed(self):
        a = timing.plan(self.b, fake_items(3), NOW, seed=7)
        self.assertEqual(a, timing.plan(self.b, fake_items(3), NOW, seed=7))
        self.assertNotEqual(a, timing.plan(self.b, fake_items(3), NOW, seed=8))

    def test_times_fall_in_brand_windows_in_brand_timezone(self):
        tz = ZoneInfo('America/Chicago')
        for r in timing.plan(self.b, fake_items(4), NOW).values():
            local = utc(r['scheduled_at']).astimezone(tz)
            minute = local.hour*60 + local.minute
            self.assertTrue(12*60 <= minute <= 13*60 or 18*60 <= minute <= 20*60, local)

    def test_cap_per_local_day_and_min_gap(self):
        plan = timing.plan(self.b, fake_items(4), NOW)
        days = [utc(r['scheduled_at']).astimezone(self.b.tz).date() for r in plan.values()]
        self.assertEqual(len(days), len(set(days)))          # cap 1/day
        b2 = self.make_brand('b', caps={'instagram': 3})
        times = sorted(utc(r['scheduled_at']) for r in timing.plan(b2, fake_items(3), NOW).values())
        for x, y in zip(times, times[1:]):
            self.assertGreaterEqual(y - x, timedelta(minutes=120))

    def test_cap_zero_schedules_nothing(self):
        b = self.make_brand('z', caps={})
        r = timing.plan(b, fake_items(1), NOW)['i0']
        self.assertIsNone(r['scheduled_at'])
        self.assertIn('cap is 0', r['reason'])

    def test_quiet_hours_override_windows(self):
        b = self.make_brand('q', timing={'windows': [['06:00', '10:00']], 'quiet_hours': ['00:00', '09:00'],
                                         'min_gap_minutes': 60, 'horizon_days': 3})
        for r in timing.plan(b, fake_items(2), NOW).values():
            self.assertGreaterEqual(utc(r['scheduled_at']).astimezone(b.tz).hour, 9)

    def test_dst_ambiguous_and_nonexistent_local_times_are_never_used(self):
        tz = ZoneInfo('America/Chicago')
        self.assertIsNone(timing.local_to_utc(datetime(2030, 3, 10, 2, 30), tz))   # spring forward gap
        self.assertIsNone(timing.local_to_utc(datetime(2030, 11, 3, 1, 30), tz))   # fall back overlap
        self.assertIsNotNone(timing.local_to_utc(datetime(2030, 3, 10, 12, 0), tz))

    def test_lead_time_and_horizon(self):
        late = datetime(2030, 3, 4, 2, 5, tzinfo=timezone.utc)   # 20:05 local, inside a window
        r = timing.plan(self.b, fake_items(1), late)['i0']
        self.assertGreaterEqual(utc(r['scheduled_at']) - late, timedelta(minutes=30))
        b = self.make_brand('h', caps={'instagram': 1}, timing={**self.b.timing, 'horizon_days': 1})
        out = timing.plan(b, fake_items(3), NOW)
        self.assertEqual(sum(1 for r in out.values() if r['scheduled_at']), 1)

    def test_apply_plan_keeps_approved_times(self):
        self.add_sidecar(self.b, 'x', title='X', caption='c')
        self.add_sidecar(self.b, 'y', title='Y', caption='c')
        items.ingest(self.b)
        timing.apply_plan(self.b, NOW)
        cat = items.load(self.b)
        first = sorted(cat['items'])[0]
        item = cat['items'][first]
        approval.decide(self.b, first, 'yes', approval.package_digest(approval.package(self.b, item)))
        before = item['scheduled_at']
        timing.apply_plan(self.b, NOW, seed=99)
        self.assertEqual(items.get(self.b, first)['scheduled_at'], before)
        approval.verify(self.b, items.get(self.b, first), check_media=False)
