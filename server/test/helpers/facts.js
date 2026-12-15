export const fact = (subjectKey, subject, subjectType, predicate, value, extra = {}) => ({
  factId: `${subjectKey}|${predicate}`,
  subjectKey, subject, subjectType, predicate,
  category: subjectType === 'nepal-district' ? 'nepal' : 'world-geography',
  verificationStatus: 'VERIFIED',
  lastVerifiedAt: new Date(),
  sourceReferences: [{ sourceId: 'wikidata', url: 'https://www.wikidata.org', attribution: 'Data from Wikidata (CC0 1.0)' }],
  ...(typeof value === 'number'
    ? { numericalValue: value, unit: { area: 'km2', elevation: 'm', population: 'count' }[predicate], object: String(value) }
    : { objectId: value.id, object: value.label, unit: null }),
  ...extra,
});

export const capitals = [
  fact('country:NPL', 'Nepal', 'country', 'capital', { id: 'Q3037', label: 'Kathmandu' }),
  fact('country:IND', 'India', 'country', 'capital', { id: 'Q987', label: 'New Delhi' }),
  fact('country:JPN', 'Japan', 'country', 'capital', { id: 'Q1490', label: 'Tokyo' }),
  fact('country:FRA', 'France', 'country', 'capital', { id: 'Q90', label: 'Paris' }),
  fact('country:KEN', 'Kenya', 'country', 'capital', { id: 'Q3870', label: 'Nairobi' }),
];
export const districts = [
  ['Dolpa District', 7889], ['Humla District', 5655], ['Mugu District', 3535], ['Bhaktapur District', 119],
  ['Kathmandu District', 395], ['Mustang District', 3573], ['Taplejung District', 3646], ['Lalitpur District', 385],
].map(([n, v], i) => fact(`wd:Q${100 + i}`, n, 'nepal-district', 'area', v));

// Deterministic RNG for reproducible plans.
export function rng(seed = 42) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
