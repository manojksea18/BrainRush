// World Bank Indicators API v2. License: CC BY 4.0. https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
import { fetchJson } from '../http.js';
import { normalizeName, toDate, toNumber } from '../normalize.js';

const BASE = 'https://api.worldbank.org/v2/country/all/indicator';
export const UNITS = { population: 'count', area: 'km2' };

export async function fetchRows({ indicator, predicate, years }, now = new Date()) {
  const end = now.getUTCFullYear();
  const rows = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const data = await fetchJson(`${BASE}/${indicator}?format=json&per_page=5000&date=${end - years}:${end}&page=${page}`);
    if (!Array.isArray(data) || !Array.isArray(data[1])) {
      throw new Error(`World Bank error: ${JSON.stringify(data?.[0]?.message ?? data).slice(0, 200)}`);
    }
    pages = data[0].pages;
    for (const r of data[1]) {
      if (r.value === null) continue; // no observation for that year
      rows.push({ iso3: r.countryiso3code, name: r.country?.value ?? null, predicate, value: r.value, year: r.date });
    }
  }
  return rows;
}

// Regional aggregates (e.g. "Arab World") also have ISO-like codes; they never pass
// country verification because no second source reports them.
export function extract(row) {
  if (!/^[A-Z]{3}$/.test(row.iso3 ?? '')) throw new Error('Missing ISO3 code');
  if (!UNITS[row.predicate]) throw new Error(`Unsupported predicate ${row.predicate}`);
  const observedAt = toDate(row.year);
  if (!observedAt) throw new Error('Missing year');
  return {
    subjectKey: `country:${row.iso3}`,
    subject: normalizeName(row.name),
    subjectType: 'country',
    predicate: row.predicate,
    value: toNumber(row.value),
    unit: UNITS[row.predicate],
    observedAt,
  };
}
