import { describe, expect, it } from 'vitest';
import * as wikidata from '../src/knowledge/connectors/wikidata.js';
import * as worldbank from '../src/knowledge/connectors/worldbank.js';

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
});
