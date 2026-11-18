"""Model interfaces: a caption writer and a judge, plus a deterministic fake for tests and demos.

The core never imports a model SDK. ``engine.models.anthropic_adapter`` imports ``anthropic``
lazily, only when a brand's config asks for it (``"model": {"provider": "anthropic"}``).
"""
from typing import Protocol, runtime_checkable

from engine.util import digest


@runtime_checkable
class CaptionModel(Protocol):
    name: str

    def draft_caption(self, brief: dict) -> str:
        """Return one caption for the brief (see engine.items.brief)."""


@runtime_checkable
class Judge(Protocol):
    name: str

    def judge(self, brief: dict, caption: str) -> dict:
        """Return {'verdict': 'pass'|'revise', 'score': 0..1, 'reasons': [str]}."""


class FakeCaptionModel:
    """Deterministic: the same brief always gives the same caption. No network, no randomness."""
    name = 'fake'

    OPENERS = ('New one', 'Fresh from the room', 'Straight off the bench', 'Just finished', 'Tonight')

    def draft_caption(self, brief):
        pick = int(digest(brief)[:8], 16)
        opener = self.OPENERS[pick % len(self.OPENERS)]
        title = brief.get('title', 'this')
        kind = str(brief.get('content_type', '')).replace('_', ' ')
        return f'{opener}: {title} ({kind}).'


class FakeJudge:
    """Rule-based judge: flags captions that use a word from the brand's avoid list or run long."""
    name = 'fake-judge'

    def __init__(self, max_chars=220):
        self.max_chars = max_chars

    def judge(self, brief, caption):
        reasons = []
        low = caption.lower()
        for word in brief.get('avoid', []):
            if word.lower() in low:
                reasons.append(f'uses avoided word: {word}')
        if len(caption) > self.max_chars:
            reasons.append(f'longer than {self.max_chars} characters')
        score = max(0.0, 1.0 - 0.4*len(reasons))
        return {'verdict': 'revise' if reasons else 'pass', 'score': score, 'reasons': reasons}


def for_brand(brand):
    """(CaptionModel, Judge) for a brand's config. Unknown or missing provider -> the fakes."""
    provider = (brand.model or {}).get('provider', 'fake')
    if provider == 'anthropic':
        from engine.models.anthropic_adapter import AnthropicCaptionModel, AnthropicJudge
        return AnthropicCaptionModel(brand.model_id), AnthropicJudge(brand.model_id)
    return FakeCaptionModel(), FakeJudge()
