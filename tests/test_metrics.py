from datetime import datetime, timedelta, timezone
import sqlite3
import tempfile
import unittest
from pathlib import Path

from engine import metrics as ms

PUB = datetime(2030, 1, 1, 12, 0, tzinfo=timezone.utc)


class MetricsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = ms.connect(Path(self.tmp.name)/'m.sqlite3')
        self.key = ms.add_post(self.db, 'instagram', PUB, item_id='i1')

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def snap(self, hours, **values):
        return ms.add_snapshot(self.db, self.key, PUB + timedelta(hours=hours), values)

    def test_null_is_not_zero(self):
        self.assertEqual(ms.metric(None)['availability'], 'unavailable')
        self.assertIsNone(ms.metric(None)['value'])
        self.assertEqual(ms.metric(0)['value'], 0)
        rounded = ms.metric(1200, 'display_rounded', '1.2K')
        self.assertEqual((rounded['precision'], rounded['display_text']), ('display_rounded', '1.2K'))
        for bad in (-1, 'x', True):
            with self.assertRaises(ValueError):
                ms.metric(bad)

    def test_snapshots_are_append_only(self):
        sid = self.snap(24, views=100)
        with self.assertRaises(sqlite3.DatabaseError):
            self.db.execute('UPDATE snapshots SET source=? WHERE snapshot_id=?', ('x', sid))
        with self.assertRaises(sqlite3.DatabaseError):
            self.db.execute('DELETE FROM snapshots')

    def test_correction_supersedes(self):
        sid = self.snap(72, views=100)
        ms.add_snapshot(self.db, self.key, PUB + timedelta(hours=72), {'views': 150}, supersedes=sid)
        self.assertEqual(ms.window_value(self.db, self.key, '72h', 'views')['value'], 150)
        with self.assertRaises(ValueError):
            ms.add_snapshot(self.db, self.key, PUB, {'views': 1}, supersedes='nope')

    def test_nearest_within_tolerance_then_interpolated_never_extrapolated(self):
        self.snap(22, views=200)
        self.assertEqual(ms.window_value(self.db, self.key, '24h', 'views'), {'value': 200, 'how': 'nearest',
                                                                             'read_at': (PUB + timedelta(hours=22)).isoformat()})
        self.snap(50, views=500)
        self.snap(90, views=900)
        r = ms.window_value(self.db, self.key, '72h', 'views')
        self.assertEqual(r['how'], 'interpolated')
        self.assertAlmostEqual(r['value'], 500 + 400*(22/40))
        self.assertIsNone(ms.window_value(self.db, self.key, '7d', 'views'))

    def test_unavailable_reads_are_skipped(self):
        self.snap(72, views=None)
        self.assertIsNone(ms.window_value(self.db, self.key, '72h', 'views'))
