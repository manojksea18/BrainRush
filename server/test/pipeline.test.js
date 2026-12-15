import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startDb } from './helpers/db.js';
import { Source } from '../src/models/Source.js';
import { RawFact } from '../src/models/RawFact.js';
import { VerifiedFact } from '../src/models/VerifiedFact.js';
import { syncSources, SOURCE_DEFINITIONS } from '../src/knowledge/sources.js';
import { useInlineQueue } from '../src/jobs/inline.js';
import { collect } from '../src/jobs/collection.js';
import { discover } from '../src/jobs/discovery.js';
import { refresh } from '../src/jobs/refresh.js';
import { setEnqueue } from '../src/jobs/runner.js';

const defs = SOURCE_DEFINITIONS.filter((d) => ['wikidata-countries', 'worldbank-area'].includes(d.sourceId));
const Q = (id) => ({ type: 'uri', value: `http://www.wikidata.org/entity/${id}` });
const lit = (value) => ({ type: 'literal', value: String(value) });

// Fake upstream data, mutable per test.
let upstream;
const resetUpstream = () => {
  upstream = {
    wdArea: { NPL: 147181, BOL: 1098581 },
    wbArea: { NPL: 147180, BOL: 1098580 },
    capitals: [['NPL', 'Q837', 'Nepal', 'Q3037', 'Kathmandu'], ['BOL', 'Q750', 'Bolivia', 'Q2919', 'Sucre'], ['BOL', 'Q750', 'Bolivia', 'Q1491', 'La Paz']],
  };
};

function fakeFetch(url, init) {
  if (String(url).includes('wikidata')) {
    const query = new URLSearchParams(init.body).get('query');
    const names = { NPL: ['Q837', 'Nepal'], BOL: ['Q750', 'Bolivia'] };
    let bindings = [];
    if (query.includes('p:P2046')) {
      bindings = Object.entries(upstream.wdArea).map(([iso, v]) => ({
        item: Q(names[iso][0]), itemLabel: lit(names[iso][1]), key: lit(iso), value: lit(v), unit: Q('Q712226'),
      }));
    } else if (query.includes('p:P36')) {
      bindings = upstream.capitals.map(([iso, item, label, cap, capLabel]) => ({
        item: Q(item), itemLabel: lit(label), key: lit(iso), value: Q(cap), valueLabel: lit(capLabel),
      }));
    }
    return Promise.resolve(new Response(JSON.stringify({ results: { bindings } })));
  }
  const rows = Object.entries(upstream.wbArea).map(([iso, v]) => ({
    countryiso3code: iso, country: { value: iso === 'NPL' ? 'Nepal' : 'Bolivia' }, value: v, date: '2024',
  }));
  rows.push({ countryiso3code: 'ARB', country: { value: 'Arab World' }, value: 13_000_000, date: '2024' });
  return Promise.resolve(new Response(JSON.stringify([{ page: 1, pages: 1 }, rows])));
}

let stopDb;
beforeAll(async () => {
  stopDb = await startDb();
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await stopDb?.();
});
beforeEach(async () => {
  await Promise.all([Source.deleteMany({}), RawFact.deleteMany({}), VerifiedFact.deleteMany({})]);
  resetUpstream();
  await syncSources(defs.map((d) => ({ ...d, params: { ...d.params, predicates: d.params.predicates?.filter((p) => p !== 'population') } })));
  useInlineQueue();
});

let run = 0;
const collectAll = async () => {
  run++;
  for (const d of defs) await collect({ id: `t${run}`, data: { sourceId: d.sourceId } });
};
const fact = (id) => VerifiedFact.findOne({ factId: id }).lean();

describe('knowledge pipeline', () => {
  it('collects, extracts and verifies cross-checked facts with provenance', async () => {
    await collectAll();
    const area = await fact('country:NPL|area');
    expect(area).toMatchObject({ verificationStatus: 'VERIFIED', numericalValue: 147180, unit: 'km2', subject: 'Nepal', country: 'NPL', category: 'world-geography' });
    expect(area.sourceReferences.map((r) => r.sourceId).sort()).toEqual(['wikidata-countries', 'worldbank-area']);
    expect(area.sourceLicense.sort()).toEqual(['CC BY 4.0', 'CC0 1.0']);

    // Capitals: single trusted source suffices; two capitals is ambiguous.
    expect(await fact('country:NPL|capital')).toMatchObject({ verificationStatus: 'VERIFIED', object: 'Kathmandu', objectId: 'Q3037' });
    expect((await fact('country:BOL|capital')).verificationStatus).toBe('AMBIGUOUS');
    // Aggregates with only one source are never verified.
    expect((await fact('country:ARB|area')).verificationStatus).toBe('UNVERIFIED');
  });

  it('is idempotent: re-collecting identical data adds no raw or verified facts', async () => {
    await collectAll();
    const [raw, facts] = [await RawFact.countDocuments(), await VerifiedFact.countDocuments()];
    await collectAll();
    expect(await RawFact.countDocuments()).toBe(raw);
    expect(await VerifiedFact.countDocuments()).toBe(facts);
    expect((await fact('country:NPL|area')).history ?? []).toHaveLength(0);
  });

  it('keeps history and flags conflicts when a source changes', async () => {
    await collectAll();
    upstream.wdArea.NPL = 200000; // upstream edit now disagrees with the World Bank
    await collectAll();
    const area = await fact('country:NPL|area');
    expect(area.verificationStatus).toBe('CONFLICTING');
    expect(area.numericalValue).toBeNull();
    expect(area.history).toEqual([expect.objectContaining({ value: '147180', status: 'VERIFIED' })]);
    expect(await RawFact.countDocuments({ subjectKey: 'country:NPL', predicate: 'area', sourceId: 'wikidata-countries' })).toBe(2);
  });

  it('excludes a disabled source from verification', async () => {
    await collectAll();
    await Source.updateOne({ sourceId: 'worldbank-area' }, { active: false });
    upstream.wdArea.NPL = 147182;
    await collectAll();
    expect((await fact('country:NPL|area')).verificationStatus).toBe('UNVERIFIED');
  });

  it('records failures on the source and rejects suspiciously small responses', async () => {
    await collectAll();
    const before = (await Source.findOne({ sourceId: 'wikidata-countries' })).currentBatchId;
    upstream.capitals = [];
    upstream.wdArea = { NPL: 147181 };
    await expect(collect({ id: 'shrink', data: { sourceId: 'wikidata-countries' } })).rejects.toThrow(/Suspicious/);
    const s = await Source.findOne({ sourceId: 'wikidata-countries' });
    expect(s.lastError).toMatch(/Suspicious/);
    expect(s.currentBatchId).toBe(before); // previous good batch stays current
  });

  it('discovery enqueues due sources once per slot', async () => {
    const calls = [];
    setEnqueue(async (queue, data, opts) => calls.push(opts.jobId));
    const now = new Date('2026-12-14T00:00:00Z');
    await discover({}, now);
    await discover({}, now);
    expect(calls).toHaveLength(4);
    expect(new Set(calls).size).toBe(2);
  });

  it('refresh expires facts past validUntil and reschedules their sources', async () => {
    await collectAll();
    await VerifiedFact.updateOne({ factId: 'country:NPL|area' }, { validUntil: new Date('2020-01-01') });
    await Source.updateMany({}, { lastSuccessAt: new Date('2020-01-01') });
    setEnqueue(async () => {});
    const r = await refresh({}, new Date());
    expect(r.expired).toBe(1);
    expect((await fact('country:NPL|area')).verificationStatus).toBe('OUTDATED');
    expect(r.rescheduled).toBe(2);
  });
});
