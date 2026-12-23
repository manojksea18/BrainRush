import { Source } from '../models/Source.js';
import { ENDPOINT as WIKIDATA } from './connectors/wikidata.js';

const wikidata = {
  type: 'sparql',
  url: 'https://www.wikidata.org',
  apiEndpoint: WIKIDATA,
  connector: 'wikidata',
  reliability: 'high',
  preferLabels: true,
  license: 'CC0 1.0',
  attribution: 'Data from Wikidata (CC0 1.0)',
};
const worldBank = {
  type: 'api',
  apiEndpoint: 'https://api.worldbank.org/v2',
  connector: 'worldbank',
  reliability: 'official',
  license: 'CC BY 4.0',
  attribution: 'The World Bank, World Development Indicators (CC BY 4.0)',
  category: 'world-geography',
  subjectType: 'country',
  frequencyHours: 720,
};

export const SOURCE_DEFINITIONS = [
  {
    ...wikidata,
    sourceId: 'wikidata-countries',
    name: 'Wikidata: sovereign states',
    category: 'world-geography',
    subjectType: 'country',
    frequencyHours: 168,
    params: {
      selector: '?item wdt:P31 wd:Q3624078. FILTER NOT EXISTS { ?item wdt:P576 ?dissolved }',
      keyProperty: 'P298', // ISO 3166-1 alpha-3, joins with World Bank
      keyPrefix: 'country',
      predicates: ['capital', 'area', 'population'],
    },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-nepal-districts',
    name: 'Wikidata: districts of Nepal',
    category: 'nepal',
    subcategory: 'districts',
    subjectType: 'nepal-district',
    country: 'NPL',
    frequencyHours: 168,
    params: {
      selector: '?item wdt:P31 wd:Q2537537. FILTER NOT EXISTS { ?item wdt:P576 ?dissolved }',
      predicates: ['area', 'population'],
    },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-eight-thousanders',
    name: 'Wikidata: mountains of 8,000 m or more',
    category: 'world-geography',
    subcategory: 'mountains',
    subjectType: 'mountain',
    frequencyHours: 720,
    params: {
      // psn: = value normalized to metres (raw values may be in feet). P17 (country) keeps it to Earth.
      selector: '?item wdt:P31/wdt:P279* wd:Q8502; wdt:P17 ?country; p:P2044/psn:P2044/wikibase:quantityAmount ?elevation. FILTER(?elevation >= 8000)',
      predicates: ['elevation'],
    },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-country-currencies',
    name: 'Wikidata: currencies of sovereign states',
    category: 'general-knowledge',
    subcategory: 'currencies',
    subjectType: 'country',
    frequencyHours: 720,
    params: {
      selector: '?item wdt:P31 wd:Q3624078. FILTER NOT EXISTS { ?item wdt:P576 ?dissolved }',
      keyProperty: 'P298',
      keyPrefix: 'country',
      predicates: ['currency'],
    },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-elements',
    name: 'Wikidata: chemical elements',
    category: 'science-technology',
    subcategory: 'chemistry',
    subjectType: 'element',
    frequencyHours: 720,
    params: { selector: '?item wdt:P31 wd:Q11344; wdt:P1086 ?z. FILTER(?z <= 118)', predicates: ['atomicNumber'] },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-world-heritage',
    name: 'Wikidata: well-known UNESCO World Heritage Sites',
    category: 'history-culture',
    subcategory: 'world-heritage',
    subjectType: 'heritage-site',
    frequencyHours: 720,
    // Sitelink count keeps it to sites people are likely to know.
    params: { selector: '?item wdt:P1435 wd:Q9259; wikibase:sitelinks ?links. FILTER(?links >= 40)', predicates: ['locatedIn'] },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-species',
    name: 'Wikidata: well-known species and their IUCN Red List status',
    category: 'nature-animals',
    subcategory: 'conservation',
    subjectType: 'species',
    frequencyHours: 720,
    params: { selector: '?item wdt:P105 wd:Q7432; wikibase:sitelinks ?links. FILTER(?links >= 80)', predicates: ['redListStatus'] },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-rivers',
    name: 'Wikidata: rivers of 2,500 km or more',
    category: 'nature-animals',
    subcategory: 'rivers',
    subjectType: 'river',
    frequencyHours: 720,
    params: { selector: '?item wdt:P31/wdt:P279* wd:Q4022; p:P2043/psn:P2043/wikibase:quantityAmount ?len. FILTER(?len >= 2500000)', predicates: ['length'] },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-lakes',
    name: 'Wikidata: well-known lakes of 1,000 km² or more',
    category: 'nature-animals',
    subcategory: 'lakes',
    subjectType: 'lake',
    frequencyHours: 720,
    params: { selector: '?item wdt:P31/wdt:P279* wd:Q23397; wikibase:sitelinks ?links; p:P2046/psn:P2046/wikibase:quantityAmount ?a. FILTER(?a >= 1e9 && ?links >= 45)', predicates: ['area'] },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-skyscrapers',
    name: 'Wikidata: well-known skyscrapers of 200 m or more',
    category: 'world-records',
    subcategory: 'buildings',
    subjectType: 'building',
    frequencyHours: 720,
    params: { selector: '?item wdt:P31 wd:Q11303; wikibase:sitelinks ?links; p:P2048/psn:P2048/wikibase:quantityAmount ?h. FILTER(?h >= 200 && ?links >= 12)', predicates: ['height'] },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-solar-system',
    name: 'Wikidata: well-known bodies orbiting the Sun',
    category: 'space',
    subcategory: 'solar-system',
    subjectType: 'solar-body',
    frequencyHours: 720,
    // Subquery first: millions of asteroids orbit the Sun, only the well-known ones are wanted.
    // Inner query narrows to ~40 items before the class filters, and runFirst stops the planner scanning every
    // orbital period (asteroids included) first; without both it hit Wikidata's 60 s timeout.
    params: { selector: '{ SELECT ?item WHERE { { SELECT ?item WHERE { ?item wdt:P397 wd:Q525; wikibase:sitelinks ?links. FILTER(?links >= 60) } } FILTER NOT EXISTS { ?item wdt:P31/wdt:P279* wd:Q40218 } FILTER NOT EXISTS { ?item wdt:P31 wd:Q1974542 } } } hint:Prior hint:runFirst true.', predicates: ['orbitalPeriod'] }, // no spacecraft (Q40218) or hypothetical planets (Q1974542)
  },
  // ---- Sports ----
  {
    ...wikidata,
    sourceId: 'wikidata-world-cup-winners',
    name: 'Wikidata: FIFA World Cup winners',
    category: 'sports', subcategory: 'football', subjectType: 'world-cup', frequencyHours: 720,
    params: { selector: '?item wdt:P3450 wd:Q19317.', predicates: ['winner'], valueLabelStrip: " (men's )?national (association )?football team$" },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-olympic-hosts',
    name: 'Wikidata: host cities of the Olympic Games',
    category: 'sports', subcategory: 'olympics', subjectType: 'olympics', frequencyHours: 720,
    // Games that took place (have a participant count), located in a city (not a stadium).
    params: { selector: '?item wdt:P3450 ?g. VALUES ?g { wd:Q159821 wd:Q82414 } ?item wdt:P1132 []. ?value wdt:P31/wdt:P279* wd:Q515.', predicates: ['hostCity'] },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-famous-athletes',
    name: 'Wikidata: famous athletes and their sport',
    category: 'sports', subcategory: 'athletes', subjectType: 'athlete', frequencyHours: 720,
    // Footballers, cricketers, basketball, tennis, athletics, baseball, F1, chess, boxing, swimming. runFirst keeps it under the timeout.
    params: { selector: '{ SELECT ?item WHERE { ?item wdt:P106 ?o. VALUES ?o { wd:Q937857 wd:Q12299841 wd:Q3665646 wd:Q10833314 wd:Q11513337 wd:Q10871364 wd:Q10841764 wd:Q10873124 wd:Q11338576 wd:Q10843402 } ?item wikibase:sitelinks ?l. FILTER(?l >= 90) } } hint:Prior hint:runFirst true.', predicates: ['sport'] },
  },
  // ---- Technology ----
  {
    ...wikidata,
    sourceId: 'wikidata-software-developers',
    name: 'Wikidata: well-known operating systems, languages, browsers and consoles',
    category: 'technology', subcategory: 'software', subjectType: 'software', frequencyHours: 720,
    params: { selector: '?item wdt:P31 ?c. VALUES ?c { wd:Q6368 wd:Q9143 wd:Q8076 wd:Q3220391 wd:Q9135 } ?item wikibase:sitelinks ?l. FILTER(?l >= 40) ?value wikibase:sitelinks ?vl. FILTER(?vl >= 40)', predicates: ['developer'] },
  },
  // ---- History ----
  {
    ...wikidata,
    sourceId: 'wikidata-famous-battles',
    name: 'Wikidata: famous battles and the wars they belong to',
    category: 'history-culture', subcategory: 'battles', subjectType: 'battle', frequencyHours: 720,
    params: { selector: '?item wdt:P31 wd:Q178561; wikibase:sitelinks ?l. FILTER(?l >= 45) ?value wdt:P31/wdt:P279* wd:Q198.', predicates: ['partOfConflict'] },
  },
  // ---- General knowledge ----
  {
    ...wikidata,
    sourceId: 'wikidata-famous-books',
    name: 'Wikidata: famous books and their authors',
    category: 'general-knowledge', subcategory: 'books', subjectType: 'book', frequencyHours: 720,
    // Since 1600, to skip religious and traditional texts whose authorship is disputed.
    params: { selector: '{ SELECT ?item WHERE { ?item wdt:P31 wd:Q7725634; wikibase:sitelinks ?l. FILTER(?l >= 55) ?item wdt:P577 ?d. FILTER(YEAR(?d) >= 1600) } } hint:Prior hint:runFirst true.', predicates: ['author'] },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-famous-films',
    name: 'Wikidata: famous films and their directors',
    category: 'general-knowledge', subcategory: 'cinema', subjectType: 'film', frequencyHours: 720,
    params: { selector: '{ SELECT ?item WHERE { ?item wdt:P31 wd:Q11424; wikibase:sitelinks ?l. FILTER(?l >= 65) } } hint:Prior hint:runFirst true.', predicates: ['director'] },
  },
  // ---- Politics and international organisations ----
  {
    ...wikidata,
    sourceId: 'wikidata-international-organizations',
    name: 'Wikidata: international organisations and their headquarters city',
    category: 'politics', subcategory: 'international-organizations', subjectType: 'organization', frequencyHours: 720,
    params: { selector: '?item wdt:P31/wdt:P279* wd:Q484652; wikibase:sitelinks ?l. FILTER(?l >= 60) ?value wdt:P31/wdt:P279* wd:Q515.', predicates: ['headquarters'] },
  },
  // ---- Geography ----
  {
    ...wikidata,
    sourceId: 'wikidata-country-highest-points',
    name: 'Wikidata: highest point and continent of sovereign states',
    category: 'world-geography', subcategory: 'countries', subjectType: 'country', frequencyHours: 720,
    params: {
      selector: '?item wdt:P31 wd:Q3624078. FILTER NOT EXISTS { ?item wdt:P576 ?dissolved }',
      keyProperty: 'P298', keyPrefix: 'country',
      predicates: ['highestPoint', 'continent'],
    },
  },
  // ---- Science ----
  {
    ...wikidata,
    sourceId: 'wikidata-element-symbols',
    name: 'Wikidata: chemical element symbols',
    category: 'science-technology', subcategory: 'chemistry', subjectType: 'element', frequencyHours: 720,
    params: { selector: '?item wdt:P31 wd:Q11344; wdt:P1086 ?z. FILTER(?z <= 118)', predicates: ['symbol'] },
  },
  // ---- Psychology ----
  {
    ...wikidata,
    sourceId: 'wikidata-cognitive-biases',
    name: 'Wikidata: cognitive biases and what they mean',
    category: 'psychology', subcategory: 'cognitive-biases', subjectType: 'cognitive-bias', frequencyHours: 720,
    params: { selector: '?item wdt:P31 wd:Q1127759; wikibase:sitelinks ?l. FILTER(?l >= 15)', predicates: ['meaning'] },
  },
  // ---- NASA ----
  {
    type: 'api',
    sourceId: 'nasa-exoplanets',
    name: 'NASA Exoplanet Archive: well-known exoplanets',
    url: 'https://exoplanetarchive.ipac.caltech.edu',
    apiEndpoint: 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync',
    connector: 'nasa',
    reliability: 'official',
    license: 'Public (NASA Exoplanet Archive; acknowledgement requested)',
    attribution: 'This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with NASA',
    category: 'space', subcategory: 'exoplanets', subjectType: 'exoplanet', frequencyHours: 720,
    params: {
      predicates: ['yearLength', 'distanceFromEarth', 'planetRadius'],
      // Archive name -> name players know. shortcut: hand-picked famous planets; add rows to grow the pool.
      planets: {
        'Proxima Cen b': 'Proxima Centauri b', 'eps Eri b': 'Epsilon Eridani b', '51 Peg b': '51 Pegasi b',
        '55 Cnc e': '55 Cancri e', 'bet Pic b': 'Beta Pictoris b', 'Barnard b': "Barnard's Star b",
        "Teegarden's Star b": "Teegarden's Star b", 'Ross 128 b': 'Ross 128 b', 'HR 8799 b': 'HR 8799 b',
        ...Object.fromEntries('bcdefgh'.split('').map((l) => [`TRAPPIST-1 ${l}`, `TRAPPIST-1 ${l}`])),
        ...Object.fromEntries(['Kepler-22 b', 'Kepler-452 b', 'Kepler-186 f', 'Kepler-16 b', 'Kepler-10 b', 'Kepler-62 f',
          'Kepler-442 b', 'Kepler-1649 c', 'Kepler-7 b', 'HD 209458 b', 'HD 189733 b', 'WASP-12 b', 'WASP-17 b', 'WASP-39 b',
          'WASP-121 b', 'KELT-9 b', 'HAT-P-7 b', 'GJ 1214 b', 'GJ 436 b', 'K2-18 b', 'LHS 1140 b', 'CoRoT-7 b', 'TOI-700 d',
          'PSR B1257+12 c'].map((n) => [n, n])),
      },
    },
  },
  {
    ...worldBank,
    sourceId: 'worldbank-population',
    name: 'World Bank: Population, total (SP.POP.TOTL)',
    url: 'https://data.worldbank.org/indicator/SP.POP.TOTL',
    params: { indicator: 'SP.POP.TOTL', predicate: 'population', years: 15 },
  },
  {
    ...worldBank,
    sourceId: 'worldbank-area',
    name: 'World Bank: Surface area, sq. km (AG.SRF.TOTL.K2)',
    url: 'https://data.worldbank.org/indicator/AG.SRF.TOTL.K2',
    params: { indicator: 'AG.SRF.TOTL.K2', predicate: 'area', years: 3 },
  },
  // Single official source per indicator, so countriesOnly drops regional totals.
  ...[
    ['SP.DYN.LE00.IN', 'lifeExpectancy', 'health', 'Life expectancy at birth, total (years)'],
    ['SP.DYN.IMRT.IN', 'infantMortality', 'health', 'Mortality rate, infant (per 1,000 live births)'],
    ['SP.DYN.TFRT.IN', 'fertilityRate', 'population', 'Fertility rate, total (births per woman)'],
    ['SP.URB.TOTL.IN.ZS', 'urbanShare', 'population', 'Urban population (% of total population)'],
    ['EN.POP.DNST', 'populationDensity', 'population', 'Population density (people per sq. km of land area)'],
    ['SG.GEN.PARL.ZS', 'womenInParliament', 'politics', 'Proportion of seats held by women in national parliaments (%)'],
  ].map(([indicator, predicate, category, title]) => ({
    ...worldBank,
    sourceId: `worldbank-${predicate}`,
    name: `World Bank: ${title} (${indicator})`,
    url: `https://data.worldbank.org/indicator/${indicator}`,
    category,
    params: { indicator, predicate, years: 6, countriesOnly: true },
  })),
];

const ADMIN_FIELDS = ['active', 'frequencyHours'];

// Code owns how a source is fetched; admins own whether and how often it runs.
export async function syncSources(definitions = SOURCE_DEFINITIONS) {
  await Promise.all(
    definitions.map((def) => {
      const set = Object.fromEntries(Object.entries(def).filter(([k]) => !ADMIN_FIELDS.includes(k)));
      const onInsert = Object.fromEntries(Object.entries(def).filter(([k]) => ADMIN_FIELDS.includes(k)));
      return Source.updateOne({ sourceId: def.sourceId }, { $set: set, $setOnInsert: onInsert }, { upsert: true });
    })
  );
}
