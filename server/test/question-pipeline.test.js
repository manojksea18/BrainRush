import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startDb } from './helpers/db.js';
import { capitals, districts, fact, rng } from './helpers/facts.js';
import { VerifiedFact } from '../src/models/VerifiedFact.js';
import { GeneratedQuestion } from '../src/models/GeneratedQuestion.js';
import { SystemSetting } from '../src/models/SystemSetting.js';
import { User } from '../src/models/User.js';
import { Source } from '../src/models/Source.js';
import { RawFact } from '../src/models/RawFact.js';
import { useInlineQueue } from '../src/jobs/inline.js';
import { generateQuestions } from '../src/jobs/question-generation.js';
import { verifyKeys } from '../src/jobs/verification.js';
import { setAiClient } from '../src/ai/openai.js';
import { createApp } from '../src/app.js';

let stopDb, run = 0;
const generate = () => generateQuestions({ id: `g${++run}`, data: {} }, { rng: rng(run) });

// Stub OpenAI client: rewrites via `wordFn`, reviews via `reviewFn`.
function stubAi({ wordFn = (it) => ({ question: `Quick one: ${it.draftQuestion}`, explanation: it.draftExplanation, funFact: it.funFact }), reviewFn = () => ({ ok: true, issue: null }) } = {}) {
  const calls = [];
  setAiClient({
    responses: {
      create: async (req) => {
        calls.push(req);
        const items = JSON.parse(req.input);
        const out = req.text.format.name === 'quiz_wording'
          ? items.map((it) => ({ id: it.id, ...wordFn(it) }))
          : items.map((it) => ({ id: it.id, ...reviewFn(it) }));
        return { output_text: JSON.stringify({ items: out }), usage: { input_tokens: 1000, output_tokens: 400 } };
      },
    },
  });
  return calls;
}

beforeAll(async () => { stopDb = await startDb(); });
afterAll(() => stopDb?.());
beforeEach(async () => {
  await Promise.all([VerifiedFact.deleteMany({}), GeneratedQuestion.deleteMany({}), SystemSetting.deleteMany({}), User.deleteMany({})]);
  await VerifiedFact.insertMany([...capitals, ...districts]);
  await SystemSetting.create({ key: 'questionGeneration', value: { targetPerBucket: 4, maxPerRun: 100, model: 'test-model', puzzles: false } });
  useInlineQueue();
});
afterEach(() => setAiClient(null));

describe('question pipeline', () => {
  it('generates, validates and publishes questions with template wording when AI is off', async () => {
    const r = await generate();
    expect(r.ai).toBeNull();
    const approved = await GeneratedQuestion.find({ status: 'APPROVED' }).lean();
    // capital: 2 types x 4, area: 5 types x 4, minus the easy ones, which are never made
    expect(approved.length).toBe(24);
    for (const q of approved) {
      expect(q.difficulty).not.toBe('easy');
      expect(q.wording).toBe('template');
      expect(q.checks.every((c) => c.ok)).toBe(true);
      expect(q.sourceUrls).toContain('https://www.wikidata.org');
      expect(q.publishedAt).toBeInstanceOf(Date);
    }
    const mc = approved.find((q) => q.predicate === 'capital' && q.type === 'MULTIPLE_CHOICE');
    const subject = capitals.find((f) => f.factId === mc.spec.factIds[0]);
    expect(mc.options.find((o) => o.id === mc.answer).label).toBe(subject.object);
  });

  it('tops up to the target without duplicating questions', async () => {
    await generate();
    await generate();
    // Never above the target of 4 per (predicate, type), whatever was skipped as too easy.
    const perBucket = await GeneratedQuestion.aggregate([{ $group: { _id: { p: '$predicate', t: '$type' }, n: { $sum: 1 } } }]);
    expect(Math.max(...perBucket.map((b) => b.n))).toBeLessThanOrEqual(4);
    await GeneratedQuestion.updateMany({ predicate: 'area', type: 'MULTIPLE_CHOICE' }, { status: 'REJECTED' });
    const third = await generate();
    expect(third.inserted).toBe(4);
    const fps = await GeneratedQuestion.distinct('fingerprint');
    expect(fps.length).toBe(await GeneratedQuestion.countDocuments());
  });

  it('uses AI wording in batches and records token usage', async () => {
    const calls = stubAi();
    const r = await generate();
    expect(r.ai.inputTokens).toBeGreaterThan(0);
    const wordingCalls = calls.filter((c) => c.text.format.name === 'quiz_wording');
    expect(wordingCalls.length).toBe(3); // 24 questions / batch of 10
    expect(wordingCalls[0].model).toBe('test-model');
    expect(wordingCalls[0].text.format.strict).toBe(true);
    const q = await GeneratedQuestion.findOne({ status: 'APPROVED' }).lean();
    expect(q.prompt).toMatch(/^Quick one:/);
    expect(q.wording).toBe('ai');
    expect(q.checks.find((c) => c.name === 'ai-review').ok).toBe(true);
  });

  it('falls back to the template when AI invents a number', async () => {
    stubAi({ wordFn: (it) => ({ question: it.draftQuestion, explanation: `${it.draftExplanation} It is 123,456 km² in total.`, funFact: null }) });
    await generate();
    const numeric = await GeneratedQuestion.find({ predicate: 'area' }).lean();
    expect(numeric.every((q) => q.status === 'APPROVED' && q.wording === 'template')).toBe(true);
    expect(numeric[0].checks.find((c) => c.name === 'ai-wording').detail).toMatch(/123456/);
  });

  it('rejects questions the AI review flags as ambiguous', async () => {
    stubAi({ reviewFn: (it) => (it.type === 'RANKING' ? { ok: false, issue: 'ambiguous order' } : { ok: true, issue: null }) });
    await generate();
    const ranking = await GeneratedQuestion.find({ type: 'RANKING' }).lean();
    expect(ranking.length).toBe(4);
    expect(ranking.every((q) => q.status === 'REJECTED' && q.statusReason === 'ai-review: ambiguous order')).toBe(true);
  });

  it('keeps going with templates when the AI API fails', async () => {
    setAiClient({ responses: { create: async () => { throw new Error('503'); } } });
    await SystemSetting.updateOne({ key: 'questionGeneration' }, { $set: { 'value.aiReview': false } });
    await generate();
    expect(await GeneratedQuestion.countDocuments({ status: 'APPROVED', wording: 'template' })).toBe(24);
  });

  it('quarantines questions when a source fact changes', async () => {
    await generate();
    const dolpa = districts[0];
    const affected = await GeneratedQuestion.countDocuments({ factIds: dolpa.factId, status: 'APPROVED' });
    expect(affected).toBeGreaterThan(0);
    // A conflicting new observation arrives for Dolpa.
    await Source.create({ sourceId: 's1', name: 'S1', url: 'u', type: 'api', connector: 'wikidata', category: 'nepal', subjectType: 'nepal-district', reliability: 'high', license: 'CC0', attribution: 'a', currentBatchId: 'b1' });
    await Source.create({ sourceId: 's2', name: 'S2', url: 'u', type: 'api', connector: 'wikidata', category: 'nepal', subjectType: 'nepal-district', reliability: 'high', license: 'CC0', attribution: 'a', currentBatchId: 'b2' });
    const obs = (sourceId, batchId, value, hash) => ({ hash, sourceId, batchId, payload: {}, stage: 'EXTRACTED', subjectKey: dolpa.subjectKey, subject: 'Dolpa District', subjectType: 'nepal-district', predicate: 'area', value, unit: 'km2', category: 'nepal', firstSeenAt: new Date() });
    await RawFact.insertMany([obs('s1', 'b1', 7889, 'h1'), obs('s2', 'b2', 5000, 'h2')]);
    await verifyKeys({ data: { keys: [{ subjectKey: dolpa.subjectKey, predicate: 'area' }] } });
    expect(await GeneratedQuestion.countDocuments({ factIds: dolpa.factId, status: 'APPROVED' })).toBe(0);
    const q = await GeneratedQuestion.findOne({ factIds: dolpa.factId }).lean();
    expect(q.status).toBe('QUARANTINED');
    expect(q.statusReason).toMatch(/CONFLICTING/);
    expect(q.activeFingerprint).toBeUndefined();
  });
});

