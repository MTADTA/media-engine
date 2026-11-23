import subprocess
from types import SimpleNamespace
import unittest

from engine import keys
from engine.models import CaptionModel, FakeCaptionModel, FakeJudge, Judge
from engine.models.anthropic_adapter import AnthropicCaptionModel, AnthropicJudge, FALLBACK_BETA, ModelRefused

BRIEF = {'brand_name': 'X', 'title': 'Song', 'content_type': 'original', 'voice_notes': ['Warm.'], 'avoid': ['viral']}


class FakeClient:
    def __init__(self, text='A caption.', stop='end_turn'):
        self.calls = []
        response = SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type='text', text=text)])
        create = lambda **kw: (self.calls.append(kw), response)[1]
        self.messages = SimpleNamespace(create=create)
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=create))


class FakeModelTests(unittest.TestCase):
    def test_protocols_and_determinism(self):
        m, j = FakeCaptionModel(), FakeJudge()
        self.assertIsInstance(m, CaptionModel)
        self.assertIsInstance(j, Judge)
        self.assertEqual(m.draft_caption(BRIEF), m.draft_caption(dict(BRIEF)))
        self.assertIn('Song', m.draft_caption(BRIEF))

    def test_fake_judge_flags_avoided_words(self):
        j = FakeJudge()
        self.assertEqual(j.judge(BRIEF, 'Going viral!')['verdict'], 'revise')
        self.assertEqual(j.judge(BRIEF, 'Warm words.')['verdict'], 'pass')


class AnthropicAdapterTests(unittest.TestCase):
    def test_caption_request_uses_config_model_and_fallbacks(self):
        client = FakeClient()
        m = AnthropicCaptionModel('claude-sonnet-5-5', client=client)
        self.assertIsInstance(m, CaptionModel)
        self.assertEqual(m.draft_caption(BRIEF), 'A caption.')
        call = client.calls[0]
        self.assertEqual(call['model'], 'claude-sonnet-5-5')
        self.assertEqual(call['betas'], [FALLBACK_BETA])
        self.assertEqual(call['fallbacks'], 'default')
        self.assertNotIn('thinking', call)
        self.assertNotIn('temperature', call)
        self.assertIn('Song', call['messages'][0]['content'])

    def test_no_fallbacks_uses_plain_endpoint(self):
        client = FakeClient()
        AnthropicCaptionModel('claude-opus-5-5', client=client, fallbacks=None).draft_caption(BRIEF)
        self.assertNotIn('betas', client.calls[0])

    def test_refusal_raises(self):
        with self.assertRaises(ModelRefused):
            AnthropicCaptionModel(client=FakeClient(stop='refusal')).draft_caption(BRIEF)

    def test_judge_uses_structured_output(self):
        client = FakeClient('{"verdict": "pass", "score": 0.9, "reasons": []}')
        out = AnthropicJudge(client=client).judge(BRIEF, 'Warm words.')
        self.assertEqual(out['verdict'], 'pass')
        self.assertEqual(client.calls[0]['output_config']['format']['type'], 'json_schema')


class KeyTests(unittest.TestCase):
    def test_env_first_then_keychain_never_written(self):
        boom = lambda *a, **k: (_ for _ in ()).throw(AssertionError('keychain'))
        self.assertEqual(keys.get_key('X_KEY', 's', runner=boom, env={'X_KEY': 'abc'}), 'abc')
        ok = lambda argv, **k: subprocess.CompletedProcess(argv, 0, 'from-keychain\n', '')
        self.assertEqual(keys.get_key('X_KEY', 'svc', runner=ok, env={}), 'from-keychain')
        for result in (subprocess.CompletedProcess([], 44, '', ''), subprocess.CompletedProcess([], 0, 'two words', '')):
            with self.assertRaises(keys.KeyUnavailable):
                keys.get_key('X_KEY', 'svc', runner=lambda a, r=result, **k: r, env={})
        self.assertEqual(keys.service_name('anthropic'), 'media-engine-anthropic')
