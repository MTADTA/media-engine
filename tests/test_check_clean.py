"""The repo itself must be clean, and the checker must catch what it claims to."""
import importlib.util
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('check_clean', ROOT/'scripts'/'check_clean.py')
cc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cc)


class CheckCleanTests(unittest.TestCase):
    def test_repository_is_clean(self):
        findings = cc.scan(ROOT)
        self.assertEqual(findings, [], '\n'.join(f'{r}:{n}: {l}' for r, n, l in findings))

    def test_catches_each_class(self):
        samples = {
            'owner name or handle': '@' + 'jor' + 'dan_example',
            'macOS user path': '/' + 'Users/someone/x',
            'macOS volume path': '/' + 'Volumes/Drive',
            'e-mail address': 'person' + '@' + 'gmail.com',
            'API key shape': 'sk-' + 'ant-' + 'a'*24,
            'Mongo-style account ID': '0123456789ab' + 'cdef01234567',
        }
        for label, text in samples.items():
            found = [f[2] for f in cc.scan_text('x.py', text)]
            self.assertIn(label, found, label)

    def test_fallback_walk_skips_what_gitignore_skips(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            keep = ['README.md', 'src/pkg/a.py', 'brands/demo/brand.json', 'brands/demo/inbox/x.json']
            skip = ['.venv/bin/activate', '.git/config', 'src/pkg/__pycache__/a.pyc', 'pkg.egg-info/PKG-INFO',
                    'build/lib/a.py', 'dist/a.whl', 'brands/demo/data/items.json']
            for name in keep + skip:
                (root/name).parent.mkdir(parents=True, exist_ok=True)
                (root/name).write_text('x')
            self.assertEqual(sorted(Path(n).as_posix() for n in cc.walk(root)), sorted(keep))

    def test_allows_safe_addresses_and_origin_line(self):
        self.assertEqual(cc.scan_text('x.md', 'noreply' + '@anthropic.com and a@example.com'), [])
        self.assertEqual(cc.scan_text('docs/ORIGIN.md', 'Designed by ' + 'Jor' + 'dan Rein' + 'ecke.'), [])
        self.assertTrue(cc.scan_text('README.md', 'Designed by ' + 'Jor' + 'dan Rein' + 'ecke.'))


if __name__ == '__main__':
    unittest.main()
