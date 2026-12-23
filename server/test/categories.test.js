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
import { buildPuzzle, isTooBasic, PUZZLE_CATEGORIES, puzzleKinds } from '../src/questions/puzzles.js';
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
      fact('country:THA', 'Thailand', 'country', 'currency', { id: 'Q177882', label: 'baht' }),
      fact('country:IND', 'India', 'country', 'currency', { id: 'Q80524', label: 'Indian rupee' }),
    ];
    const byId = new Map(facts.map((f) => [f.factId, f]));
    // France with Germany's (identical) currency is a true statement.
    const tf = buildQuestion({ type: 'TRUE_FALSE', mode: 'entity-claim', predicate: 'currency', factIds: ['country:FRA|currency', 'country:DEU|currency'] }, byId);
    expect(tf).toMatchObject({ prompt: 'The official currency of France is the euro.', answer: true });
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

describe('fact question patterns', () => {
  const NAMES = ['Aland', 'Borduria', 'Corvia', 'Drachen', 'Estova', 'Fenwick', 'Gondal', 'Hyrkan', 'Ixania', 'Jorvik', 'Kravia', 'Lutha'];
  const world = (predicate, value) => NAMES.map((n, i) => fact(`country:${n}`, n, 'country', predicate, value(n, i)));
  const extraFor = (continent) => new Map(NAMES.map((n, i) => [`country:${n}`, [fact(`country:${n}`, n, 'country', 'continent', { id: continent(i), label: continent(i) })]]));

  it('takes wrong answers from the same continent', () => {
    const facts = world('capital', (n, i) => ({ id: `Q${i}`, label: `Port ${'ABCDEFGHIJKL'[i]}` }));
    const continent = (i) => (i % 2 ? 'Odd' : 'Even');
    const planned = planQuestions({ type: 'MULTIPLE_CHOICE', predicate: 'capital', facts, extraFacts: extraFor(continent), count: 10, taken: new Set(), rng: rng(3) });
    expect(planned.length).toBeGreaterThan(5);
    for (const { spec } of planned) expect(new Set(spec.factIds.map((id) => NAMES.indexOf(id.match(/:(\w+)/)[1]) % 2)).size).toBe(1);
  });

  it('uses every wording, and every wording passes the checks', () => {
    const facts = world('capital', (n, i) => ({ id: `Q${i}`, label: `Port ${'ABCDEFGHIJKL'[i]}` }));
    const byId = new Map(facts.map((f) => [f.factId, f]));
    const planned = planQuestions({ type: 'MULTIPLE_CHOICE', predicate: 'capital', facts, count: 12, taken: new Set(), rng: rng(4) });
    expect(new Set(planned.map(({ spec }) => spec.variant)).size).toBe(3);
    for (const { spec, built } of planned) {
      const { checks } = checkQuestion({ type: spec.type, category: 'world-geography', spec, ...built, factIds: spec.factIds }, byId);
      expect(checks.filter((c) => !c.ok)).toEqual([]);
    }
  });

  it('mostly compares values worth thinking about', () => {
    const facts = world('area', (n, i) => 1000 * 2 ** i);
    const planned = planQuestions({ type: 'HIGHER_LOWER', predicate: 'area', facts, count: 11, taken: new Set(), rng: rng(5) });
    const byId = new Map(facts.map((f) => [f.factId, f.numericalValue]));
    const close = planned.filter(({ spec }) => { const [a, b] = spec.factIds.map((id) => byId.get(id)); return Math.max(a, b) / Math.min(a, b) <= 3; });
    expect(close.length).toBeGreaterThan(planned.length / 2);
  });

  it('never asks a question that names its own answer', () => {
    const facts = [['Tunisia', 'Tunis'], ['Kenya', 'Nairobi'], ['Mali', 'Bamako'], ['Ghana', 'Accra']].map(([n, c]) => fact(`country:${n}`, n, 'country', 'capital', { id: c, label: c }));
    const planned = planQuestions({ type: 'MULTIPLE_CHOICE', predicate: 'capital', facts, count: 4, taken: new Set(), rng: rng(6) });
    expect(planned.map(({ spec }) => spec.factIds[0]).sort()).toEqual(['country:Ghana|capital', 'country:Kenya|capital', 'country:Mali|capital']);
  });

  it('never offers a war and one of its campaigns as different answers', () => {
    const battle = (id, name, warId, label) => fact(id, name, 'battle', 'partOfConflict', { id: warId, label }, { category: 'history' });
    const facts = [battle('wd:Q1', 'Battle of Moscow', 'Q189266', 'Eastern Front'), battle('wd:Q2', 'Battle of Dunkirk', 'Q362', 'World War II')];
    const spec = { type: 'TRUE_FALSE', mode: 'entity-claim', predicate: 'partOfConflict', factIds: facts.map((f) => f.factId) };
    expect(buildQuestion(spec, new Map(facts.map((f) => [f.factId, f])))).toMatchObject({ prompt: 'The Battle of Moscow was part of World War II.', answer: true });
  });
});

