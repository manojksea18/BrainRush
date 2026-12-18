import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startDb } from './helpers/db.js';
import { fact, rng } from './helpers/facts.js';
import { normalizeQuantity } from '../src/knowledge/normalize.js';
import { verifyObservations } from '../src/knowledge/verify.js';
import { connectors } from '../src/knowledge/connectors/index.js';
const { wikidata } = connectors;
import { buildQuestion } from '../src/questions/build.js';
import { planQuestions } from '../src/questions/plan.js';
import { buildPuzzle, PUZZLE_CATEGORIES } from '../src/questions/puzzles.js';
import { checkQuestion } from '../src/questions/validate.js';
import { GeneratedQuestion, QUESTION_TYPES } from '../src/models/GeneratedQuestion.js';
import { SystemSetting } from '../src/models/SystemSetting.js';
import { useInlineQueue } from '../src/jobs/inline.js';
import { generateQuestions } from '../src/jobs/question-generation.js';
import { createApp } from '../src/app.js';

describe('new fact sources', () => {
  it('normalizes orbital periods to days and river lengths to km', () => {
    expect(normalizeQuantity('84.0205', 'Q577')).toEqual({ value: 30688.487625, unit: 'd' });
    expect(normalizeQuantity('19414148', 'Q11574').value).toBeCloseTo(224.7, 1);
    const river = wikidata.extract({ item: 'Q3392', label: 'Nile', predicate: 'length', value: '6650', unit: 'Q828224' }, { subjectType: 'river', params: {} });
    expect(river).toMatchObject({ value: 6650, unit: 'km' });
  });

  it('treats one value given in two units as one value, not an ambiguity', () => {
    const wd = (value) => ({ sourceId: 'wikidata', reliability: 'high', value, unit: 'd' });
    expect(verifyObservations('orbitalPeriod', 'solar-body', [wd(224.7), wd(224.700787)]).status).toBe('VERIFIED');
    expect(verifyObservations('orbitalPeriod', 'solar-body', [wd(224.7), wd(300)]).status).toBe('AMBIGUOUS');
  });

  it('asks entity questions in each topic\'s own words and handles shared answers', () => {
    const euro = { id: 'Q4916', label: 'euro' };
    const facts = [
      fact('country:FRA', 'France', 'country', 'currency', euro),
      fact('country:DEU', 'Germany', 'country', 'currency', euro),
      fact('country:JPN', 'Japan', 'country', 'currency', { id: 'Q8146', label: 'Japanese yen' }),
      fact('country:NPL', 'Nepal', 'country', 'currency', { id: 'Q202895', label: 'Nepalese rupee' }),
      fact('country:IND', 'India', 'country', 'currency', { id: 'Q80524', label: 'Indian rupee' }),
    ];
    const byId = new Map(facts.map((f) => [f.factId, f]));
    // France with Germany's (identical) currency is a true statement.
    const tf = buildQuestion({ type: 'TRUE_FALSE', mode: 'entity-claim', predicate: 'currency', factIds: ['country:FRA|currency', 'country:DEU|currency'] }, byId);
    expect(tf).toMatchObject({ prompt: 'The euro is the official currency of France.', answer: true });
    // Multiple choice never offers two countries that share the answer.
    const mc = planQuestions({ type: 'MULTIPLE_CHOICE', predicate: 'currency', facts, count: 6, taken: new Set(), rng: rng(2) });
    expect(mc.length).toBeGreaterThan(0);
    for (const { built } of mc) expect(new Set(built.options.map((o) => o.label)).size).toBe(4);
  });

  it('accepts a false claim whose explanation names the other event (years in names)', () => {
    const won = (key, cup, team) => fact(key, cup, 'world-cup', 'winner', team, { category: 'sports', lastVerifiedAt: new Date() });
    const facts = [won('wd:Q1', '2018 FIFA World Cup', { id: 'Q47774', label: 'France' }), won('wd:Q2', '1962 FIFA World Cup', { id: 'Q83459', label: 'Brazil' })];
    const byId = new Map(facts.map((f) => [f.factId, f]));
    const spec = { type: 'TRUE_FALSE', mode: 'entity-claim', predicate: 'winner', factIds: ['wd:Q1|winner', 'wd:Q2|winner'] };
    const b = buildQuestion(spec, byId);
    expect(b).toMatchObject({ prompt: 'Brazil won the 2018 FIFA World Cup.', answer: false });
    const { ok, checks } = checkQuestion({ type: 'TRUE_FALSE', category: 'sports', spec, ...b, factIds: spec.factIds }, byId);
    expect(checks.filter((c) => !c.ok)).toEqual([]);
    expect(ok).toBe(true);
  });

  it('labels atomic-number estimates as plain numbers', () => {
    const iron = fact('wd:Q677', 'iron', 'element', 'atomicNumber', 26, { unit: 'count' });
    const b = buildQuestion({ type: 'ESTIMATION', mode: 'value', predicate: 'atomicNumber', factIds: [iron.factId] }, new Map([[iron.factId, iron]]));
    expect(b).toMatchObject({ prompt: 'What is the atomic number of iron?', answer: 26, unit: 'number' });
  });
});

