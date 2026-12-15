import { describe, expect, it } from 'vitest';
import { buildQuestion, fingerprint, QuestionError } from '../src/questions/build.js';
import { planQuestions } from '../src/questions/plan.js';
import { checkQuestion, numbersIn } from '../src/questions/validate.js';
import { capitals, districts, fact, rng } from './helpers/facts.js';

const byId = (list) => new Map(list.map((f) => [f.factId, f]));
const ALL = byId([...capitals, ...districts]);
const id = (name) => [...ALL.values()].find((f) => f.subject === name).factId;

// A stored question as the generator would write it, with template wording.
function stored(spec, facts = ALL, category = 'nepal') {
  const b = buildQuestion(spec, facts);
  return {
    _id: 'q1', type: spec.type, category, spec, options: b.options, answer: b.answer, unit: b.unit, difficulty: b.difficulty,
    prompt: b.prompt, explanation: b.explanation, funFact: b.funFact, factSnapshot: b.factSnapshot,
    factIds: [...new Set([...spec.factIds, ...(spec.optionOrder ?? []), ...(spec.funFactId ? [spec.funFactId] : [])])],
  };
}
const hl = { type: 'HIGHER_LOWER', mode: 'compare', predicate: 'area', direction: 'max', factIds: [id('Humla District'), id('Dolpa District')] };

describe('buildQuestion', () => {
  it('derives a higher/lower answer from the facts', () => {
    const b = buildQuestion(hl, ALL);
    expect(b.options.map((o) => o.label)).toEqual(['Humla District', 'Dolpa District']);
    expect(b.answer).toBe('b');
    expect(b.prompt).toBe('Which has the larger area?');
    expect(b.difficulty).toBe('medium'); // 7889 / 5655 = 1.39
    expect(b.explanation).toBe('Dolpa District covers 7,889 km². Humla District covers 5,655 km².');
  });

  it('refuses comparisons that are too close to call', () => {
    const spec = { ...hl, factIds: [id('Kathmandu District'), id('Lalitpur District')] }; // 395 vs 385
    expect(() => buildQuestion(spec, ALL)).toThrow(QuestionError);
  });

  it('ranks in the requested direction', () => {
    const spec = { type: 'RANKING', mode: 'compare', predicate: 'area', direction: 'min', factIds: ['Dolpa District', 'Bhaktapur District', 'Humla District', 'Mugu District'].map(id) };
    const b = buildQuestion(spec, ALL);
    expect(b.answer.map((x) => b.options.find((o) => o.id === x).label)).toEqual(['Bhaktapur District', 'Mugu District', 'Humla District', 'Dolpa District']);
    expect(b.prompt).toBe('Rank these from smallest to largest area.');
  });

  it('builds capital questions and rejects options sharing an answer', () => {
    const order = ['Japan', 'Nepal', 'France', 'Kenya'].map(id);
    const spec = { type: 'MULTIPLE_CHOICE', mode: 'entity-mc', predicate: 'capital', factIds: [id('Nepal')], optionOrder: order };
    const b = buildQuestion(spec, ALL);
    expect(b.options.find((o) => o.id === b.answer).label).toBe('Kathmandu');
    expect(b.prompt).not.toContain('Kathmandu');
    const twin = fact('country:XXX', 'Twinland', 'country', 'capital', { id: 'Q3037', label: 'Kathmandu' });
    const facts = byId([...ALL.values(), twin]);
    expect(() => buildQuestion({ ...spec, optionOrder: [id('Nepal'), twin.factId, id('France'), id('Kenya')] }, facts)).toThrow(/same answer/);
  });

  it('only compares population within one year', () => {
    const a = fact('wd:Q1', 'A', 'nepal-district', 'population', 100000, { validFrom: new Date('2021-01-01') });
    const b = fact('wd:Q2', 'B', 'nepal-district', 'population', 50000, { validFrom: new Date('2011-01-01') });
    expect(() => buildQuestion({ type: 'HIGHER_LOWER', mode: 'compare', predicate: 'population', direction: 'max', factIds: [a.factId, b.factId] }, byId([a, b]))).toThrow(/different years/);
  });

  it('refuses facts that are not VERIFIED', () => {
    const facts = byId([...ALL.values()].map((f) => (f.subject === 'Dolpa District' ? { ...f, verificationStatus: 'CONFLICTING' } : f)));
    expect(() => buildQuestion(hl, facts)).toThrow(/CONFLICTING/);
  });

  it('fingerprints ignore option order and direction', () => {
    expect(fingerprint(hl)).toBe(fingerprint({ ...hl, direction: 'min', factIds: [...hl.factIds].reverse() }));
    expect(fingerprint(hl)).not.toBe(fingerprint({ ...hl, type: 'TRUE_FALSE', mode: 'compare-claim' }));
  });
});

