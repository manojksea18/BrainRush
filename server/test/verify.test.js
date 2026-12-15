import { describe, expect, it } from 'vitest';
import { verifyObservations } from '../src/knowledge/verify.js';

const NOW = new Date('2026-12-14T00:00:00Z');
const y = (year) => new Date(Date.UTC(year, 0, 1));
const wd = (o) => ({ sourceId: 'wikidata', reliability: 'high', ...o });
const wb = (o) => ({ sourceId: 'worldbank', reliability: 'official', ...o });

describe('verifyObservations', () => {
  it('verifies a country area when two sources agree within tolerance, preferring the official value', () => {
    const r = verifyObservations('area', 'country', [wd({ value: 147181, unit: 'km2' }), wb({ value: 147180, unit: 'km2' })], NOW);
    expect(r.status).toBe('VERIFIED');
    expect(r.value).toBe(147180);
    expect(r.confidence).toBeCloseTo(0.95);
  });

  it('marks conflicting sources CONFLICTING and keeps both observations', () => {
    const r = verifyObservations('area', 'country', [wd({ value: 147181, unit: 'km2' }), wb({ value: 120000, unit: 'km2' })], NOW);
    expect(r.status).toBe('CONFLICTING');
    expect(r.observations).toHaveLength(2);
    expect(r.reasons.at(-1)).toMatch(/disagree/);
  });

  it('requires two sources for country facts but one trusted source for a district', () => {
    expect(verifyObservations('area', 'country', [wb({ value: 10, unit: 'km2' })], NOW).status).toBe('UNVERIFIED');
    expect(verifyObservations('area', 'nepal-district', [wd({ value: 7889, unit: 'km2' })], NOW).status).toBe('VERIFIED');
  });

  it('never verifies from a single low-reliability source', () => {
    const r = verifyObservations('elevation', 'mountain', [{ sourceId: 'blog', reliability: 'low', value: 8848, unit: 'm' }], NOW);
    expect(r.status).toBe('UNVERIFIED');
  });

  it('compares population only within the same year and publishes the newest corroborated year', () => {
    const r = verifyObservations('population', 'country', [
      wd({ value: 29164578, unit: 'count', observedAt: y(2021) }),
      wb({ value: 29_900_000, unit: 'count', observedAt: y(2024) }), // newer but uncorroborated
      wb({ value: 29_350_000, unit: 'count', observedAt: y(2021) }),
    ], NOW);
    expect(r.status).toBe('VERIFIED');
    expect(r.period).toBe(2021);
    expect(r.value).toBe(29_350_000);
    expect(r.validUntil.getUTCFullYear()).toBe(2028);
  });

  it('marks old corroborated population data OUTDATED', () => {
    const r = verifyObservations('population', 'country', [
      wd({ value: 26494504, unit: 'count', observedAt: y(2011) }),
      wb({ value: 26500000, unit: 'count', observedAt: y(2011) }),
    ], NOW);
    expect(r.status).toBe('OUTDATED');
  });

  it('rejects time-series values with no date', () => {
    const r = verifyObservations('population', 'nepal-district', [wd({ value: 1000, unit: 'count' })], NOW);
    expect(r.status).toBe('UNVERIFIED');
    expect(r.reasons[0]).toMatch(/no date/);
  });

  it('flags a source reporting two different capitals as AMBIGUOUS', () => {
    const r = verifyObservations('capital', 'country', [
      wd({ value: 'Q2919', valueLabel: 'Sucre', unit: null }),
      wd({ value: 'Q1491', valueLabel: 'La Paz', unit: null }),
    ], NOW);
    expect(r.status).toBe('AMBIGUOUS');
  });

  it('lets a strictly newer statement supersede an older one for static facts', () => {
    const r = verifyObservations('elevation', 'mountain', [
      wd({ value: 8848, unit: 'm', observedAt: y(1955) }),
      wd({ value: 8848.86, unit: 'm', observedAt: y(2020) }),
    ], NOW);
    expect(r).toMatchObject({ status: 'VERIFIED', value: 8848.86 });
  });

  it('rejects mismatched units and implausible values', () => {
    const r = verifyObservations('area', 'nepal-district', [
      wd({ value: 7889, unit: 'm' }),
      { sourceId: 'other', reliability: 'high', value: -5, unit: 'km2' },
    ], NOW);
    expect(r.status).toBe('UNVERIFIED');
    expect(r.reasons.join(' ')).toMatch(/unit m does not match km2/);
    expect(r.reasons.join(' ')).toMatch(/implausible/);
  });

  it('refuses predicates without a policy', () => {
    expect(verifyObservations('gdp', 'country', [wb({ value: 1, unit: 'usd' })], NOW).status).toBe('UNVERIFIED');
  });
});
