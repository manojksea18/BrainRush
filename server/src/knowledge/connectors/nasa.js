// NASA Exoplanet Archive, TAP service (no key). Table pscomppars: one row per planet, best value per column.
// https://exoplanetarchive.ipac.caltech.edu/docs/TAP/usingTAP.html
import { fetchJson } from '../http.js';
import { normalizeName, toNumber } from '../normalize.js';

export const ENDPOINT = 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync';
const LY_PER_PARSEC = 3.261563777;

// predicate -> archive column and how to read it. A null from read() means "no fact" for that row.
export const COLUMNS = {
  yearLength: { unit: 'd', read: (r) => r.pl_orbper },
  distanceFromEarth: { unit: 'ly', read: (r) => r.sy_dist === null ? null : Number((r.sy_dist * LY_PER_PARSEC).toPrecision(6)) },
  // Only transiting planets have a measured radius; for the rest the archive estimates it from mass.
  planetRadius: { unit: 'earthRadii', read: (r) => (r.tran_flag === 1 ? r.pl_rade : null) },
};

const quote = (s) => `'${String(s).replace(/'/g, "''")}'`;

export async function fetchRows({ planets, predicates }) {
  const names = Object.keys(planets);
  const query = `select pl_name,pl_orbper,sy_dist,pl_rade,tran_flag from pscomppars where pl_name in (${names.map(quote).join(',')})`;
  const data = await fetchJson(`${ENDPOINT}?query=${encodeURIComponent(query)}&format=json`);
  if (!Array.isArray(data)) throw new Error(`NASA Exoplanet Archive error: ${JSON.stringify(data).slice(0, 200)}`);
  const rows = [];
  for (const r of data) {
    for (const predicate of predicates) {
      const value = COLUMNS[predicate]?.read(r);
      if (value === null || value === undefined) continue;
      rows.push({ planet: r.pl_name, name: planets[r.pl_name] ?? null, predicate, value });
    }
  }
  return rows;
}

export function extract(row, source) {
  if (!row.planet) throw new Error('Missing planet name');
  const col = COLUMNS[row.predicate];
  if (!col) throw new Error(`Unsupported predicate ${row.predicate}`);
  return {
    subjectKey: `exoplanet:${normalizeName(row.planet)}`,
    subject: normalizeName(row.name || row.planet),
    subjectType: source.subjectType,
    predicate: row.predicate,
    value: toNumber(row.value),
    unit: col.unit,
    observedAt: null,
  };
}
