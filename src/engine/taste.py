"""Taste guide: what a brand's reviewers keep saying, rebuilt deterministically from review decisions.

Rewritten small from the private engine's taste guide, keeping its rules:

- Deterministic: the same reviews give byte-identical output.
- Reviewer notes are quoted, never promoted to rules on their own; rules come only from the
  brand's own ``voice`` config.
- Links, @handles, e-mail addresses and phone numbers are removed from every quoted note.
- Audience performance is reported separately and never becomes taste.
- Output stays in the brand's data dir (``data/taste-guide.md``), which is never committed.
"""
import re

from engine import approval
from engine.util import digest, write_json

EMAIL_RE = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+')
PHONE_RE = re.compile(r'(?<![\w-])(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s?|\d{3}[\s.-]?)\d{3}[\s.-]?\d{4}(?![\w-])')
NOTES_MAX = 30


def clean(text):
    """No third-party handles or links in derived text (ported)."""
    text = re.sub(r'https?://\S+|www\.\S+', '', str(text or ''))
    text = re.sub(r'(?<![\w.])@[A-Za-z0-9_.]+', '', text)
    return re.sub(r'[ \t]+', ' ', text).strip()


def clean_note(text):
    """Contact details first (the handle rule skips an @ after a letter), then links and handles (ported)."""
    return clean(PHONE_RE.sub('', EMAIL_RE.sub('', str(text or ''))))


def build(brand, winners=None):
    records = approval.history(brand)
    counts = {d: 0 for d in approval.DECISIONS}
    notes = []
    for rec in records:
        counts[rec['decision']] += 1
        if rec['decision'] in ('change', 'no') and rec.get('notes'):
            cleaned = clean_note(rec['notes'])
            if cleaned:
                notes.append({'at': rec['at'], 'decision': rec['decision'], 'item_id': rec['item_id'], 'note': cleaned})
    notes.sort(key=lambda n: (n['at'], n['item_id']), reverse=True)
    notes = notes[:NOTES_MAX]
    guide = {'brand': brand.slug, 'voice_rules': list(brand.voice.get('notes', [])),
             'avoid': list(brand.voice.get('avoid', [])), 'decisions': counts, 'reviewer_notes': notes,
             'performance': [{'item_id': w['item_id'], 'platform': w['platform'], 'label': w['label']}
                             for w in (winners or []) if w['label'] != 'insufficient_evidence']}
    guide['digest'] = digest(guide)
    return guide


def render(guide):
    lines = [f"# Taste guide: {guide['brand']}", '', '## Voice rules (from brand config)', '']
    lines += [f'- {r}' for r in guide['voice_rules']] or ['- (none set)']
    if guide['avoid']:
        lines += ['', 'Avoid: ' + ', '.join(guide['avoid'])]
    d = guide['decisions']
    lines += ['', '## Review decisions', '', f"Yes {d['yes']} · Change {d['change']} · No {d['no']}", '',
              '## Reviewer notes (quoted, newest first; context, not rules)', '']
    lines += [f"- [{n['decision']}] {n['note']}" for n in guide['reviewer_notes']] or ['- (none yet)']
    lines += ['', '## Audience performance (separate from taste)', '']
    lines += [f"- {p['item_id']} on {p['platform']}: {p['label']}" for p in guide['performance']] or ['- (no labelled posts yet)']
    return '\n'.join(lines) + '\n'


def write(brand, guide):
    (brand.data/'taste-guide.md').write_text(render(guide))
    write_json(brand.data/'taste-guide.json', guide)
    return brand.data/'taste-guide.md'
