"""The package promises Python >= 3.10 and a stdlib-only core."""
import ast
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
STDLIB = set(sys.stdlib_module_names) | {'engine', 'tests', '__future__'}
OPTIONAL = {'engine/models/anthropic_adapter.py': {'anthropic'}}


class SyntaxTests(unittest.TestCase):
    def test_every_file_parses_as_python_310(self):
        for path in list((ROOT/'src').rglob('*.py')) + list((ROOT/'tests').rglob('*.py')) + list((ROOT/'scripts').rglob('*.py')):
            ast.parse(path.read_text(), filename=str(path), feature_version=(3, 10))

    def test_core_imports_only_stdlib(self):
        for path in (ROOT/'src').rglob('*.py'):
            rel = path.relative_to(ROOT/'src').as_posix()
            allowed = STDLIB | OPTIONAL.get(rel, set())
            for node in ast.walk(ast.parse(path.read_text())):
                names = []
                if isinstance(node, ast.Import):
                    names = [a.name for a in node.names]
                elif isinstance(node, ast.ImportFrom) and node.level == 0:
                    names = [node.module]
                for name in names:
                    self.assertIn(name.split('.')[0], allowed, f'{rel} imports {name}')
