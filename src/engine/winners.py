"""Small-sample winner labels for a brand's posts.

The statistics (``betainc``, ``t_cdf``, ``quantile``, ``distribution_score``, ``kappa_mom``,
``rate_score``, ``label``) are ported unchanged from the private engine. ``evaluate`` is a
small rewrite: per platform, it scores each post's 72h reach against the brand's own earlier
posts and its share/save rates against the pooled baseline. Thresholds are untuned defaults.
Nothing here spends, posts or schedules; labels are advice.
"""
import math
import statistics

from engine import metrics as ms

DEFAULTS = {
    'baseline_n': 12, 'nu0': 3, 'min_cell_n': 4, 's0_default': 1.0,
    'kappa_prior': 300, 'kappa_mom_min_n': 8, 'kappa_clamp': [50, 2000],
    'rate_metrics': ['shares', 'saves', 'comments', 'likes', 'follows'],
    'reach_metric': 'views', 'decision_window': '72h',
    'label_thresholds': {
        'candidate': {'p_exceed_min': 0.80, 'rate_p_above_min': 0.80, 'rates': ['shares', 'saves']},
        'high_rate_low_reach': {'p_exceed_max': 0.50, 'rate_p_above_min': 0.90, 'rates': ['shares', 'saves']},
        'watch': {'p_exceed_min': 0.70, 'rate_p_above_min': 0.80, 'rates': ['shares', 'saves', 'likes', 'follows']},
        'underperformer': {'p_exceed_max': 0.20, 'rate_p_above_max': 0.50, 'rates': ['shares', 'saves', 'comments', 'likes']},
    },
}
WATCH_NEVER_ALONE = ('comments',)
LABELS = ('insufficient_evidence', 'watch', 'candidate', 'high_rate_low_reach', 'underperformer')


def _betacf(a, b, x):
    tiny, qab, qap, qam = 1e-300, a + b, a + 1.0, a - 1.0
    c, d = 1.0, 1.0 - qab*x/qap
    d = 1.0/(d if abs(d) > tiny else tiny)
    h = d
    for m in range(1, 400):
        m2 = 2*m
        aa = m*(b - m)*x/((qam + m2)*(a + m2))
        d = 1.0 + aa*d
        d = 1.0/(d if abs(d) > tiny else tiny)
        c = 1.0 + aa/c
        c = c if abs(c) > tiny else tiny
        h *= d*c
        aa = -(a + m)*(qab + m)*x/((a + m2)*(qap + m2))
        d = 1.0 + aa*d
        d = 1.0/(d if abs(d) > tiny else tiny)
        c = 1.0 + aa/c
        c = c if abs(c) > tiny else tiny
        delta = d*c
        h *= delta
        if abs(delta - 1.0) < 3e-14:
            break
    return h


def betainc(a, b, x):
    """Regularized incomplete beta I_x(a, b)."""
    if x <= 0.0:
        return 0.0
    if x >= 1.0:
        return 1.0
    front = math.exp(math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a*math.log(x) + b*math.log1p(-x))
    if x < (a + 1.0)/(a + b + 2.0):
        return front*_betacf(a, b, x)/a
    return 1.0 - front*_betacf(b, a, 1.0 - x)/b


def t_cdf(t, df):
    """Student t CDF."""
    if df <= 0:
        raise ValueError('df must be positive')
    x = df/(df + t*t)
    tail = 0.5*betainc(df/2.0, 0.5, x)
    return 1.0 - tail if t > 0 else tail


def quantile(values, q):
    """Linear-interpolation quantile (type 7) of a non-empty list."""
    xs = sorted(values)
    if not xs:
        return None
    pos = q*(len(xs) - 1)
    lo = int(math.floor(pos))
    hi = min(lo + 1, len(xs) - 1)
    return xs[lo] + (xs[hi] - xs[lo])*(pos - lo)


def distribution_score(x, baseline, s0, nu0):
    """Posterior-predictive t score of x against baseline values (shrunk sd)."""
    n = len(baseline)
    if n == 0:
        return None
    mean = sum(baseline)/n
    ss = sum((b - mean)**2 for b in baseline)
    s2 = (nu0*s0*s0 + ss)/(nu0 + n - 1)
    s = math.sqrt(s2)
    scale = s*math.sqrt(1.0 + 1.0/n)
    df = nu0 + n - 1
    if scale <= 0:
        p = 0.5 if x == mean else (1.0 if x > mean else 0.0)
    else:
        p = t_cdf((x - mean)/scale, df)
    return {'p_exceed': p, 'mean': mean, 'scale': scale, 'df': df, 's': s}


