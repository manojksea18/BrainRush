import { describe, expect, it } from 'vitest';
import { entityId, normalizeName, normalizeQuantity, toDate, toNumber } from '../src/knowledge/normalize.js';

describe('normalize', () => {
  it('parses signed and comma-separated numbers, rejects junk', () => {
    expect(toNumber('+147181')).toBe(147181);
    expect(toNumber('1,234.5')).toBe(1234.5);
    expect(() => toNumber('abc')).toThrow();
    expect(() => toNumber('')).toThrow();
    expect(() => toNumber(null)).toThrow();
  });

  it('converts units to canonical ones without float noise', () => {
    expect(normalizeQuantity('147181', 'Q712226')).toEqual({ value: 147181, unit: 'km2' });
    expect(normalizeQuantity('2500000', 'Q25343')).toEqual({ value: 2.5, unit: 'km2' });
    expect(normalizeQuantity('100', 'Q232291')).toEqual({ value: 258.998811034, unit: 'km2' });
    expect(normalizeQuantity('8.84886', 'Q828224')).toEqual({ value: 8848.86, unit: 'm' });
    expect(normalizeQuantity('29029', 'Q3710')).toEqual({ value: 8848.0392, unit: 'm' });
  });

  it('rejects unknown units instead of guessing', () => {
    expect(() => normalizeQuantity('1', 'Q99999')).toThrow(/Unknown unit/);
  });

  it('normalizes names, ids and dates', () => {
    expect(normalizeName('  Kathmandu  Valley ')).toBe('Kathmandu Valley');
    expect(entityId('http://www.wikidata.org/entity/Q837')).toBe('Q837');
    expect(entityId('http://example.com/x')).toBeNull();
    expect(toDate('+2021-01-01T00:00:00Z').toISOString()).toBe('2021-01-01T00:00:00.000Z');
    expect(toDate('2019').getUTCFullYear()).toBe(2019);
    expect(toDate('not a date')).toBeNull();
    expect(toDate(null)).toBeNull();
  });
});