describe('retiring dropped facts', () => {
  it('unverifies a fact no current source reports and pulls its questions', async () => {
    await generate();
    await Promise.all([Source.deleteMany({}), RawFact.deleteMany({})]);
    const [dolpa, humla] = districts;
    await Source.create({ sourceId: 's-drop', name: 'S1', url: 'u', type: 'api', connector: 'wikidata', category: 'nepal', subjectType: 'nepal-district', reliability: 'high', license: 'CC0', attribution: 'a', currentBatchId: 'new', params: { predicates: ['area'] }, active: true });
    await VerifiedFact.updateMany({ factId: { $in: [dolpa.factId, humla.factId] } }, { $set: { 'sourceReferences.0.sourceId': 's-drop' } });
    // The new batch still has Humla but no longer Dolpa.
    await RawFact.create({ hash: 'h-humla', sourceId: 's-drop', batchId: 'new', stage: 'RAW', firstSeenAt: new Date(),
      payload: { item: 'Q101', label: 'Humla District', predicate: 'area', value: '5655', unit: 'Q712226' } });
    const { extractBatch } = await import('../src/jobs/extraction.js');
    await extractBatch({ data: { sourceId: 's-drop', batchId: 'new' } });

    const [d, h] = await Promise.all([VerifiedFact.findOne({ factId: dolpa.factId }).lean(), VerifiedFact.findOne({ factId: humla.factId }).lean()]);
    expect(d.verificationStatus).toBe('UNVERIFIED');
    expect(d.history.at(-1)).toMatchObject({ value: '7889', status: 'VERIFIED' });
    expect(h.verificationStatus).toBe('VERIFIED');
    expect(await GeneratedQuestion.countDocuments({ factIds: dolpa.factId, status: 'APPROVED' })).toBe(0);
    expect(await GeneratedQuestion.countDocuments({ factIds: dolpa.factId, status: 'QUARANTINED' })).toBeGreaterThan(0);
  });
});

describe('admin question endpoints', () => {
  it('lists questions and lets admins reject but never create them', async () => {
    await generate();
    const app = createApp();
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ email: 'admin@example.com', username: 'admin1', password: 'admin-pass-123' });
    await User.updateOne({ username: 'admin1' }, { role: 'admin' });

    const list = await agent.get('/api/admin/questions?status=APPROVED&limit=5');
    expect(list.body.total).toBe(24);
    const target = list.body.items[0]._id;
    const res = await agent.patch(`/api/admin/questions/${target}`).send({ status: 'REJECTED', reason: 'awkward' });
    expect(res.body.item).toMatchObject({ status: 'REJECTED', statusReason: 'Admin admin1: awkward' });
    expect((await agent.patch(`/api/admin/questions/${target}`).send({ status: 'APPROVED' })).status).toBe(400);
    expect((await agent.post('/api/admin/questions').send({ prompt: 'x' })).status).toBe(404);
    expect((await agent.get('/api/admin/questions?status=BOGUS')).status).toBe(400);
  });
});