def kappa_mom(pairs, prior, clamp, min_n):
    """Method-of-moments beta-binomial concentration from [(k, m)], clamped; prior below min_n."""
    pairs = [(k, m) for k, m in pairs if m and m > 0]
    if len(pairs) < min_n:
        return float(prior)
    rates = [k/m for k, m in pairs]
    pbar = sum(rates)/len(rates)
    var = statistics.variance(rates)
    binomial = pbar*(1 - pbar)*sum(1.0/m for _, m in pairs)/len(pairs)
    between = var - binomial
    lo, hi = clamp
    if between <= 0 or pbar <= 0 or pbar >= 1:
        return float(hi)
    return float(min(max(pbar*(1 - pbar)/between - 1.0, lo), hi))


def rate_score(k, m, baseline_pairs, kappa):
    """Empirical-Bayes beta-binomial: lift and P(rate > baseline rate)."""
    tot_k = sum(b[0] for b in baseline_pairs)
    tot_m = sum(b[1] for b in baseline_pairs)
    if tot_m <= 0 or m is None or m <= 0 or k is None:
        return None
    p0 = min(max(tot_k/tot_m, 1e-6), 1 - 1e-6)
    k = min(max(k, 0.0), m)
    a, b = kappa*p0 + k, kappa*(1 - p0) + m - k
    post = a/(a + b)
    return {'lift': post/p0, 'p_above': 1.0 - betainc(a, b, p0), 'baseline_rate': p0, 'kappa': kappa}


def label(p_exceed, rates, thresholds):
    def best(names):
        vals = [rates[n]['p_above'] for n in names if n in rates]
        return max(vals) if vals else None
    c = thresholds['candidate']
    if p_exceed >= c['p_exceed_min'] and (best(c['rates']) or 0) >= c['rate_p_above_min']:
        return 'candidate'
    h = thresholds['high_rate_low_reach']
    if p_exceed < h['p_exceed_max'] and (best(h['rates']) or 0) >= h['rate_p_above_min']:
        return 'high_rate_low_reach'
    w = thresholds['watch']
    watch_rates = [n for n in w['rates'] if n not in WATCH_NEVER_ALONE]
    if p_exceed >= w['p_exceed_min'] or (best(watch_rates) or 0) >= w['rate_p_above_min']:
        return 'watch'
    u = thresholds['underperformer']
    top = best(u['rates'])
    if p_exceed <= u['p_exceed_max'] and (top is None or top < u['rate_p_above_max']):
        return 'underperformer'
    return 'insufficient_evidence'


def evaluate(db, config=None):
    """Label every post with a decision-window read. Baselines are the same platform's *earlier* posts."""
    cfg = {**DEFAULTS, **(config or {})}
    win, reach = cfg['decision_window'], cfg['reach_metric']
    by_platform = {}
    for post in ms.posts(db):
        r = ms.window_value(db, post['post_key'], win, reach)
        if r is None or not r['value']:
            continue
        rates = {}
        for name in cfg['rate_metrics']:
            v = ms.window_value(db, post['post_key'], win, name)
            if v is not None:
                rates[name] = v['value']
        by_platform.setdefault(post['platform'], []).append({'post': post, 'reach': r['value'], 'counts': rates})
    out = []
    for platform, rows in by_platform.items():
        for i, row in enumerate(rows):
            prior = rows[max(0, i - cfg['baseline_n']):i]
            entry = {'post_key': row['post']['post_key'], 'item_id': row['post']['item_id'], 'platform': platform,
                     'reach': row['reach'], 'baseline_n': len(prior)}
            if len(prior) < cfg['min_cell_n']:
                entry.update(label='insufficient_evidence', p_exceed=None, rates={})
                out.append(entry)
                continue
            logs = [math.log1p(p['reach']) for p in prior]
            s0 = statistics.pstdev(logs) or cfg['s0_default']
            dist = distribution_score(math.log1p(row['reach']), logs, s0, cfg['nu0'])
            scored = {}
            for name, k in row['counts'].items():
                pairs = [(p['counts'][name], p['reach']) for p in prior if name in p['counts']]
                if not pairs:
                    continue
                kappa = kappa_mom(pairs, cfg['kappa_prior'], cfg['kappa_clamp'], cfg['kappa_mom_min_n'])
                s = rate_score(k, row['reach'], pairs, kappa)
                if s:
                    scored[name] = s
            entry.update(label=label(dist['p_exceed'], scored, cfg['label_thresholds']), p_exceed=dist['p_exceed'],
                         rates={n: {'lift': round(s['lift'], 3), 'p_above': round(s['p_above'], 3)} for n, s in scored.items()})
            out.append(entry)
    return out