describe('computed puzzles', () => {
  it('rebuilds the same puzzle from its seed and passes every check in every category and type', () => {
    for (const category of PUZZLE_CATEGORIES) {
      for (const type of QUESTION_TYPES) {
        for (const kind of puzzleKinds(category, type)) {
          for (let seed = 1; seed <= 25; seed++) {
            const spec = { mode: 'puzzle', type, category, kind, seed };
            const b = buildPuzzle(spec);
            expect(buildPuzzle(spec)).toEqual(b);
            expect(isTooBasic(b)).toBe(false);
            const { ok, checks } = checkQuestion({ type, category, spec, ...b, factIds: [] }, new Map());
            expect(ok, `${category}/${type}/${kind}/${seed}: ${JSON.stringify(checks.filter((c) => !c.ok))}`).toBe(true);
          }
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
    // The rest are worked out a second way: real dates, brute force, stepping through the pattern.
    const each = (category, type, kind, check) => {
      for (let seed = 1; seed <= 60; seed++) { const b = buildPuzzle({ mode: 'puzzle', category, type, kind, seed }); check(b, b.options.find((o) => o.id === b.answer)?.label); }
    };
    const monday = Date.UTC(2024, 0, 1), days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    each('logical-iq', 'MULTIPLE_CHOICE', 'day-of-week', ({ prompt }, label) => {
      const offset = days.indexOf(prompt.match(/Today is (\w+)/)[1]) + (/ago/.test(prompt) ? -1 : 1) * Number(prompt.match(/\d+/)[0]);
      expect(new Date(monday + offset * 864e5).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })).toBe(label);
    });
    each('visual', 'MULTIPLE_CHOICE', 'symbol-position', ({ prompt }, label) => {
      const unit = prompt.split(' repeats')[0].split(' ');
      expect(Array(100).fill(unit).flat()[prompt.match(/number (\d+)/)[1] - 1]).toBe(label);
    });
    each('logical-iq', 'ESTIMATION', 'painted-cube', ({ prompt, answer }) => {
      const size = Number(prompt.match(/into (\d+)/)[1]), paint = [0, 0, 0, 0], sides = (x) => (x === 0) + (x === size - 1);
      for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) for (let z = 0; z < size; z++) paint[sides(x) + sides(y) + sides(z)]++;
      expect(answer).toBe(paint[/no paint/.test(prompt) ? 0 : 1]);
    });
    each('visual', 'ESTIMATION', 'clock-angle', ({ prompt, answer }) => {
      const [h, m] = prompt.match(/(\d+):(\d+)/).slice(1).map(Number), a = (((h * 60 + m) * 5.5) % 360);
      expect(answer).toBe(Math.min(a, 360 - a));
    });
  });

  it('never claims a true coin chance is false', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { prompt, answer } = buildPuzzle({ mode: 'puzzle', category: 'mathematics', type: 'TRUE_FALSE', kind: 'coins', seed });
      const [n, chance] = [prompt.match(/Flip (\d+)/)[1], prompt.match(/1 in ([\d,]+)/)[1].replace(/,/g, '')].map(Number);
      expect(answer).toBe(chance === 2 ** n);
    }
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
        expect(await GeneratedQuestion.countDocuments({ category, type, status: 'APPROVED' }), `${category}/${type}`).toBe(3);
        const kinds = await GeneratedQuestion.distinct('predicate', { category, type, status: 'APPROVED' });
        expect(kinds.length, `${category}/${type} patterns`).toBe(Math.min(3, puzzleKinds(category, type).length));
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

  it('gives extra room to the patterns the pool has least of', async () => {
    const bucket = { category: 'mathematics', type: 'MULTIPLE_CHOICE', status: 'APPROVED' };
    await GeneratedQuestion.updateMany(bucket, { $set: { predicate: 'dice' } }); // a pool that knew only one pattern
    await SystemSetting.updateOne({ key: 'questionGeneration' }, { $set: { 'value.targetPerBucket': 8 } });
    await generateQuestions({ id: 'puzzles-3', data: {} }, { rng: rng(9) });
    expect((await GeneratedQuestion.distinct('predicate', bucket)).sort()).toEqual(puzzleKinds('mathematics', 'MULTIPLE_CHOICE').sort());
    expect(await GeneratedQuestion.countDocuments({ ...bucket, predicate: 'dice' })).toBe(3);
  });
});
