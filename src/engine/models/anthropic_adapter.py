"""Claude adapter for CaptionModel and Judge (optional extra: ``pip install 'engine[anthropic]'``).

The model id comes from the brand config (default ``claude-sonnet-5-5``). The key is read
from ``ANTHROPIC_API_KEY`` or the Keychain item ``<product>-anthropic``; it is passed to the
SDK client in memory and never written anywhere. Requests opt into server-side refusal
fallbacks (``fallbacks="default"``); set ``fallbacks=None`` to turn that off.
"""
import json

from engine import PRODUCT_NAME
from engine.brand import DEFAULT_MODEL
from engine.keys import KeyUnavailable, get_key, service_name

FALLBACK_BETA = 'server-side-fallback-2026-07-01'
CAPTION_SYSTEM = (
    "You write short social captions for the brand described in the brief. Match the voice notes, never use a "
    "word from the avoid list, and do not invent facts, dates, prices, people or links that are not in the brief. "
    "Reply with the caption text only.")
JUDGE_SYSTEM = (
    "You review a draft social caption against the brand brief. Pass it only if it fits the voice notes, uses no "
    "avoided word, and claims nothing that is not in the brief.")
JUDGE_SCHEMA = {
    'type': 'object',
    'properties': {'verdict': {'type': 'string', 'enum': ['pass', 'revise']},
                   'score': {'type': 'number'},
                   'reasons': {'type': 'array', 'items': {'type': 'string'}}},
    'required': ['verdict', 'score', 'reasons'],
    'additionalProperties': False,
}


class ModelRefused(RuntimeError):
    pass


def _client(api_key):
    try:
        import anthropic
    except ImportError:
        raise RuntimeError(f"Install the optional extra: pip install '{PRODUCT_NAME}[anthropic]'") from None
    return anthropic.Anthropic(api_key=api_key)


def _default_key():
    try:
        return get_key('ANTHROPIC_API_KEY', service_name('anthropic'))
    except KeyUnavailable:
        return None   # let the SDK resolve other credentials (auth token, profile)


class _Base:
    def __init__(self, model_id=DEFAULT_MODEL, client=None, effort='low', fallbacks='default'):
        self.model_id = model_id or DEFAULT_MODEL
        self._client = client
        self.effort = effort
        self.fallbacks = fallbacks
        self.name = 'anthropic:'+self.model_id

    @property
    def client(self):
        if self._client is None:
            self._client = _client(_default_key())
        return self._client

    def _create(self, system, content, max_tokens, extra_output=None):
        output_config = {'effort': self.effort, **(extra_output or {})}
        kwargs = dict(model=self.model_id, max_tokens=max_tokens, system=system,
                      messages=[{'role': 'user', 'content': content}], output_config=output_config)
        if self.fallbacks:
            response = self.client.beta.messages.create(betas=[FALLBACK_BETA], fallbacks=self.fallbacks, **kwargs)
        else:
            response = self.client.messages.create(**kwargs)
        if response.stop_reason == 'refusal':
            raise ModelRefused('The model declined this request')
        return ''.join(b.text for b in response.content if b.type == 'text').strip()


class AnthropicCaptionModel(_Base):
    def draft_caption(self, brief):
        return self._create(CAPTION_SYSTEM, 'Brief:\n'+json.dumps(brief, ensure_ascii=False, indent=2), 1024)


class AnthropicJudge(_Base):
    def judge(self, brief, caption):
        text = self._create(JUDGE_SYSTEM,
                            'Brief:\n'+json.dumps(brief, ensure_ascii=False, indent=2)+'\n\nDraft caption:\n'+caption,
                            2048, {'format': {'type': 'json_schema', 'schema': JUDGE_SCHEMA}})
        return json.loads(text)
