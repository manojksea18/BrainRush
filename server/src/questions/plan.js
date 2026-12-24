// Picks verified facts for new questions. Wording comes later; answers come from buildQuestion.
import { buildQuestion, fingerprint, PREDICATES, QuestionError, sameObject, wordings, yearOf } from './build.js';

const pick = (arr, n, rng) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
};

export const TYPES_BY_KIND = {
  entity: ['MULTIPLE_CHOICE', 'TRUE_FALSE'],
  number: ['HIGHER_LOWER', 'MULTIPLE_CHOICE', 'RANKING', 'TRUE_FALSE', 'ESTIMATION'],
};

const otherFact = (extraFacts, f, predicate) => extraFacts.get(f.subjectKey)?.find((x) => x.predicate === predicate);

// Tiny islands and territories make poor questions: keep sovereign states with 300,000 people and 300 km²,
// as far as we know, unless that leaves too few to choose from.
function wellKnown(facts, extraFacts) {
  if (facts[0]?.subjectType !== 'country') return facts;
  const atLeast = (f, predicate) => (f.predicate === predicate ? f : otherFact(extraFacts, f, predicate))?.numericalValue ?? Infinity;
  const kept = facts.filter((f) => atLeast(f, 'population') >= 300_000 && atLeast(f, 'area') >= 300
    && (['capital', 'continent'].includes(f.predicate) || otherFact(extraFacts, f, 'capital') || otherFact(extraFacts, f, 'continent')));
  return kept.length >= 20 ? kept : facts;
}

// Wrong answers should be believable: countries on the same continent, events from the same era.
function related(a, b, extraFacts) {
  const continent = otherFact(extraFacts, a, 'continent')?.objectId;
  if (continent) return otherFact(extraFacts, b, 'continent')?.objectId === continent;
  const [x, y] = [a, b].map((f) => Number(f.subject.match(/\b(1[89]|20)\d\d\b/)?.[0]));
  return Math.abs(x - y) <= 24;
}
const relatedFirst = (subject, pool, extraFacts) => [...pool.filter((f) => related(subject, f, extraFacts)), ...pool.filter((f) => !related(subject, f, extraFacts))];

function candidate(type, predicate, pool, extraFacts, rng) {
  const p = PREDICATES[predicate];
  const direction = rng() < 0.5 ? 'max' : 'min';
  if (p.kind === 'entity') {
    if (pool.length < (type === 'MULTIPLE_CHOICE' ? 4 : 2)) return null;
    if (type === 'MULTIPLE_CHOICE') {
      const [subject, ...rest] = pick(pool, pool.length, rng);
      const four = [subject];
      for (const f of relatedFirst(subject, rest, extraFacts)) {
        if (!four.some((g) => sameObject(f, g))) four.push(f);
        if (four.length === 4) break;
      }
      if (four.length < 4) return null;
      return { type, mode: 'entity-mc', predicate, factIds: [four[0].factId], optionOrder: pick(four, 4, rng).map((f) => f.factId) };
    }
    const [subject, ...rest] = pick(pool, pool.length, rng);
    const other = relatedFirst(subject, rest, extraFacts).find((f) => !sameObject(f, subject));
    if (!other) return null;
    return { type, mode: 'entity-claim', predicate, factIds: [subject.factId, (rng() < 0.5 ? subject : other).factId] };
  }
  // Time series are only compared within one year.
  let group = pool;
  if (p.timeSeries) {
    const years = Map.groupBy(pool, yearOf);
    group = pick([...years.values()], 1, rng)[0];
  }
  const size = { HIGHER_LOWER: 2, TRUE_FALSE: 2, MULTIPLE_CHOICE: 4, RANKING: 4, ESTIMATION: 1 }[type];
  if (group.length < size) return null; // e.g. a year with too few countries
  let chosen = pick(group, size, rng);
  if (size === 2 && rng() < 0.8) {
    // Mostly pairs worth thinking about: within 3x of each other (Panama and Costa Rica, not Panama and Russia).
    const v = chosen[0].numericalValue;
    const close = group.filter((f) => f !== chosen[0] && Math.max(v, f.numericalValue) <= 3 * Math.min(v, f.numericalValue));
    if (close.length) chosen = [chosen[0], ...pick(close, 1, rng)];
    if (rng() < 0.5) chosen.reverse();
  }
  chosen = chosen.map((f) => f.factId);
  const mode = type === 'ESTIMATION' ? 'value' : type === 'TRUE_FALSE' ? 'compare-claim' : 'compare';
  return { type, mode, predicate, factIds: chosen, ...(mode !== 'value' && { direction }) };
}

/**
 * @param facts verified facts of one (subjectType, predicate) bucket
 * @param extraFacts Map subjectKey -> other verified facts about that subject (for fun facts)
 * @param taken Set of fingerprints that already exist
 * @param keep built question -> false to skip it (it still counts as taken)
 */
export function planQuestions({ type, predicate, facts, extraFacts = new Map(), count, taken, rng = Math.random, keep = () => true }) {
  const byId = new Map(facts.map((f) => [f.factId, f]));
  for (const list of extraFacts.values()) for (const f of list) byId.set(f.factId, f);
  const pool = wellKnown(facts, extraFacts);
  const planned = [];
  for (let attempt = 0; planned.length < count && attempt < count * 15; attempt++) {
    const spec = candidate(type, predicate, pool, extraFacts, rng);
    if (!spec) continue;
    spec.variant = Math.floor(rng() * wordings(predicate));
    const fp = fingerprint(spec);
    if (taken.has(fp)) continue;
    const subjectKey = byId.get(spec.factIds[0]).subjectKey;
    const extra = (extraFacts.get(subjectKey) ?? []).filter((f) => f.predicate !== predicate);
    if (extra.length) spec.funFactId = pick(extra, 1, rng)[0].factId;
    try {
      const built = buildQuestion(spec, byId);
      taken.add(fp);
      if (!keep(built)) continue;
      planned.push({ spec, fingerprint: fp, built });
    } catch (err) {
      if (!(err instanceof QuestionError)) throw err; // too close / ambiguous: try another combination
    }
  }
  return planned;
}
