"""Distribution tests ported unchanged from the private engine, plus evaluate() on a small fixture."""
from datetime import datetime, timedelta, timezone
from fractions import Fraction
import json
import math
from pathlib import Path
import tempfile
import unittest

from engine import metrics as ms
from engine import winners as w


class DistributionTests(unittest.TestCase):
    def test_t_cdf_against_closed_forms(self):
        for t in (-2.0, -0.3, 0.0, 0.7, 3.0):
            self.assertAlmostEqual(w.t_cdf(t, 1), 0.5 + math.atan(t)/math.pi, places=10)
            self.assertAlmostEqual(w.t_cdf(t, 2), 0.5 + t/(2*math.sqrt(2 + t*t)), places=10)
            th = math.atan(t/math.sqrt(3))
            self.assertAlmostEqual(w.t_cdf(t, 3), 0.5 + (th + math.sin(th)*math.cos(th))/math.pi, places=10)
        self.assertAlmostEqual(w.t_cdf(2.4469, 6), 0.975, places=4)
        self.assertAlmostEqual(w.t_cdf(1.943, 6), 0.95, places=3)

    def test_betainc_against_binomial_sum(self):
        def by_sum(a, b, x):
            n = a + b - 1
            return float(sum(math.comb(n, j) * x**j * (1-x)**(n-j) for j in range(a, n+1)))
        for a, b, x in ((2, 3, Fraction(2, 5)), (5, 1, Fraction(9, 10)), (7, 12, Fraction(3, 10)), (23, 1277, Fraction(1, 100))):
            self.assertAlmostEqual(w.betainc(a, b, float(x)), by_sum(a, b, x), places=10)

    def test_hand_computed_t_score(self):
        r = w.distribution_score(3.0, [2.0], 1.0, 3)
        self.assertEqual(r['df'], 3)
        self.assertAlmostEqual(r['scale'], math.sqrt(2))
        th = math.atan((1/math.sqrt(2))/math.sqrt(3))
        self.assertAlmostEqual(r['p_exceed'], 0.5 + (th + math.sin(th)*math.cos(th))/math.pi, places=10)
        r = w.distribution_score(6.5, [4, 5, 6, 5], math.sqrt(2/3), 3)
        self.assertAlmostEqual(r['s'], math.sqrt(2/3))
        t = 1.5/(math.sqrt(2/3)*math.sqrt(1.25))
        u = 6/(6 + t*t)
        expected = 0.5 + t/(2*math.sqrt(6 + t*t))*(1 + u/2 + 3*u*u/8)
        self.assertAlmostEqual(r['p_exceed'], expected, places=10)
        self.assertIsNone(w.distribution_score(1.0, [], 1.0, 3))

    def test_hand_computed_beta_binomial(self):
        r = w.rate_score(20, 1000, [(10, 1000)], 300)
        self.assertAlmostEqual(r['baseline_rate'], 0.01)
        self.assertAlmostEqual(r['lift'], (23/1300)/0.01)
        n, x = 1299, Fraction(1, 100)
        self.assertAlmostEqual(r['p_above'], float(sum(math.comb(n, j)*x**j*(1-x)**(n-j) for j in range(0, 23))), places=10)

    def test_kappa_method_of_moments_and_clamp(self):
        pairs = [(5, 1000), (15, 1000)]*4
        var = (8*0.005**2)/7
        expected = 0.01*0.99/(var - 0.01*0.99/1000) - 1
        self.assertAlmostEqual(w.kappa_mom(pairs, 300, [50, 2000], 8), expected)
        self.assertEqual(w.kappa_mom(pairs[:7], 300, [50, 2000], 8), 300.0)
        self.assertEqual(w.kappa_mom([(10, 1000)]*8, 300, [50, 2000], 8), 2000.0)
        self.assertEqual(w.kappa_mom([(1, 1000), (100, 1000)]*4, 300, [50, 2000], 8), 50.0)

    def test_comments_alone_never_trigger_watch(self):
        thresholds = w.DEFAULTS['label_thresholds']
        comments_only = {'comments': {'lift': 3.0, 'p_above': 0.99}}
        self.assertNotEqual(w.label(0.5, comments_only, thresholds), 'watch')
        legacy = json.loads(json.dumps(thresholds))
        legacy['watch']['rates'].append('comments')
        self.assertNotEqual(w.label(0.5, comments_only, legacy), 'watch')
        self.assertEqual(w.label(0.5, {'follows': {'lift': 2.0, 'p_above': 0.95}}, thresholds), 'watch')
        self.assertEqual(w.label(0.75, comments_only, thresholds), 'watch')

    def test_quantile(self):
        self.assertEqual(w.quantile([1, 2, 3, 4], 0.5), 2.5)
        self.assertIsNone(w.quantile([], 0.5))


class EvaluateTests(unittest.TestCase):
    def test_labels_need_a_baseline_and_find_the_outlier(self):
        with tempfile.TemporaryDirectory() as d:
            db = ms.connect(Path(d)/'m.sqlite3')
            start = datetime(2030, 1, 1, tzinfo=timezone.utc)
            for n in range(6):
                pub = start + timedelta(days=n)
                views, shares = (20000, 400) if n == 5 else (1000 + 50*n, 10)
                key = ms.add_post(db, 'instagram', pub, item_id=f'i{n}')
                ms.add_snapshot(db, key, pub + timedelta(hours=72), {'views': views, 'shares': shares})
            out = {r['item_id']: r for r in w.evaluate(db)}
            db.close()
        self.assertEqual(out['i0']['label'], 'insufficient_evidence')
        self.assertEqual(out['i3']['label'], 'insufficient_evidence')
        self.assertEqual(out['i5']['label'], 'candidate')
        self.assertGreater(out['i5']['p_exceed'], 0.9)


if __name__ == '__main__':
    unittest.main()
