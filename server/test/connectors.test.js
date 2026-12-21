import { describe, expect, it } from 'vitest';
import * as wikidata from '../src/knowledge/connectors/wikidata.js';
import * as worldbank from '../src/knowledge/connectors/worldbank.js';
import * as nasa from '../src/knowledge/connectors/nasa.js';
import { verifyObservations } from '../src/knowledge/verify.js';
import { buildQuestion } from '../src/questions/build.js';

const countrySource = { subjectType: 'country', params: { keyPrefix: 'country', keyProperty: 'P298' } };

describe('wikidata connector', () => {
  it('builds a best-rank query for the requested property', () => {
    const q = wikidata.buildQuery({ selector: '?item wdt:P31 wd:Q5.', keyProperty: 'P298' }, 'area');
    expect(q).toContain('p:P2046');
    expect(q).toContain('wikibase:BestRank');
    expect(q).toContain('wdt:P298 ?key');
  });

  it('extracts quantities with unit conversion and entity values by id', () => {
    const area = wikidata.extract(
      { item: 'Q837', label: 'Nepal', key: 'NPL', predicate: 'area', value: '147181', unit: 'Q712226', time: null },
      countrySource
    );
    expect(area).toMatchObject({ subjectKey: 'country:NPL', subject: 'Nepal', value: 147181, unit: 'km2', observedAt: null });
    const capital = wikidata.extract(
      { item: 'Q837', label: 'Nepal', key: 'NPL', predicate: 'capital', value: 'http://www.wikidata.org/entity/Q3037', valueLabel: 'Kathmandu' },
      countrySource
    );
    expect(capital).toMatchObject({ value: 'Q3037', valueLabel: 'Kathmandu', unit: null });
  });

  it('rejects rows without labels, keys or known units', () => {
    const row = { item: 'Q1', label: 'X', key: 'XXX', predicate: 'area', value: '1', unit: 'Q712226' };
    expect(() => wikidata.extract({ ...row, label: 'Q1' }, countrySource)).toThrow(/label/);
    expect(() => wikidata.extract({ ...row, key: null }, countrySource)).toThrow(/P298/);
    expect(() => wikidata.extract({ ...row, unit: 'Q42' }, countrySource)).toThrow(/Unknown unit/);
  });

  it('reads text values and English descriptions, and tidies answer labels', () => {
    const src = (params = {}) => ({ subjectType: 'x', params });
    expect(wikidata.buildQuery({ selector: '?item wdt:P31 wd:Q1127759.' }, 'meaning')).toContain('schema:description ?value');
    expect(wikidata.buildQuery({ selector: '?item wdt:P31 wd:Q1127759.' }, 'meaning')).not.toContain('?st');
    const fe = wikidata.extract({ item: 'Q677', label: 'iron', predicate: 'symbol', value: 'Fe' }, src());
    expect(fe).toMatchObject({ subjectKey: 'wd:Q677', value: 'text:Fe', valueLabel: 'Fe', unit: null });
    expect(() => wikidata.extract({ item: 'Q677', label: 'iron', predicate: 'symbol', value: 'http://www.wikidata.org/entity/Q5' }, src())).toThrow(/not text/);
    const cup = wikidata.extract(
      { item: 'Q37285', label: '1998 FIFA World Cup', predicate: 'winner', value: 'http://www.wikidata.org/entity/Q47774', valueLabel: "France men's national association football team" },
      src({ valueLabelStrip: " men's national (association )?football team$" })
    );
    expect(cup.valueLabel).toBe('France');
  });
});

