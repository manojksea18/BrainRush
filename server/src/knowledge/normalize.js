// Wikidata unit entity -> canonical unit. Unknown units are rejected, never guessed.
export const WIKIDATA_UNITS = {
  Q199: { unit: 'count', factor: 1 }, // "1" (dimensionless)
  Q712226: { unit: 'km2', factor: 1 },
  Q25343: { unit: 'km2', factor: 1e-6 }, // square metre
  Q35852: { unit: 'km2', factor: 0.01 }, // hectare
  Q232291: { unit: 'km2', factor: 2.589988110336 }, // square mile
  Q11573: { unit: 'm', factor: 1 },
  Q828224: { unit: 'm', factor: 1000 }, // kilometre
  Q3710: { unit: 'm', factor: 0.3048 }, // foot
  Q573: { unit: 'd', factor: 1 }, // day
  Q577: { unit: 'd', factor: 365.25 }, // year (orbital periods use Julian years)
  Q1092296: { unit: 'd', factor: 365.25 }, // annum
  Q11574: { unit: 'd', factor: 1 / 86400 }, // second
};

export function toNumber(x) {
  const n = typeof x === 'number' ? x : Number(String(x ?? '').trim().replace(/^\+/, '').replace(/,/g, ''));
  if (String(x ?? '').trim() === '' || !Number.isFinite(n)) throw new Error(`Not a number: ${x}`);
  return n;
}

export function normalizeQuantity(amount, unitId) {
  const u = WIKIDATA_UNITS[unitId];
  if (!u) throw new Error(`Unknown unit ${unitId}`);
  return { value: Number((toNumber(amount) * u.factor).toPrecision(12)), unit: u.unit };
}

export const normalizeName = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

export function entityId(uri) {
  const id = String(uri ?? '').split('/').pop();
  return /^Q\d+$/.test(id) ? id : null;
}

// Accepts "2021", 2021, "+2021-01-01T00:00:00Z". Returns a UTC Date or null.
export function toDate(x) {
  if (x === null || x === undefined || x === '') return null;
  const s = String(x).trim().replace(/^\+/, '');
  const d = /^\d{4}$/.test(s) ? new Date(Date.UTC(Number(s), 0, 1)) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
