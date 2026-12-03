"""Command line: ``engine <command> --brand <slug>``. Every command acts on one brand only."""
import argparse
import json
import sys

from engine import PRODUCT_NAME, __version__, brand as brand_mod, items, ledger, metrics, publish, recycle, taste, timing, winners
from engine.models import for_brand
from engine.util import iso, now as utc_now, utc


def _brand(args):
    return brand_mod.load(args.brand, args.home)


def _print(value):
    print(json.dumps(value, indent=2, default=str))


def cmd_init(args):
    slug = brand_mod.check_slug(args.brand)
    root = brand_mod.home(args.home)/'brands'/slug
    platforms = list(dict.fromkeys(args.platform or ['instagram', 'tiktok', 'youtube']))
    config = {
        'slug': slug, 'name': args.name or slug, 'kind': args.kind,
        'timezone': args.timezone, 'handles': {}, 'platforms': platforms,
        'content_types': ['story', 'behind_the_scenes', 'demonstration'],
        'caps': {platform: 0 for platform in platforms},
        'voice': {'notes': [], 'avoid': []},
        'publisher': {'default': 'dry_run'}, 'model': {'provider': 'fake'},
    }
    brand_mod.from_dict(config, root)  # validate everything before creating files
    if root.exists():
        raise ValueError('Brand folder already exists; nothing overwritten: '+slug)
    root.mkdir(parents=True, exist_ok=False)
    (root/'inbox').mkdir()
    (root/'brand.json').write_text(json.dumps(config, indent=2)+'\n')
    _print({'brand': slug, 'config': str(root/'brand.json'), 'mode': 'dry_run',
            'next': 'Add media and factual JSON sidecars to inbox, then ingest and plan.'})


def cmd_brands(args):
    _print(brand_mod.list_brands(args.home))


def cmd_ingest(args):
    b = _brand(args)
    out = items.ingest(b)
    if not args.no_captions:
        model, _ = for_brand(b)
        out['captioned'] = items.draft_captions(b, model)
    _print(out)
    return 1 if out['problems'] else 0


def cmd_caption(args):
    b = _brand(args)
    model, judge = for_brand(b)
    drafted = items.draft_captions(b, model, only_missing=not args.redo)
    cat = items.load(b)
    verdicts = {i: judge.judge(items.brief(b, cat['items'][i]), cat['items'][i]['caption']) for i in drafted}
    _print({'drafted': drafted, 'judge': verdicts})


def cmd_plan(args):
    b = _brand(args)
    when = utc(args.now) if args.now else utc_now()
    _print(timing.apply_plan(b, when, args.seed))