describe('worldbank connector', () => {
  it('extracts an observation keyed by ISO3 and year', () => {
    expect(worldbank.extract({ iso3: 'NPL', name: 'Nepal', predicate: 'population', value: 29348627, year: '2021' })).toMatchObject({
      subjectKey: 'country:NPL', value: 29348627, unit: 'count', observedAt: new Date('2021-01-01T00:00:00Z'),
    });
  });

  it('rejects rows with no ISO3 code', () => {
    expect(() => worldbank.extract({ iso3: '', predicate: 'area', value: 1, year: '2020' })).toThrow(/ISO3/);
  });

  it('pages through results, drops null years and surfaces API errors', async () => {
    const pages = [
      [{ page: 1, pages: 2 }, [{ countryiso3code: 'NPL', country: { value: 'Nepal' }, value: 1, date: '2024' }]],
      [{ page: 2, pages: 2 }, [{ countryiso3code: 'NPL', country: { value: 'Nepal' }, value: null, date: '2025' }]],
    ];
    globalThis.fetch = async () => new Response(JSON.stringify(pages.shift()));
    const rows = await worldbank.fetchRows({ indicator: 'SP.POP.TOTL', predicate: 'population', years: 2 });
    expect(rows).toEqual([{ iso3: 'NPL', name: 'Nepal', predicate: 'population', value: 1, year: '2024' }]);

    globalThis.fetch = async () => new Response(JSON.stringify([{ message: [{ value: 'Invalid indicator' }] }]));
    await expect(worldbank.fetchRows({ indicator: 'BAD', predicate: 'population', years: 1 })).rejects.toThrow(/Invalid indicator/);
  });

  it('drops regional totals for single-source indicators and uses everyday country names', async () => {
    globalThis.fetch = async (url) => new Response(JSON.stringify(String(url).includes('/v2/country?')
      ? [{ page: 1, pages: 1 }, [{ id: 'KOR', region: { value: 'East Asia & Pacific' } }, { id: 'ARB', region: { value: 'Aggregates' } }]]
      : [{ page: 1, pages: 1 }, [
        { countryiso3code: 'KOR', country: { value: 'Korea, Rep.' }, value: 83.5, date: '2023' },
        { countryiso3code: 'ARB', country: { value: 'Arab World' }, value: 72.1, date: '2023' },
      ]]));
    const rows = await worldbank.fetchRows({ indicator: 'SP.DYN.LE00.IN', predicate: 'lifeExpectancy', years: 1, countriesOnly: true });
    expect(rows.map((r) => r.iso3)).toEqual(['KOR']);
    expect(worldbank.extract(rows[0])).toMatchObject({ subject: 'South Korea', value: 83.5, unit: 'years' });
  });
});

describe('nasa exoplanet connector', () => {
  const source = { subjectType: 'exoplanet', params: {} };

  it('reads the year, converts parsecs to light-years and skips estimated radii', async () => {
    let asked;
    globalThis.fetch = async (url) => {
      asked = decodeURIComponent(String(url));
      return new Response(JSON.stringify([
        { pl_name: 'Proxima Cen b', pl_orbper: 11.18465, sy_dist: 1.30119, pl_rade: 1.02, tran_flag: 0 },
        { pl_name: "Teegarden's Star b", pl_orbper: 4.90634, sy_dist: 3.83078, pl_rade: 2.1, tran_flag: 1 },
      ]));
    };
    const rows = await nasa.fetchRows({
      planets: { 'Proxima Cen b': 'Proxima Centauri b', "Teegarden's Star b": "Teegarden's Star b" },
      predicates: ['yearLength', 'distanceFromEarth', 'planetRadius'],
    });
    expect(asked).toContain("'Teegarden''s Star b'"); // quote escaped in the ADQL query
    expect(rows.filter((r) => r.predicate === 'planetRadius').map((r) => r.planet)).toEqual(["Teegarden's Star b"]);
    const dist = nasa.extract(rows.find((r) => r.predicate === 'distanceFromEarth'), source);
    expect(dist).toMatchObject({ subjectKey: 'exoplanet:Proxima Cen b', subject: 'Proxima Centauri b', unit: 'ly', subjectType: 'exoplanet' });
    expect(dist.value).toBeCloseTo(4.2439, 3);
  });

  it('surfaces archive errors and rejects unknown predicates', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'bad query' }));
    await expect(nasa.fetchRows({ planets: { x: 'x' }, predicates: ['yearLength'] })).rejects.toThrow(/bad query/);
    expect(() => nasa.extract({ planet: 'x', predicate: 'mass', value: 1 }, source)).toThrow(/Unsupported/);
  });

  it('verifies from the single official source and builds readable questions', () => {
    const obs = (value) => [{ sourceId: 'nasa-exoplanets', reliability: 'official', value, unit: 'ly', observedAt: null }];
    expect(verifyObservations('distanceFromEarth', 'exoplanet', obs(4.24)).status).toBe('VERIFIED');
    const fact = (factId, subject, value) => [factId, { factId, subject, predicate: 'distanceFromEarth', numericalValue: value, unit: 'ly', verificationStatus: 'VERIFIED' }];
    const facts = new Map([fact('a', 'Proxima Centauri b', 4.24), fact('b', 'TRAPPIST-1 e', 40.5)]);
    const q = buildQuestion({ type: 'HIGHER_LOWER', mode: 'compare', predicate: 'distanceFromEarth', factIds: ['a', 'b'], direction: 'min' }, facts);
    expect(q.prompt).toBe('Which exoplanet is closer to Earth?');
    expect(q.options.find((o) => o.id === q.answer).label).toBe('Proxima Centauri b');
  });
});