describe('planQuestions', () => {
  it('plans unique, answerable questions and skips taken fingerprints', () => {
    const taken = new Set();
    const planned = planQuestions({ type: 'HIGHER_LOWER', predicate: 'area', facts: districts, count: 10, taken, rng: rng() });
    expect(planned.length).toBe(10);
    expect(new Set(planned.map((p) => p.fingerprint)).size).toBe(10);
    const again = planQuestions({ type: 'HIGHER_LOWER', predicate: 'area', facts: districts, count: 50, taken, rng: rng(7) });
    expect(again.every((p) => !planned.some((x) => x.fingerprint === p.fingerprint))).toBe(true);
  });

  it('never plans a question with fewer options than its type needs', () => {
    const pop = (k, n, v, y) => fact(k, n, 'country', 'population', v, { validFrom: new Date(`${y}-01-01`) });
    const facts = [pop('a', 'A', 1e6, 2024), pop('b', 'B', 5e6, 2024), pop('c', 'C', 1e7, 2023), pop('d', 'D', 3e7, 2023), pop('e', 'E', 9e7, 2023), pop('f', 'F', 2e8, 2023)];
    const planned = planQuestions({ type: 'MULTIPLE_CHOICE', predicate: 'population', facts, count: 20, taken: new Set(), rng: rng(5) });
    expect(planned.length).toBeGreaterThan(0);
    for (const p of planned) expect(p.built.options).toHaveLength(4);
    expect(planQuestions({ type: 'MULTIPLE_CHOICE', predicate: 'capital', facts: capitals.slice(0, 3), count: 5, taken: new Set(), rng: rng() })).toEqual([]);
  });

  it('adds a fun fact from another verified fact about the subject', () => {
    const area = fact('country:NPL', 'Nepal', 'country', 'area', 147181);
    const planned = planQuestions({ type: 'TRUE_FALSE', predicate: 'capital', facts: capitals, extraFacts: new Map([['country:NPL', [area]]]), count: 10, taken: new Set(), rng: rng(3) });
    const nepal = planned.filter((x) => x.spec.factIds[0] === id('Nepal'));
    expect(nepal.length).toBeGreaterThan(0);
    for (const p of nepal) expect(p.built.funFact).toBe('Nepal covers 147,181 km².');
    for (const p of planned.filter((x) => x.spec.factIds[0] !== id('Nepal'))) expect(p.built.funFact).toBeNull();
  });
});

describe('checkQuestion', () => {
  it('passes a correct template question', () => {
    const r = checkQuestion(stored(hl), ALL);
    expect(r.checks.filter((c) => !c.ok)).toEqual([]);
  });

  it('catches a tampered answer', () => {
    expect(checkQuestion({ ...stored(hl), answer: 'a' }, ALL).checks.find((c) => c.name === 'answer').ok).toBe(false);
  });

  it('catches invented numbers in AI explanations', () => {
    const q = { ...stored(hl), explanation: 'Dolpa District is larger at 9,100 km² compared to Humla District.' };
    expect(checkQuestion(q, ALL).checks.find((c) => c.name === 'explanation').detail).toMatch(/9100/);
  });

  it('accepts rounded numbers that match the facts', () => {
    const q = { ...stored(hl), explanation: 'Dolpa District wins with about 7,900 km², roughly 1.4 times Humla.' };
    expect(checkQuestion(q, ALL).ok).toBe(true);
  });

  it('catches a question that leaks the answer', () => {
    const spec = { type: 'MULTIPLE_CHOICE', mode: 'entity-mc', predicate: 'capital', factIds: [id('Nepal')], optionOrder: ['Japan', 'Nepal', 'France', 'Kenya'].map(id) };
    const q = { ...stored(spec, ALL, 'world-geography'), prompt: 'Is Kathmandu the capital of Nepal?' };
    expect(checkQuestion(q, ALL).checks.find((c) => c.name === 'ambiguity').ok).toBe(false);
  });

  it('catches a true/false claim whose subjects were swapped', () => {
    const spec = { type: 'TRUE_FALSE', mode: 'compare-claim', predicate: 'area', direction: 'max', factIds: [id('Dolpa District'), id('Humla District')] };
    const q = { ...stored(spec), prompt: 'Humla District has a larger area than Dolpa District.' };
    expect(checkQuestion(q, ALL).checks.find((c) => c.name === 'wording').detail).toMatch(/order/);
  });

  it('fails source checks when a fact changes or goes stale', () => {
    const q = stored(hl);
    const changed = byId([...ALL.values()].map((f) => (f.subject === 'Dolpa District' ? { ...f, verificationStatus: 'OUTDATED' } : f)));
    expect(checkQuestion(q, changed).checks.find((c) => c.name === 'source').ok).toBe(false);
    const stale = byId([...ALL.values()].map((f) => ({ ...f, lastVerifiedAt: new Date('2020-01-01') })));
    expect(checkQuestion(q, stale).checks.find((c) => c.name === 'source').detail).toMatch(/not re-verified/);
  });

  it('flags near-duplicates of live questions', () => {
    const q = stored(hl);
    expect(checkQuestion(q, ALL, { similar: [{ _id: 'other', prompt: 'Which has the larger area?', options: q.options }] }).checks.find((c) => c.name === 'duplicate').ok).toBe(false);
  });

  it('rejects an unknown category', () => {
    expect(checkQuestion(stored(hl, ALL, 'astrology'), ALL).checks.find((c) => c.name === 'category').ok).toBe(false);
  });
});

describe('numbersIn', () => {
  it('reads grouped, decimal and scaled numbers', () => {
    expect(numbersIn('8,848.86 m, 29.2 million people in 2021, K2')).toEqual([8848.86, 29200000, 2021, 2]);
  });
});
