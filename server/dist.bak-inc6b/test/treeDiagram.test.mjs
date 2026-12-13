/**
 * Tree-diagram tests — model, layout, AI validation, persistence, export and
 * Yjs collaboration compatibility.
 *
 * Run: npm.cmd run test:treediagram -w server
 *
 * The suite is intentionally mostly pure: the same model/layout code runs in
 * the browser, on the server and in this test. The HTTP portion uses a real
 * in-memory MongoDB and the existing auth/note routes so save/reload is
 * exercised through the production persistence path, not a mock.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as Y from 'yjs';
/* Make the AI path deterministic and offline BEFORE importing any app module
   that reads env (env.ts loads the repo .env with dotenv, which never
   overrides already-set variables). */
process.env.AI_PROVIDER = 'local';
process.env.OPENAI_API_KEY = '';
process.env.ALLOW_DB_FALLBACK = 'false';
process.env.SEED_ON_START = 'false';
import { TREE_DIAGRAM_VERSION, TREE_LIMITS, applyTreePreset, createTreeDiagram, estimateTreeDiagramHeight, flattenTree, layoutTree, normalizeTreeDiagram, treeAddChild, treeAddSibling, treeCount, treeDeleteNode, treeDepth, treeDiagramNestedList, treeDuplicateNode, treeFindNode, treeFindParent, treeMoveSibling, treeRenameNode, treeReparent, treeSetCollapsed, treeSetLayout, treeSetNodeStyle, treeSetStyle, treeToggleCollapse, treeRectangleOverlaps, validateTreeDiagram, } from '../services/treeDiagram/model.js';
import { TREE_AI_LIMITS, TreeValidationError, generateTreeFromSource, parseTreeModelOutput, } from '../services/treeDiagram/ai.js';
import { plainTextOf } from '../collab/docJson.js';
import { plainTextOfDoc } from '../services/ai/notes/tipTap.js';
function node(id, label, children = []) {
    return { id, label, collapsed: false, children };
}
function docWithTree(data) {
    return {
        type: 'doc',
        content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'پیش از نمودار' }] },
            {
                type: 'treeDiagram',
                attrs: {
                    data,
                    layout: data.layout,
                    style: data.style,
                    view: data.view,
                },
            },
            { type: 'paragraph', content: [{ type: 'text', text: 'پس از نمودار' }] },
        ],
    };
}
const TEST_CONFIG = {
    apiKey: 'test-key-not-real',
    baseUrl: 'https://example.invalid/v1',
    model: 'test-model',
    timeoutMs: 5_000,
    label: 'test',
    maxTokens: 1200,
    reasoningEffort: null,
};
function fakeReply(tree) {
    const content = typeof tree === 'string' ? tree : JSON.stringify(tree);
    return {
        ok: true,
        status: 200,
        data: { choices: [{ message: { content } }] },
        text: JSON.stringify({ choices: [{ message: { content } }] }),
    };
}
describe('tree model operations', () => {
    it('normalizes hostile structures to a bounded, unique-id hierarchy', () => {
        const input = {
            version: 1,
            root: {
                id: 'dup',
                label: 'ریشه',
                children: [
                    { id: 'dup', label: 'تکراری', children: [] },
                    { id: 'bad id!', label: 'شناسهٔ نامعتبر', children: [] },
                    { id: 'orphan', label: 'یتیم', parentId: 'missing', children: [] },
                ],
            },
        };
        const normalized = normalizeTreeDiagram(input);
        assert.equal(normalized.version, TREE_DIAGRAM_VERSION);
        const ids = flattenTree(normalized.root).map((r) => r.node.id);
        assert.equal(new Set(ids).size, ids.length, 'ids must be unique');
        assert.equal(treeCount(normalized.root), 4);
        for (const id of ids)
            assert.match(id, /^[A-Za-z0-9_-]+$/);
        /* storage normalization is defensive; strict validation is what rejects
           an explicitly bad document (orphan reference) before it is trusted */
        const strict = validateTreeDiagram(input);
        assert.equal(strict.ok, false);
        assert.ok(strict.errors.some((e) => e.includes('والد')), strict.errors.join(' '));
    });
    it('rejects cycles, duplicate ids, empty labels and non-array children', () => {
        const cycle = node('a', 'الف');
        cycle.children.push(cycle);
        assert.equal(validateTreeDiagram({ version: 1, root: cycle }).ok, false);
        const dup = { version: 1, root: node('x', 'ریشه', [node('x', 'فرزند')]) };
        assert.equal(validateTreeDiagram(dup).ok, false);
        const empty = { version: 1, root: node('e', '   ') };
        assert.equal(validateTreeDiagram(empty).ok, false);
        const badChildren = { version: 1, root: { id: 'r', label: 'ریشه', children: 'no' } };
        assert.equal(validateTreeDiagram(badChildren).ok, false);
        assert.equal(validateTreeDiagram({ version: 99, root: node('r', 'ریشه') }).ok, false);
    });
    it('edits immutably: add, rename, duplicate, reorder, reparent and delete', () => {
        const original = createTreeDiagram();
        const originalCount = treeCount(original.root);
        const added = treeAddChild(original, original.root.id, 'شاخهٔ سوم');
        assert.ok(added.nodeId);
        assert.equal(treeCount(original.root), originalCount, 'input must not be mutated');
        assert.equal(treeCount(added.data.root), originalCount + 1);
        assert.ok(treeFindNode(added.data.root, added.nodeId));
        const renamed = treeRenameNode(added.data, added.nodeId, 'نام تازه');
        assert.equal(treeFindNode(renamed.root, added.nodeId)?.label, 'نام تازه');
        const duplicated = treeDuplicateNode(renamed, added.nodeId);
        assert.ok(duplicated.nodeId);
        assert.notEqual(duplicated.nodeId, added.nodeId);
        assert.equal(treeCount(duplicated.data.root), originalCount + 2);
        const firstChild = renamed.root.children[0];
        const moved = treeMoveSibling(renamed, firstChild.id, 1);
        assert.equal(moved.root.children[1].id, firstChild.id);
        const target = renamed.root.children[1];
        const reparent = treeReparent(renamed, added.nodeId, target.id);
        assert.equal(reparent.error, undefined);
        assert.ok(treeFindParent(reparent.data.root, added.nodeId)?.id === target.id);
        const cycle = treeReparent(reparent.data, target.id, added.nodeId);
        assert.ok(cycle.error, 'a node cannot move under its own descendant');
        const deleted = treeDeleteNode(reparent.data, target.id);
        assert.equal(deleted.error, undefined);
        assert.equal(treeFindNode(deleted.data.root, target.id), null);
        assert.equal(treeDeleteNode(deleted.data, deleted.data.root.id).error?.length > 0, true);
    });
    it('handles sibling creation, collapse and large-tree limits without throwing', () => {
        const data = createTreeDiagram();
        const first = data.root.children[0];
        const sibling = treeAddSibling(data, first.id);
        assert.ok(sibling.nodeId);
        assert.equal(sibling.data.root.children[1].id, sibling.nodeId);
        const collapsed = treeToggleCollapse(sibling.data, data.root.id);
        assert.equal(collapsed.root.collapsed, true);
        assert.equal(flattenTree(collapsed.root).length, 1);
        assert.equal(flattenTree(collapsed.root, { includeCollapsedChildren: true }).length, 4);
        assert.equal(treeSetCollapsed(collapsed, false).root.collapsed, false);
    });
    it('applies presets and reads/augments every versioned setting', () => {
        let data = createTreeDiagram();
        data = treeSetStyle(data, { connectorStyle: 'dashed', background: '#fff7ed', fontSize: 17 });
        data = treeSetNodeStyle(data, data.root.id, { background: '#ecfdf5', shape: 'hexagon' });
        assert.equal(data.style.connectorStyle, 'dashed');
        assert.equal(data.root.style?.shape, 'hexagon');
        /* a preset is a coordinated reset of global style + depth palette */
        data = applyTreePreset(data, 'medical');
        assert.equal(data.style.background, '#f0fdfa');
        assert.equal(data.style.connectorStyle, 'solid');
        assert.equal(data.layout.direction, 'vertical');
        assert.equal(data.root.style?.background, '#f0fdfa');
        assert.equal(data.root.style?.borderColor, '#0f766e');
        /* layout and per-node overrides still work after applying a preset */
        data = treeSetLayout(data, { direction: 'horizontal', orientation: 'ltr', gapX: 31 });
        data = treeSetNodeStyle(data, data.root.id, { shape: 'hexagon', background: '#ecfdf5' });
        assert.equal(data.layout.direction, 'horizontal');
        assert.equal(data.root.style?.shape, 'hexagon');
        assert.equal(normalizeTreeDiagram(data).version, TREE_DIAGRAM_VERSION);
    });
});
describe('tree layout', () => {
    function wideTree() {
        const data = createTreeDiagram();
        data.root.children = [
            node('a', 'شاخهٔ راست', [node('a1', 'برگ یک'), node('a2', 'برگ دو')]),
            node('b', 'شاخهٔ چپ', [node('b1', 'برگ سه'), node('b2', 'برگ چهار')]),
        ];
        return data;
    }
    it('lays out vertical RTL without overlap or clipping', () => {
        const data = wideTree();
        const layout = layoutTree(data);
        assert.equal(layout.nodes.length, 7);
        assert.equal(layout.edges.length, 6);
        assert.deepEqual(treeRectangleOverlaps(layout), []);
        for (const n of layout.nodes) {
            assert.ok(n.x >= 0 && n.y >= 0);
            assert.ok(n.x + n.width <= layout.width);
            assert.ok(n.y + n.height <= layout.height);
        }
        const first = layout.nodes.find((n) => n.node.id === 'a');
        const second = layout.nodes.find((n) => n.node.id === 'b');
        assert.ok(first.x > second.x, 'RTL first child should be on the right');
    });
    it('lays out horizontal LTR/RTL with valid connectors', () => {
        let data = wideTree();
        data = treeSetLayout(data, { direction: 'horizontal', orientation: 'ltr' });
        const ltr = layoutTree(data);
        assert.deepEqual(treeRectangleOverlaps(ltr), []);
        const a = ltr.nodes.find((n) => n.node.id === 'a');
        const b = ltr.nodes.find((n) => n.node.id === 'b');
        assert.ok(a.y < b.y, 'LTR siblings are stacked top-to-bottom in source order');
        for (const edge of ltr.edges) {
            assert.match(edge.path, /^M [\d.-]+ [\d.-]+ H /);
            assert.ok(edge.path.length > 10);
        }
        const rtl = layoutTree(treeSetLayout(data, { orientation: 'rtl' }));
        assert.deepEqual(treeRectangleOverlaps(rtl), []);
        const ra = rtl.nodes.find((n) => n.node.id === 'a');
        const rb = rtl.nodes.find((n) => n.node.id === 'b');
        assert.ok(ra.y < rb.y, 'orientation only mirrors the horizontal axis');
    });
    it('wraps very long labels and flags truncation instead of expanding forever', () => {
        const long = 'واژه‌های بسیار طولانی برای آزمون شکستن برچسب در نمودار درختی '.repeat(6);
        const data = createTreeDiagram();
        data.root.children = [node('long', long)];
        data.layout.maxNodeWidth = 180;
        const layout = layoutTree(data);
        const laid = layout.nodes.find((n) => n.node.id === 'long');
        assert.ok(laid.width <= 180, `width ${laid.width}`);
        assert.ok(laid.height > 40);
        assert.ok(laid.lines.length > 1 && laid.lines.length <= 9);
        assert.equal(laid.truncated, true);
        assert.deepEqual(treeRectangleOverlaps(layout), []);
    });
    it('handles deep and wide trees with no overlapping boxes', () => {
        const deep = createTreeDiagram();
        let cursor = deep.root;
        for (let i = 0; i < TREE_LIMITS.maxDepth - 1; i += 1) {
            const child = node(`deep-${i}`, `سطح ${i + 2}`);
            cursor.children.push(child);
            cursor = child;
        }
        assert.ok(treeDepth(deep.root) >= 10);
        assert.deepEqual(treeRectangleOverlaps(layoutTree(deep)), []);
        const wide = createTreeDiagram();
        wide.root.children = [];
        for (let i = 0; i < 40; i += 1) {
            wide.root.children.push(node(`wide-${i}`, `گرهٔ شمارهٔ ${i + 1}`));
        }
        const wideLayout = layoutTree(wide);
        assert.equal(wideLayout.edges.length, 40);
        assert.deepEqual(treeRectangleOverlaps(wideLayout), []);
        const large = createTreeDiagram();
        let id = 0;
        const addLevel = (parent, depth) => {
            for (let i = 0; i < 5 && id < 150; i += 1) {
                const child = node(`n-${id++}`, `موضوع ${id}`);
                parent.children.push(child);
                if (depth > 0)
                    addLevel(child, depth - 1);
            }
        };
        large.root.children = [];
        addLevel(large.root, 2);
        assert.ok(treeCount(large.root) >= 100);
        const largeLayout = layoutTree(large);
        assert.equal(largeLayout.edges.length, treeCount(large.root) - 1);
        assert.deepEqual(treeRectangleOverlaps(largeLayout), []);
        assert.ok(Number.isFinite(largeLayout.width) && Number.isFinite(largeLayout.height));
    });
    it('estimates A4/PDF height by proportional scaling, not clipping', () => {
        const data = createTreeDiagram();
        for (let i = 0; i < 30; i += 1)
            data.root.children.push(node(`p-${i}`, `گرهٔ ${i} با متن کوتاه`));
        const layout = layoutTree(data);
        const estimate = estimateTreeDiagramHeight(data, 730);
        assert.ok(estimate > 0 && estimate <= 1400);
        if (layout.width > 730)
            assert.ok(estimate < layout.height + 28);
    });
    it('produces semantic Word fallback HTML with every label escaped', () => {
        const data = createTreeDiagram();
        data.root.label = 'ریشه <script> & "نقل قول"';
        data.root.children.push(node('w1', 'فرزند <b>پررنگ</b>'));
        const html = treeDiagramNestedList(data);
        assert.match(html, /<ul/);
        assert.match(html, /<li/);
        assert.ok(html.includes('&lt;script&gt;'));
        assert.ok(html.includes('&amp;'));
        assert.equal(html.includes('<script>'), false);
        assert.ok(html.includes('فرزند'));
    });
});
describe('AI tree validation and generation', () => {
    it('parses valid fenced JSON and replaces model ids with stable server ids', () => {
        const parsed = parseTreeModelOutput('```json\n{"root":{"id":"evil id","label":"**ریشه**","children":[{"label":"فرزند","children":[]}]}}\n```');
        assert.equal(parsed.count, 2);
        assert.equal(parsed.depth, 1);
        assert.equal(parsed.root.id, 'ai-1');
        assert.equal(parsed.root.label, 'ریشه');
        assert.equal(parsed.root.children[0].id, 'ai-2');
    });
    it('rejects invalid JSON, missing labels, bad children, wrong shape and cycles', () => {
        assert.throws(() => parseTreeModelOutput('not json'), TreeValidationError);
        assert.throws(() => parseTreeModelOutput({ root: { children: [] } }), TreeValidationError);
        assert.throws(() => parseTreeModelOutput({ root: { label: '  ' } }), TreeValidationError);
        assert.throws(() => parseTreeModelOutput({ root: { label: 'x', children: 'nope' } }), TreeValidationError);
        assert.throws(() => parseTreeModelOutput([{ label: 'x' }]), TreeValidationError);
        const cycle = { label: 'چرخه', children: [] };
        cycle.children.push(cycle);
        assert.throws(() => parseTreeModelOutput({ root: cycle }), TreeValidationError);
        const deep = { label: '0', children: [{ label: '1', children: [{ label: '2', children: [] }] }] };
        assert.throws(() => parseTreeModelOutput(deep, { maxDepth: 1 }), TreeValidationError);
        const many = { label: 'r', children: Array.from({ length: 5 }, (_, i) => ({ label: `c${i}`, children: [] })) };
        assert.throws(() => parseTreeModelOutput(many, { maxNodes: 4 }), TreeValidationError);
    });
    it('warns when labels have no evidence in the source without deleting them', () => {
        const parsed = parseTreeModelOutput({ root: { label: 'قلب', children: [{ label: 'میکروب خیالی', children: [] }] } }, { sourceText: 'قلب عضو اصلی گردش خون است.' });
        assert.equal(parsed.root.children[0].label, 'میکروب خیالی');
        assert.ok(parsed.warnings.some((w) => w.includes('میکروب خیالی')));
    });
    it('uses a genuine provider reply and returns a versioned AI document', async () => {
        let calls = 0;
        const result = await generateTreeFromSource(TEST_CONFIG, 'test-provider', { text: 'قلب خون را پمپ می‌کند. قلب به شش‌ها و بدن خون می‌فرستد.', maxNodes: 20 }, {
            chat: async () => {
                calls += 1;
                return fakeReply({ root: { label: 'قلب', children: [{ label: 'شش‌ها', children: [] }] } });
            },
        });
        assert.equal(calls, 1);
        assert.equal(result.data.version, TREE_DIAGRAM_VERSION);
        assert.equal(result.data.root.label, 'قلب');
        assert.equal(result.data.meta?.aiGenerated, true);
        assert.equal(result.data.meta?.provider, 'test-provider');
        assert.equal(result.data.meta?.model, 'test-model');
        assert.equal(result.data.meta?.note, undefined);
        assert.equal(treeCount(result.data.root), 2);
    });
    it('repairs one malformed reply with a real second model call, then fails honestly', async () => {
        let calls = 0;
        const reply = await generateTreeFromSource(TEST_CONFIG, 'test-provider', { text: 'ریشه و یک فرزند.' }, {
            chat: async () => {
                calls += 1;
                return calls === 1
                    ? fakeReply({ root: { children: [] } })
                    : fakeReply({ root: { label: 'ریشه', children: [{ label: 'فرزند', children: [] }] } });
            },
        });
        assert.equal(calls, 2);
        assert.equal(reply.data.root.children[0].label, 'فرزند');
        await assert.rejects(generateTreeFromSource(TEST_CONFIG, 'test-provider', { text: 'متن کافی برای تولید.' }, {
            chat: async () => ({ ok: false, status: 500, data: null, text: 'upstream exploded' }),
        }), /تولید نمودار|سرویس|سرور/);
    });
    it('chunks long sources on topic boundaries and discloses the merge', async () => {
        const part = 'این بخش شامل توضیح مفصلی دربارهٔ عملکرد قلب و گردش خون است. '.repeat(180);
        const source = `# بخش یک\n${part}\n\n# بخش دو\n${part}`;
        assert.ok(source.length > TREE_AI_LIMITS.chunkChars);
        let calls = 0;
        const result = await generateTreeFromSource(TEST_CONFIG, 'test-provider', { text: source, maxNodes: 30 }, {
            chat: async (_config, body) => {
                calls += 1;
                const messages = body.messages;
                const payload = JSON.parse(messages[1].content);
                const heading = payload.sourceText.split('\n')[0].trim() || `بخش ${calls}`;
                return fakeReply({ root: { label: heading, children: [{ label: 'قلب', children: [] }] } });
            },
        });
        assert.ok(calls >= 2, `expected at least 2 chunks, got ${calls}`);
        assert.equal(result.chunked, true);
        assert.ok(result.chunkCount >= 2);
        assert.ok(result.data.meta?.chunked);
        assert.ok(result.warnings.some((w) => w.includes('تقسیم')));
        assert.ok(treeCount(result.data.root) >= 3);
    });
    it('splits one oversized paragraph at sentence boundaries without dropping its tail', async () => {
        const sentence = 'قلب خون را پمپ می‌کند و اکسیژن را به بافت‌ها می‌رساند. ';
        const source = sentence.repeat(Math.ceil(16_000 / sentence.length)) + 'ZYXENDTOKEN';
        assert.ok(source.length > TREE_AI_LIMITS.chunkChars);
        const seen = [];
        const result = await generateTreeFromSource(TEST_CONFIG, 'test-provider', { text: source, maxNodes: 30 }, {
            chat: async (_config, body) => {
                const messages = body.messages;
                const payload = JSON.parse(messages[1].content);
                seen.push(payload.sourceText);
                return fakeReply({ root: { label: 'قلب', children: [] } });
            },
        });
        assert.equal(result.chunked, true);
        assert.ok(seen.length >= 2);
        assert.ok(seen.join('\n').includes('ZYXENDTOKEN'), 'the final source token must reach the model');
        assert.ok(seen.every((text) => text.length <= TREE_AI_LIMITS.chunkChars + 8));
    });
    it('rejects too many topic chunks instead of silently dropping the tail', async () => {
        const source = Array.from({ length: TREE_AI_LIMITS.maxChunks + 2 }, (_, i) => `# بخش ${i + 1}\n${'توضیح کوتاه دربارهٔ قلب و گردش خون. '.repeat(12)}`).join('\n\n');
        let calls = 0;
        await assert.rejects(generateTreeFromSource(TEST_CONFIG, 'test-provider', { text: source }, {
            chat: async () => {
                calls += 1;
                return fakeReply({ root: { label: 'قلب', children: [] } });
            },
        }), /حداکثر|هیچ بخشی/);
        assert.equal(calls, 0, 'no provider call may run when the source cannot be chunked completely');
    });
    it('never substitutes a fake tree when the provider is absent', async () => {
        await assert.rejects(generateTreeFromSource(TEST_CONFIG, 'none', { text: 'متن کافی برای تولید.' }, {
            chat: async () => ({ ok: false, status: 503, data: null, text: 'no provider' }),
        }), (error) => error instanceof Error && error.message.includes('سرویس'));
    });
});
/* ── HTTP persistence + collaboration ─────────────────────────────────── */
let mongo;
let app;
let token = '';
let userId = '';
async function buildApp() {
    const { errorHandler, notFound } = await import('../middleware/error.js');
    const authRoutes = (await import('../routes/auth.js')).default;
    const noteRoutes = (await import('../routes/notes.js')).default;
    const treeRoutes = (await import('../routes/treeDiagram.js')).default;
    const instance = express();
    instance.use(express.json({ limit: '20mb' }));
    instance.use('/api/auth', authRoutes);
    instance.use('/api/notes', noteRoutes);
    instance.use('/api/ai/tree', treeRoutes);
    instance.use('/api', notFound);
    instance.use(errorHandler);
    return instance;
}
describe('tree diagram API, persistence and collaboration', () => {
    before(async () => {
        mongo = await MongoMemoryServer.create();
        await mongoose.connect(mongo.getUri('tree-diagram-test'));
        app = await buildApp();
        const res = await request(app)
            .post('/api/auth/register')
            .send({ name: 'آزمون نمودار', email: `tree${Date.now()}@test.local`, password: 'test12345678' });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        token = res.body.token;
        userId = String(res.body.user.id);
    });
    after(async () => {
        await mongoose.disconnect();
        if (mongo)
            await mongo.stop();
    });
    it('requires authentication and reports provider capabilities without secrets', async () => {
        assert.equal((await request(app).get('/api/ai/tree/capabilities')).status, 401);
        assert.equal((await request(app).post('/api/ai/tree/generate').send({ text: 'متن کافی برای نمودار' })).status, 401);
        const cap = await request(app)
            .get('/api/ai/tree/capabilities')
            .set('Authorization', `Bearer ${token}`);
        assert.equal(cap.status, 200, JSON.stringify(cap.body));
        assert.equal(typeof cap.body.provider, 'string');
        assert.equal(typeof cap.body.aiAvailable, 'boolean');
        assert.equal(cap.body.limits.maxNodes, TREE_AI_LIMITS.maxNodes);
        const raw = JSON.stringify(cap.body);
        assert.equal(/apiKey|api_key|secret|sk-/.test(raw), false);
    });
    it('returns a clear 503 instead of a fake diagram when no provider is configured', async () => {
        /* force "own key required but absent" so the result cannot depend on the
           machine's real .env containing an operator key */
        const { Settings } = await import('../models/Settings.js');
        await Settings.findOneAndUpdate({ userId }, {
            userId,
            ai: {
                useOwnKey: true,
                provider: 'openai',
                baseUrl: 'https://api.openai.com/v1',
                model: 'gpt-test',
                apiKeyEnc: '',
                keyHint: '',
                fallback: 'none',
            },
        }, { upsert: true });
        const cap = await request(app)
            .get('/api/ai/tree/capabilities')
            .set('Authorization', `Bearer ${token}`);
        assert.equal(cap.status, 200);
        assert.equal(cap.body.aiAvailable, false);
        const generated = await request(app)
            .post('/api/ai/tree/generate')
            .set('Authorization', `Bearer ${token}`)
            .send({ text: 'قلب خون را در بدن پمپ می‌کند و اکسیژن می‌رساند.' });
        assert.equal(generated.status, 503, JSON.stringify(generated.body));
        assert.match(generated.body.error, /هوش مصنوعی|کلید|در دسترس/);
        assert.equal(generated.body.data, undefined);
    });
    it('saves a structured tree atom, reloads it, and updates it through normal autosave', async () => {
        let data = createTreeDiagram();
        data.root.label = 'دستگاه گردش خون';
        data.root.children = [
            node('heart', 'قلب', [node('atrium', 'دهلیز'), node('ventricle', 'بطن')]),
            node('vessels', 'رگ‌ها'),
        ];
        data = treeSetStyle(data, { borderColor: '#0f766e', background: '#f0fdfa' });
        const doc = docWithTree(data);
        const plain = plainTextOf(doc);
        assert.ok(plain.includes('دستگاه گردش خون'));
        assert.ok(plain.includes('دهلیز'));
        const created = await request(app)
            .post('/api/notes')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'یادداشت نمودار', content: doc, plainText: plain });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        const noteId = created.body.note._id;
        assert.equal(created.body.note.plainText.includes('بطن'), true);
        const loaded = await request(app)
            .get(`/api/notes/${noteId}`)
            .set('Authorization', `Bearer ${token}`);
        assert.equal(loaded.status, 200);
        const savedNode = loaded.body.note.content.content.find((n) => n.type === 'treeDiagram');
        assert.ok(savedNode, 'treeDiagram node must survive save/reload');
        assert.equal(savedNode.attrs.data.version, TREE_DIAGRAM_VERSION);
        assert.equal(savedNode.attrs.data.root.children[0].children[1].label, 'بطن');
        assert.equal(savedNode.attrs.style.background, '#f0fdfa');
        assert.equal(savedNode.attrs.layout.direction, 'vertical');
        assert.ok(savedNode.attrs.view.zoom >= TREE_LIMITS.minZoom);
        const strict = validateTreeDiagram(savedNode.attrs.data);
        assert.equal(strict.ok, true, strict.errors.join('; '));
        const renamed = treeRenameNode(data, 'atrium', 'دهلیز راست');
        const patchedDoc = docWithTree(renamed);
        const patched = await request(app)
            .patch(`/api/notes/${noteId}`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            content: patchedDoc,
            plainText: plainTextOf(patchedDoc),
            baseRevision: loaded.body.note.revision ?? 0,
        });
        assert.equal(patched.status, 200, JSON.stringify(patched.body));
        const reloaded = await request(app)
            .get(`/api/notes/${noteId}`)
            .set('Authorization', `Bearer ${token}`);
        const reloadedNode = reloaded.body.note.content.content.find((n) => n.type === 'treeDiagram');
        assert.equal(reloadedNode.attrs.data.root.children[0].children[0].label, 'دهلیز راست');
        assert.ok(reloaded.body.note.plainText.includes('دهلیز راست'));
        /* text projections used by search/outline/AI all see attr-only labels */
        assert.ok(plainTextOfDoc(patchedDoc).includes('دهلیز راست'));
        assert.equal(plainTextOf(patchedDoc).includes('رگ‌ها'), true);
    });
    it('carries the structured attrs through a Yjs collaboration update', () => {
        const data = createTreeDiagram();
        data.root.children.push(node('collab', 'گرهٔ همکاری'));
        const first = docWithTree(data).content[1].attrs;
        const source = new Y.Doc();
        const fragment = source.getXmlFragment('default');
        const element = new Y.XmlElement('treeDiagram');
        for (const [key, value] of Object.entries(first))
            element.setAttribute(key, value);
        fragment.insert(0, [element]);
        const update = Y.encodeStateAsUpdate(source);
        const target = new Y.Doc();
        Y.applyUpdate(target, update);
        const restored = target.getXmlFragment('default').get(0);
        assert.equal(restored.nodeName, 'treeDiagram');
        const attrs = restored.getAttributes();
        const restoredData = normalizeTreeDiagram(attrs.data);
        assert.equal(restoredData.root.children.some((c) => c.label === 'گرهٔ همکاری'), true);
        assert.deepEqual(attrs.style, data.style);
        assert.deepEqual(attrs.layout, data.layout);
        assert.deepEqual(attrs.view, data.view);
        /* no functions/undefined: the whole atom is JSON/Yjs-safe */
        assert.equal(JSON.stringify(attrs).includes('undefined'), false);
    });
});
