#!/usr/bin/env python3
"""Fail when tracked or untracked files carry private identifiers, local paths or key-like strings.

Run before every commit (and in CI via tests/test_check_clean.py):

    python3 scripts/check_clean.py            # exit 0 clean, 1 with findings

Two layers:
1. Regex patterns for things that should never appear in a public repo: the original owner's
   names and handles, macOS user/volume paths, e-mail addresses, Mongo-style account IDs,
   Spotify IDs, and API-key/token shapes.
2. An optional denylist of SHA-256 hashes of exact private tokens. Every word-like token in
   every file is hashed and compared. The public copy ships it empty: an unsalted hash of a
   short value (a handle, a first name) can be recovered by guessing, so only long random
   values such as account IDs belong here, and mine stay in the private copy.

Outside a git checkout (for example a downloaded ZIP) the scan walks the folder and skips the
same things .gitignore does: virtualenvs, caches, build output and per-brand data.

Allowlist: docs/ORIGIN.md may name the original designer; noreply@anthropic.com (commit
trailer) and example.com/.org/.test addresses are fine.
"""
import hashlib
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SELF = Path(__file__).resolve()
J = 'jor' + 'dan'
PATTERNS = [
    ('owner name or handle', re.compile(r'(?i)\b' + J + r'(?:[\s_.-]*rein)?|rein' + r'ecke')),
    ('macOS user path', re.compile(r'/' + r'Users/[A-Za-z]')),
    ('macOS volume path', re.compile(r'/' + r'Volumes/')),
    ('e-mail address', re.compile(r'[A-Za-z0-9._%+-]+@(?!(?:example\.(?:com|org|net)|[a-z0-9.-]+\.test\b|anthropic\.com\b))'
                                  r'[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}')),
    ('Mongo-style account ID', re.compile(r'(?<![0-9a-fA-F])[0-9a-f]{24}(?![0-9a-fA-F])')),
    ('Spotify ID in context', re.compile(r'(?i)spotify[^\n]{0,40}?\b[A-Za-z0-9]{22}\b')),
    ('YouTube channel ID', re.compile(r'\bUC[A-Za-z0-9_-]{22}\b')),
    ('API key shape', re.compile(r'\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{16,}|sk_(?:live|test)_[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{16}'
                                 r'|gh[pousr]_[A-Za-z0-9]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,})')),
    ('bearer token literal', re.compile(r'Bearer\s+[A-Za-z0-9._~+/=-]{20,}')),
    ('secret assignment', re.compile(r'(?i)\b(?:api[_-]?key|secret|token|password)\b["\']?\s*[:=]\s*["\'][A-Za-z0-9_\-./+=]{20,}["\']')),
    ('private key block', re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----')),
]
# sha256(lowercased token) of exact private values. Empty in the public copy (see docstring).
DENY_HASHES = set()
TOKEN = re.compile(r'[A-Za-z0-9_.-]{6,64}')
# (relative path, label) pairs that are allowed.
ALLOW = {('docs/ORIGIN.md', 'owner name or handle')}
SKIP_SUFFIXES = {'.mp4', '.mov', '.png', '.jpg', '.jpeg', '.webp', '.sqlite3', '.pyc'}
# Used only when git is not available; mirrors .gitignore.
SKIP_DIRS = {'.git', '.venv', 'venv', '__pycache__', 'build', 'dist', '.DS_Store'}


def walk(root):
    """Fallback file list for a tree that is not a git checkout."""
    names = []
    for p in root.rglob('*'):
        rel = p.relative_to(root)
        parts = rel.parts
        if not p.is_file() or SKIP_DIRS & set(parts) or any(part.endswith('.egg-info') for part in parts):
            continue
        if len(parts) > 2 and parts[0] == 'brands' and parts[2] == 'data':
            continue
        names.append(str(rel))
    return names


def files(root=ROOT):
    try:
        out = subprocess.run(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
                             cwd=root, capture_output=True, check=True).stdout
        names = [n for n in out.decode().split('\0') if n]
    except (OSError, subprocess.CalledProcessError):
        names = walk(root)
    return sorted(root/n for n in names)


def scan_text(rel, text):
    found = []
    for lineno, line in enumerate(text.splitlines(), 1):
        for label, pattern in PATTERNS:
            if (rel, label) in ALLOW:
                continue
            if pattern.search(line):
                found.append((rel, lineno, label))
        for tok in TOKEN.findall(line):
            for cand in {tok, tok.strip('._-'), tok.lstrip('@')}:
                if hashlib.sha256(cand.lower().encode()).hexdigest() in DENY_HASHES:
                    found.append((rel, lineno, 'denylisted private token'))
    return found


def scan(root=ROOT):
    findings = []
    for path in files(root):
        if path.resolve() == SELF or path.suffix.lower() in SKIP_SUFFIXES or not path.is_file():
            continue
        data = path.read_bytes()
        if b'\0' in data[:4096]:
            continue
        rel = path.relative_to(root).as_posix()
        findings += scan_text(rel, data.decode('utf-8', errors='replace'))
    return findings


def main(argv=None):
    root = Path(argv[0]).resolve() if argv else ROOT
    findings = scan(root)
    for rel, lineno, label in findings:
        print(f'{rel}:{lineno}: {label}')     # never print the matched text itself
    print(('FAIL: %d finding(s)' % len(findings)) if findings else 'clean: no private identifiers, paths or keys')
    return 1 if findings else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
