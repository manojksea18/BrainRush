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
    name: 'Wikidata: lakes of 5,000 km² or more',
    category: 'nature-animals',
    subcategory: 'lakes',
    subjectType: 'lake',
    frequencyHours: 720,
    params: { selector: '?item wdt:P31/wdt:P279* wd:Q23397; p:P2046/psn:P2046/wikibase:quantityAmount ?a. FILTER(?a >= 5e9)', predicates: ['area'] },
  },
  {
    ...wikidata,
    sourceId: 'wikidata-skyscrapers',
    name: 'Wikidata: skyscrapers of 300 m or more',
    category: 'world-records',
    subcategory: 'buildings',
    subjectType: 'building',
    frequencyHours: 720,
    params: { selector: '?item wdt:P31 wd:Q11303; p:P2048/psn:P2048/wikibase:quantityAmount ?h. FILTER(?h >= 300)', predicates: ['height'] },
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
    params: { selector: '{ SELECT ?item WHERE { ?item wdt:P397 wd:Q525; wikibase:sitelinks ?links. FILTER(?links >= 60) FILTER NOT EXISTS { ?item wdt:P31/wdt:P279* wd:Q40218 } FILTER NOT EXISTS { ?item wdt:P31 wd:Q1974542 } } }', predicates: ['orbitalPeriod'] }, // no spacecraft (Q40218) or hypothetical planets (Q1974542)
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
