// World Bank Indicators API v2. License: CC BY 4.0. https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
import { fetchJson } from '../http.js';
import { normalizeName, toDate, toNumber } from '../normalize.js';

const BASE = 'https://api.worldbank.org/v2/country/all/indicator';
export const UNITS = {
  population: 'count', area: 'km2',
  lifeExpectancy: 'years', infantMortality: 'per1000', fertilityRate: 'births',
  urbanShare: 'pct', populationDensity: 'perkm2', womenInParliament: 'pct',
};

// World Bank spellings -> everyday names. shortcut: hand-kept list; extend it if a new odd name shows up in questions.
const NAMES = {
  'Bahamas, The': 'The Bahamas', 'Gambia, The': 'The Gambia', 'Egypt, Arab Rep.': 'Egypt', 'Iran, Islamic Rep.': 'Iran',
  'Korea, Rep.': 'South Korea', "Korea, Dem. People's Rep.": 'North Korea', 'Congo, Dem. Rep.': 'DR Congo',
  'Congo, Rep.': 'Republic of the Congo', 'Venezuela, RB': 'Venezuela', 'Yemen, Rep.': 'Yemen',
  'Micronesia, Fed. Sts.': 'Micronesia', 'Lao PDR': 'Laos', 'Kyrgyz Republic': 'Kyrgyzstan', 'Slovak Republic': 'Slovakia',
  'Russian Federation': 'Russia', 'Syrian Arab Republic': 'Syria', 'Viet Nam': 'Vietnam', 'Turkiye': 'Turkey',
  'Hong Kong SAR, China': 'Hong Kong', 'Macao SAR, China': 'Macao', 'West Bank and Gaza': 'Palestine',
  'St. Lucia': 'Saint Lucia', 'St. Kitts and Nevis': 'Saint Kitts and Nevis', 'St. Vincent and the Grenadines': 'Saint Vincent and the Grenadines',
  'Brunei Darussalam': 'Brunei', 'Cote d\'Ivoire': 'Ivory Coast',
};

// Regional and income-group totals ("Arab World", "High income") use ISO-like codes too.
async function realCountries() {
  const [, list] = await fetchJson('https://api.worldbank.org/v2/country?format=json&per_page=500');
  return new Set(list.filter((c) => c.region?.value !== 'Aggregates').map((c) => c.id));
}

export async function fetchRows({ indicator, predicate, years, countriesOnly }, now = new Date()) {
  const end = now.getUTCFullYear();
  const rows = [];
  // Needed when this is the only source: two-source checks already drop aggregates for population and area.
  const keep = countriesOnly ? await realCountries() : null;
  for (let page = 1, pages = 1; page <= pages; page++) {
    const data = await fetchJson(`${BASE}/${indicator}?format=json&per_page=5000&date=${end - years}:${end}&page=${page}`);
    if (!Array.isArray(data) || !Array.isArray(data[1])) {
      throw new Error(`World Bank error: ${JSON.stringify(data?.[0]?.message ?? data).slice(0, 200)}`);
    }
    pages = data[0].pages;
    for (const r of data[1]) {
      if (r.value === null) continue; // no observation for that year
      if (keep && !keep.has(r.countryiso3code)) continue;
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
    subject: NAMES[normalizeName(row.name)] ?? normalizeName(row.name),
    subjectType: 'country',
    predicate: row.predicate,
    value: toNumber(row.value),
    unit: UNITS[row.predicate],
    observedAt,
  };
}
