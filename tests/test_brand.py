import json

from engine import brand as brand_mod
from tests.helpers import HomeCase


class BrandTests(HomeCase):
    def test_slug_must_be_safe(self):
        for bad in ('../x', 'A', 'a/b', '', '-a', 'a b', None):
            with self.assertRaises(brand_mod.BrandError):
                brand_mod.check_slug(bad)
        self.assertEqual(brand_mod.check_slug('demo-1'), 'demo-1')

    def test_defaults_are_safe(self):
        root = self.home/'brands'/'bare'
        root.mkdir(parents=True)
        (root/'brand.json').write_text(json.dumps({'slug': 'bare'}))
        b = brand_mod.load('bare', self.home)
        self.assertEqual(b.cap('instagram'), 0)
        self.assertEqual(b.route('instagram'), 'dry_run')
        self.assertEqual(b.model_id, 'claude-sonnet-5-5')
        self.assertEqual(b.timezone, 'UTC')

    def test_rejects_bad_config(self):
        for bad in ({'timezone': 'Mars/Base'}, {'platforms': ['myspace']}, {'caps': {'instagram': -1}},
                    {'caps': {'instagram': 'lots'}}):
            with self.assertRaises(brand_mod.BrandError):
                brand_mod.from_dict({'slug': 'x', **bad}, self.home)

    def test_list_brands(self):
        self.make_brand('one')
        self.make_brand('two')
        (self.home/'brands'/'not-a-brand').mkdir()
        self.assertEqual(brand_mod.list_brands(self.home), ['one', 'two'])

    def test_missing_brand(self):
        with self.assertRaises(brand_mod.BrandError):
            brand_mod.load('nope', self.home)
