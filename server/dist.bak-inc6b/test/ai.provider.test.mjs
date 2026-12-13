/** Offline provider regressions: npx.cmd tsx --test server/src/test/ai.provider.test.mts */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildChatBody, defaultReasoningEffort, extractAssistantContent, isReasoningModel, } from '../services/ai/providerConfig.js';
const MESSAGES = [
    { role: 'system', content: 'sys' },
    { role: 'user', content: 'usr' },
];
describe('reasoning-model detection', () => {
    it('recognizes the OpenAI reasoning families', () => {
        for (const m of ['o1', 'o1-mini', 'o1-preview', 'o3', 'o3-mini', 'o4-mini', 'gpt-5', 'gpt-5-mini', 'gpt-5.1']) {
            assert.equal(isReasoningModel(m), true, `${m} must be treated as a reasoning model`);
        }
    });
    it('recognizes reasoning models behind a provider namespace', () => {
        assert.equal(isReasoningModel('openai/o3-mini'), true);
        assert.equal(isReasoningModel('OpenRouter/OpenAI/GPT-5'), true);
        assert.equal(isReasoningModel('deepseek/deepseek-reasoner'), true);
    });
    it('recognizes the GPT-6 family', () => {
        for (const m of ['gpt-6', 'gpt-6-luna', 'gpt-6-mini', 'gpt-6.1', 'GPT-6-Luna']) {
            assert.equal(isReasoningModel(m), true, `${m} must be treated as a reasoning model`);
        }
        assert.equal(isReasoningModel('openai/gpt-6-luna'), true);
    });
    it('leaves legacy models alone', () => {
        for (const m of ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-3.5-turbo', 'llama-3.3-70b-versatile', 'qwen2.5-72b-instruct', '']) {
            assert.equal(isReasoningModel(m), false, `${m} must NOT be treated as a reasoning model`);
        }
    });
});
describe('chat body — GPT-6', () => {
    it('uses max_completion_tokens and never max_tokens', () => {
        const body = buildChatBody({ model: 'gpt-6-luna', messages: MESSAGES, temperature: 0.2, maxTokens: 8000 });
        assert.equal(body.max_completion_tokens, 8000);
        assert.equal('max_tokens' in body, false);
    });
    it('drops temperature, which the GPT-6 family rejects', () => {
        const body = buildChatBody({ model: 'gpt-6-luna', messages: MESSAGES, temperature: 0.7, maxTokens: 100 });
        assert.equal('temperature' in body, false);
        assert.equal(body.max_completion_tokens, 100);
    });
    it('sends reasoning_effort=low by default for the GPT-6 family', () => {
        const body = buildChatBody({
            model: 'gpt-6-luna',
            messages: MESSAGES,
            maxTokens: 10,
            reasoningEffort: defaultReasoningEffort('gpt-6-luna'),
        });
        assert.equal(body.reasoning_effort, 'low');
    });
    it('lets an explicit effort override the GPT-6 default', () => {
        const body = buildChatBody({ model: 'gpt-6-luna', messages: MESSAGES, maxTokens: 10, reasoningEffort: 'high' });
        assert.equal(body.reasoning_effort, 'high');
    });
    it('sends no reasoning_effort to a legacy model', () => {
        const body = buildChatBody({ model: 'gpt-4o', messages: MESSAGES, maxTokens: 10, reasoningEffort: 'low' });
        assert.equal('reasoning_effort' in body, false);
    });
});
describe('default reasoning effort', () => {
    it('defaults GPT-6 to low so reasoning traces stay short', () => {
        assert.equal(defaultReasoningEffort('gpt-6-luna'), 'low');
        assert.equal(defaultReasoningEffort('gpt-6'), 'low');
        assert.equal(defaultReasoningEffort('openai/gpt-6-luna'), 'low');
        assert.equal(defaultReasoningEffort('GPT-6-LUNA'), 'low');
    });
    it('leaves every other model unset', () => {
        for (const m of ['gpt-5', 'o3-mini', 'gpt-4o', 'llama-3.3-70b-versatile', '']) {
            assert.equal(defaultReasoningEffort(m), null, `${m} must NOT get a default effort`);
        }
    });
});
describe('assistant content extraction', () => {
    it('reads a plain string content', () => {
        assert.equal(extractAssistantContent({ choices: [{ message: { content: '  پاسخ  ' } }] }), 'پاسخ');
    });
    it('joins an array of content parts', () => {
        assert.equal(extractAssistantContent({ choices: [{ message: { content: [{ type: 'text', text: 'سلام' }, { type: 'text', text: ' دنیا' }] } }] }), 'سلام دنیا');
    });
    it('falls back to reasoning_content when content is empty', () => {
        assert.equal(extractAssistantContent({ choices: [{ message: { content: '', reasoning_content: 'پاسخ' } }] }), 'پاسخ');
    });
    it('returns an empty string when there is no answer', () => {
        assert.equal(extractAssistantContent({ choices: [] }), '');
        assert.equal(extractAssistantContent({}), '');
    });
});
describe('chat body — reasoning models', () => {
    it('uses max_completion_tokens and never max_tokens', () => {
        const body = buildChatBody({ model: 'o3-mini', messages: MESSAGES, temperature: 0.2, maxTokens: 4000 });
        assert.equal(body.max_completion_tokens, 4000);
        assert.equal('max_tokens' in body, false);
    });
    it('drops temperature, which reasoning models reject', () => {
        const body = buildChatBody({ model: 'gpt-5', messages: MESSAGES, temperature: 0.7, maxTokens: 100 });
        assert.equal('temperature' in body, false);
        assert.equal(body.max_completion_tokens, 100);
    });
    it('sends reasoning_effort only when explicitly configured', () => {
        const withEffort = buildChatBody({ model: 'o3-mini', messages: MESSAGES, maxTokens: 10, reasoningEffort: 'high' });
        assert.equal(withEffort.reasoning_effort, 'high');
        const withoutEffort = buildChatBody({ model: 'o3-mini', messages: MESSAGES, maxTokens: 10 });
        assert.equal('reasoning_effort' in withoutEffort, false);
        const nullEffort = buildChatBody({ model: 'o3-mini', messages: MESSAGES, maxTokens: 10, reasoningEffort: null });
        assert.equal('reasoning_effort' in nullEffort, false);
    });
    it('never sends reasoning_effort to a legacy model', () => {
        const body = buildChatBody({ model: 'gpt-4o', messages: MESSAGES, maxTokens: 10, reasoningEffort: 'low' });
        assert.equal('reasoning_effort' in body, false);
    });
});
describe('chat body — legacy models', () => {
    it('keeps max_tokens and temperature', () => {
        const body = buildChatBody({ model: 'gpt-4o-mini', messages: MESSAGES, temperature: 0.35, maxTokens: 2048 });
        assert.equal(body.max_tokens, 2048);
        assert.equal(body.temperature, 0.35);
        assert.equal('max_completion_tokens' in body, false);
    });
    it('omits the token budget when none is configured', () => {
        const body = buildChatBody({ model: 'gpt-4o-mini', messages: MESSAGES, temperature: 0.2 });
        assert.equal('max_tokens' in body, false);
        assert.equal('max_completion_tokens' in body, false);
        assert.equal(body.temperature, 0.2);
    });
    it('always carries model and messages', () => {
        const body = buildChatBody({ model: 'llama-3.3-70b-versatile', messages: MESSAGES });
        assert.equal(body.model, 'llama-3.3-70b-versatile');
        assert.deepEqual(body.messages, MESSAGES);
    });
});
describe('chat body — shared invariants', () => {
    it('omits a non-numeric or non-positive budget', () => {
        const zero = buildChatBody({ model: 'gpt-4o', messages: MESSAGES, maxTokens: 0 });
        assert.equal('max_tokens' in zero, false);
        const nan = buildChatBody({ model: 'o3', messages: MESSAGES, maxTokens: Number.NaN });
        assert.equal('max_completion_tokens' in nan, false);
        const negative = buildChatBody({ model: 'o3', messages: MESSAGES, maxTokens: -5 });
        assert.equal('max_completion_tokens' in negative, false);
    });
    it('floors a fractional budget', () => {
        const body = buildChatBody({ model: 'o3-mini', messages: MESSAGES, maxTokens: 1000.9 });
        assert.equal(body.max_completion_tokens, 1000);
    });
});