describe('computed puzzles', () => {
  it('rebuilds the same puzzle from its seed and passes every check in every category and type', () => {
    for (const category of PUZZLE_CATEGORIES) {
      for (const type of QUESTION_TYPES) {
        for (let seed = 1; seed <= 40; seed++) {
          const spec = { mode: 'puzzle', type, category, seed };
          const b = buildPuzzle(spec);
          expect(buildPuzzle(spec)).toEqual(b);
          const { ok, checks } = checkQuestion({ type, category, spec, ...b, factIds: [] }, new Map());
          expect(ok, `${category}/${type}/${seed}: ${JSON.stringify(checks.filter((c) => !c.ok))}`).toBe(true);
        }
      }
    }
  });

  it('computes the right answers', () => {
    const find = (category, type, pred) => {
      for (let seed = 1; seed < 500; seed++) { const b = buildPuzzle({ mode: 'puzzle', type, category, seed }); if (pred(b)) return b; }
    };
    const handshakes = find('mathematics', 'ESTIMATION', (p) => p.kind === 'handshakes');
    const [n] = handshakes.prompt.match(/\d+/g).map(Number);
    expect(handshakes.answer).toBe((n * (n - 1)) / 2);
    const dice = find('mathematics', 'MULTIPLE_CHOICE', (p) => p.kind === 'dice' && /add up to 4\?/.test(p.prompt));
    expect(dice.options.find((o) => o.id === dice.answer).label).toBe('3'); // 1+3, 2+2, 3+1
    const drills = /^(arithmetic|mental-math|product|closest|order-of-operations|compare)$/;
    for (let seed = 1; seed < 200; seed++) {
      for (const type of QUESTION_TYPES) for (const category of ['mathematics', 'estimation']) expect(buildPuzzle({ mode: 'puzzle', type, category, seed }).kind).not.toMatch(drills);
    }
    const seq = find('logical-iq', 'ESTIMATION', (p) => p.kind === 'sequence' && /Each number is \d+ more/.test(p.explanation));
    const terms = seq.prompt.match(/\d+/g).map(Number);
    expect(seq.answer).toBe(2 * terms.at(-1) - terms.at(-2));
    const count = find('visual', 'ESTIMATION', () => true);
    const [row, symbol] = [count.prompt.split(' — ')[0], count.prompt.match(/how many (\S+)/)[1]];
    expect(row.split(' ').filter((s) => s === symbol).length).toBe(count.answer);
  });
});

describe('puzzle pipeline', () => {
  let stopDb;
  beforeAll(async () => {
    stopDb = await startDb();
    useInlineQueue();
    await SystemSetting.create({ key: 'questionGeneration', value: { targetPerBucket: 3, maxPerRun: 40 } });
    await generateQuestions({ id: 'puzzles', data: {} }, { rng: rng(7) });
  });
  afterAll(() => stopDb?.());

  it('publishes puzzles for every puzzle category and type, and they are playable', async () => {
    for (const category of PUZZLE_CATEGORIES) {
      for (const type of QUESTION_TYPES) {
        // Visual's other formats were all emoji counting, which is too basic to publish.
        const want = category === 'visual' && type !== 'MULTIPLE_CHOICE' ? 0 : 3;
        expect(await GeneratedQuestion.countDocuments({ category, type, status: 'APPROVED' }), `${category}/${type}`).toBe(want);
      }
    }
    const agent = request.agent(createApp());
    const res = await agent.post('/api/games').send({ mode: 'MULTIPLE_CHOICE' }); // 3 per puzzle category: 12, enough for a game
    expect(res.status).toBe(201);
    const small = await agent.post('/api/games').send({ mode: 'MULTIPLE_CHOICE', category: 'logical-iq' }); // only 3
    expect(small.status).toBe(409);
  });

  it('publishes no too-basic puzzles and never serves old ones', async () => {
    expect(await GeneratedQuestion.countDocuments({ status: 'APPROVED', subjectType: 'puzzle', $or: [{ difficulty: 'easy' }, { predicate: { $in: ['count', 'frequency'] } }] })).toBe(0);
    // Easy puzzles left over from before the filter stay in the database but are never picked:
    // marking logical-iq's 3 as easy leaves 9 multiple-choice questions, one short of a game.
    const bucket = { category: 'logical-iq', type: 'MULTIPLE_CHOICE', status: 'APPROVED' };
    const before = await GeneratedQuestion.find(bucket, { difficulty: 1 }).lean();
    expect(before).toHaveLength(3);
    await GeneratedQuestion.updateMany(bucket, { $set: { difficulty: 'easy' } });
    const res = await request.agent(createApp()).post('/api/games').send({ mode: 'MULTIPLE_CHOICE' });
    expect(res.status).toBe(409);
    for (const q of before) await GeneratedQuestion.updateOne({ _id: q._id }, { $set: { difficulty: q.difficulty } });
  });

  it('does not make more once each bucket is full', async () => {
    const r = await generateQuestions({ id: 'puzzles-2', data: {} }, { rng: rng(8) });
    expect(r.inserted).toBe(0);
  });
});