def cmd_review(args):
    from engine.review.server import make_server
    b = _brand(args)
    server = make_server(b, args.port)
    port = server.server_address[1]
    print(f'Review for {b.name}: http://127.0.0.1:{port}/  (Ctrl-C to stop)', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


def cmd_publish(args):
    b = _brand(args)
    results = publish.run(b, live=args.live, item_ids=set(args.item or []) or None)
    _print({'live': args.live, 'results': results})
    return 0 if all(r['ok'] for r in results) else 2


def cmd_hold(args):
    b = _brand(args)
    db = ledger.connect(ledger.path_for(b))
    try:
        if args.action == 'set':
            ledger.set_hold(db, args.reason)
        elif args.action == 'clear':
            if not args.reason:
                raise ValueError('Clearing the hold needs --reason')
            ledger.clear_hold(db, args.reason)
        _print({'brand': b.slug, 'posting_held': ledger.posting_held(db), 'breakers': ledger.tripped_breakers(db)})
    finally:
        db.close()


def cmd_metrics(args):
    b = _brand(args)
    db = metrics.connect(metrics.path_for(b))
    try:
        if args.action == 'add':
            key = metrics.add_post(db, args.platform, args.published, item_id=args.item, native_id=args.native_id)
            values = {k: getattr(args, k) for k in ('views', 'likes', 'comments', 'shares', 'saves', 'follows')
                      if getattr(args, k) is not None}
            sid = metrics.add_snapshot(db, key, args.read_at or iso(), values)
            _print({'post_key': key, 'snapshot_id': sid})
        else:
            _print(winners.evaluate(db))
    finally:
        db.close()


def cmd_taste(args):
    b = _brand(args)
    db = metrics.connect(metrics.path_for(b))
    try:
        guide = taste.build(b, winners.evaluate(db))
    finally:
        db.close()
    print(taste.write(b, guide))


def cmd_recycle(args):
    b = _brand(args)
    db = metrics.connect(metrics.path_for(b))
    try:
        labels = {}
        for w in winners.evaluate(db):
            if w['item_id']:
                labels[w['item_id']] = w['label']
        runs = [{'item_id': p['item_id'], 'platform': p['platform'], 'at': p['published_at']}
                for p in metrics.posts(db) if p['item_id']]
    finally:
        db.close()
    _print(recycle.propose(b, args.item, args.platform or list(b.platforms), utc_now(), labels, runs))


def build_parser():
    p = argparse.ArgumentParser(prog=PRODUCT_NAME, description='Multi-brand media engine (stdlib core).')
    p.add_argument('--version', action='version', version=f'{PRODUCT_NAME} {__version__}')
    p.add_argument('--home', help=f'Folder holding brands/ (default: ${brand_mod.HOME_ENV} or the current folder)')
    sub = p.add_subparsers(dest='command', required=True)
    init = sub.add_parser('init', help='Create a new brand with zero caps and dry-run routes')
    init.add_argument('--brand', required=True)
    init.add_argument('--name')
    init.add_argument('--kind', default='brand')
    init.add_argument('--timezone', default='UTC')
    init.add_argument('--platform', action='append', choices=brand_mod.PLATFORMS)
    init.set_defaults(func=cmd_init)

    def with_brand(name, func, help_text):
        s = sub.add_parser(name, help=help_text)
        s.add_argument('--brand', required=True)
        s.set_defaults(func=func)
        return s

    sub.add_parser('brands', help='List configured brands').set_defaults(func=cmd_brands)
    s = with_brand('ingest', cmd_ingest, 'Index the brand inbox and draft captions')
    s.add_argument('--no-captions', action='store_true')
    s = with_brand('caption', cmd_caption, 'Draft captions (and judge them) with the brand model')
    s.add_argument('--redo', action='store_true', help='Redraft every caption (invalidates approvals)')
    s = with_brand('plan', cmd_plan, 'Suggest send times in the brand timezone')
    s.add_argument('--seed', type=int, default=0)
    s.add_argument('--now', help='ISO time with offset (default: now)')
    s = with_brand('review', cmd_review, 'Start the local review queue (127.0.0.1)')
    s.add_argument('--port', type=int, default=0, help='0 picks a free port')
    s = with_brand('publish', cmd_publish, 'Publish approved items (dry run unless --live)')
    s.add_argument('--live', action='store_true', help='Allow live routes to send (hold must be cleared too)')
    s.add_argument('--item', action='append')
    s = with_brand('hold', cmd_hold, 'Show, set or clear the posting hold')
    s.add_argument('action', choices=['status', 'set', 'clear'], nargs='?', default='status')
    s.add_argument('--reason')
    s = with_brand('metrics', cmd_metrics, 'Record a metrics read, or report winner labels')
    s.add_argument('action', choices=['add', 'report'], nargs='?', default='report')
    s.add_argument('--platform')
    s.add_argument('--item')
    s.add_argument('--native-id')
    s.add_argument('--published')
    s.add_argument('--read-at')
    for k in ('views', 'likes', 'comments', 'shares', 'saves', 'follows'):
        s.add_argument('--'+k, type=float)
    with_brand('taste', cmd_taste, 'Rebuild the brand taste guide')
    s = with_brand('recycle', cmd_recycle, 'Propose a recycle of a proven item')
    s.add_argument('--item', required=True)
    s.add_argument('--platform', action='append')
    return p


def main(argv=None):
    parser = build_parser()
    args = parser.parse_args(argv)
    if getattr(args, 'action', None) == 'add' and args.command == 'metrics' and not (args.platform and args.published):
        parser.error('metrics add needs --platform and --published')
    try:
        return args.func(args) or 0
    except (brand_mod.BrandError, items.ItemError, ValueError) as exc:
        print(f'{PRODUCT_NAME}: {exc}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
