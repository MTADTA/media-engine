import contextlib
import io
import json

from engine import cli, ledger, brand as brand_mod
from tests.helpers import HomeCase


class CliTests(HomeCase):
    def run_cli(self, *argv):
        out = io.StringIO()
        err = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = cli.main(['--home', str(self.home), *argv])
        return code, out.getvalue(), err.getvalue()

    def test_init_is_usable_and_cannot_overwrite_brand(self):
        code, out, _ = self.run_cli('init', '--brand', 'community', '--name', 'Community',
                                    '--timezone', 'America/New_York', '--platform', 'instagram')
        self.assertEqual(code, 0)
        b = brand_mod.load('community', self.home)
        self.assertEqual(b.name, 'Community')
        self.assertEqual(b.platforms, ('instagram',))
        self.assertEqual(b.cap('instagram'), 0)
        self.assertEqual(b.route('instagram'), 'dry_run')
        self.assertTrue(b.inbox.is_dir())
        code, out, _ = self.run_cli('hold', '--brand', 'community')
        self.assertTrue(json.loads(out)['posting_held'])
        before = (b.root/'brand.json').read_bytes()
        code, _, err = self.run_cli('init', '--brand', 'community', '--name', 'Changed')
        self.assertEqual(code, 1)
        self.assertIn('nothing overwritten', err)
        self.assertEqual((b.root/'brand.json').read_bytes(), before)

    def test_init_invalid_input_creates_nothing(self):
        for args in (('--brand', '../escape'), ('--brand', 'bad-zone', '--timezone', 'Invalid/Zone')):
            code, _, _ = self.run_cli('init', *args)
            self.assertEqual(code, 1)
        self.assertFalse((self.home/'brands'/'bad-zone').exists())

    def test_end_to_end_dry_run(self):
        b = self.make_brand('a')
        self.add_sidecar(b, 'x', title='X')
        code, out, _ = self.run_cli('ingest', '--brand', 'a')
        self.assertEqual(code, 0)
        self.assertEqual(len(json.loads(out)['captioned']), 1)
        code, out, _ = self.run_cli('plan', '--brand', 'a', '--now', '2030-01-01T00:00:00Z')
        self.assertTrue(all(r['scheduled_at'] for r in json.loads(out).values()))
        code, out, _ = self.run_cli('publish', '--brand', 'a')
        self.assertEqual(json.loads(out), {'live': False, 'results': []})   # nothing approved yet
        code, out, _ = self.run_cli('hold', '--brand', 'a')
        self.assertTrue(json.loads(out)['posting_held'])

    def test_hold_clear_needs_reason(self):
        self.make_brand('a')
        code, _, err = self.run_cli('hold', '--brand', 'a', 'clear')
        self.assertEqual(code, 1)
        self.assertIn('--reason', err)
        code, out, _ = self.run_cli('hold', '--brand', 'a', 'clear', '--reason', 'owner go')
        self.assertFalse(json.loads(out)['posting_held'])

    def test_bad_slug_is_an_error_not_a_path(self):
        code, _, err = self.run_cli('ingest', '--brand', '../etc')
        self.assertEqual(code, 1)
        self.assertIn('slug', err)

    def test_metrics_add_and_report(self):
        self.make_brand('a')
        code, out, _ = self.run_cli('metrics', '--brand', 'a', 'add', '--platform', 'instagram', '--item', 'i1',
                                    '--published', '2030-01-01T12:00:00Z', '--read-at', '2030-01-04T12:00:00Z',
                                    '--views', '1000', '--shares', '10')
        self.assertEqual(code, 0)
        code, out, _ = self.run_cli('metrics', '--brand', 'a', 'report')
        self.assertEqual(json.loads(out)[0]['label'], 'insufficient_evidence')

    def test_demo_brands_load(self):
        from pathlib import Path
        root = Path(__file__).resolve().parents[1]
        for slug in brand_mod.list_brands(root):
            b = brand_mod.load(slug, root)
            self.assertTrue(b.platforms)
            self.assertEqual(b.route(b.platforms[0]), 'dry_run')
