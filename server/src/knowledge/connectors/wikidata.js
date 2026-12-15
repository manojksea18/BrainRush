// Wikidata Query Service (SPARQL). License: CC0. https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service
import { fetchJson } from '../http.js';
import { entityId, normalizeName, normalizeQuantity, toDate } from '../normalize.js';

export const ENDPOINT = 'https://query.wikidata.org/sparql';

export const PROPERTIES = {
  capital: { pid: 'P36', kind: 'item' },
  area: { pid: 'P2046', kind: 'quantity' },
  population: { pid: 'P1082', kind: 'quantity' },
  elevation: { pid: 'P2044', kind: 'quantity' },
  height: { pid: 'P2048', kind: 'quantity' },
  length: { pid: 'P2043', kind: 'quantity', km: true }, // stored in km, not m
  orbitalPeriod: { pid: 'P2146', kind: 'quantity' },
  atomicNumber: { pid: 'P1086', kind: 'quantity' },
  currency: { pid: 'P38', kind: 'item' },
  locatedIn: { pid: 'P17', kind: 'item' },
  redListStatus: { pid: 'P141', kind: 'item' },
};

// Best-rank statements only (preferred, else normal), excluding ones with an end time.
export function buildQuery({ selector, keyProperty }, predicate) {
  const { pid, kind } = PROPERTIES[predicate];
  const value =
    kind === 'quantity'
      ? `?st psv:${pid} [ wikibase:quantityAmount ?value; wikibase:quantityUnit ?unit ].`
      : `?st ps:${pid} ?value.`;
  return `SELECT DISTINCT ?item ?itemLabel ?key ?value ?valueLabel ?unit ?time WHERE {
  ${selector}
  ?item p:${pid} ?st. ?st a wikibase:BestRank.
  ${value}
  FILTER NOT EXISTS { ?st pq:P582 ?ended }
  OPTIONAL { ?st pq:P585 ?time }
  ${keyProperty ? `OPTIONAL { ?item wdt:${keyProperty} ?key }` : ''}
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
}

export async function fetchRows(params) {
  const rows = [];
  for (const predicate of params.predicates) {
    const data = await fetchJson(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
      body: new URLSearchParams({ query: buildQuery(params, predicate) }),
    });
    for (const b of data.results.bindings) {
      rows.push({
        item: entityId(b.item?.value),
        label: b.itemLabel?.value ?? null,
        key: b.key?.value ?? null,
        predicate,
        value: b.value?.value ?? null,
        valueLabel: PROPERTIES[predicate].kind === 'item' ? b.valueLabel?.value ?? null : null,
        unit: b.unit ? entityId(b.unit.value) : null,
        time: b.time?.value ?? null,
      });
    }
  }
  return rows;
}

const unlabeled = (s) => !s || /^Q\d+$/.test(s);

export function extract(row, source) {
  const { keyPrefix, keyProperty } = source.params;
  if (!row.item) throw new Error('Missing item id');
  if (unlabeled(row.label)) throw new Error('No English label');
  if (keyPrefix && !row.key) throw new Error(`Missing ${keyProperty} key`);
  const base = {
    subjectKey: keyPrefix ? `${keyPrefix}:${row.key}` : `wd:${row.item}`,
    subject: normalizeName(row.label),
    subjectType: source.subjectType,
    predicate: row.predicate,
    observedAt: toDate(row.time),
  };
  if (PROPERTIES[row.predicate]?.kind === 'item') {
    const id = entityId(row.value);
    if (!id || unlabeled(row.valueLabel)) throw new Error('Value has no id or English label');
    return { ...base, value: id, valueLabel: normalizeName(row.valueLabel), unit: null };
  }
  const q = normalizeQuantity(row.value, row.unit);
  if (PROPERTIES[row.predicate]?.km && q.unit === 'm') return { ...base, value: Number((q.value / 1000).toPrecision(12)), unit: 'km' };
  return { ...base, ...q };
}
