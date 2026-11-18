"""Run the publish step for a brand: every approved, scheduled item, every platform, via its route."""
from engine import approval, items as catalog_mod
from engine.publishers import PublishRefused, for_route


def run(brand, live=False, item_ids=None, publisher_kwargs=None):
    catalog = catalog_mod.load(brand)
    results = []
    for item_id, item in sorted(catalog['items'].items()):
        if item_ids and item_id not in item_ids:
            continue
        rec = approval.latest_decisions(brand).get(item_id)
        if not rec or rec['decision'] != 'yes':
            continue
        for platform in item['platforms']:
            route = brand.route(platform)
            entry = {'item_id': item_id, 'platform': platform, 'route': route}
            try:
                pub = for_route(brand, route, **((publisher_kwargs or {}).get(route, {})))
                prepared = pub.prepare(brand, item, platform)
                entry['result'] = pub.submit(prepared, live=live)
                entry['ok'] = True
            except PublishRefused as exc:
                entry['ok'] = False
                entry['refused'] = str(exc)
            results.append(entry)
    return results
