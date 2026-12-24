// Picks verified facts for new questions. Wording comes later; answers come from buildQuestion.
import { buildQuestion, fingerprint, PREDICATES, QuestionError, yearOf } from './build.js';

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

function candidate(type, predicate, pool, rng) {
  const p = PREDICATES[predicate];
  const direction = rng() < 0.5 ? 'max' : 'min';
  if (p.kind === 'entity') {
    if (pool.length < (type === 'MULTIPLE_CHOICE' ? 4 : 2)) return null;
    if (type === 'MULTIPLE_CHOICE') {
      const four = [];
      for (const f of pick(pool, pool.length, rng)) {
        if (!four.some((g) => g.objectId === f.objectId)) four.push(f);
        if (four.length === 4) break;
      }
      if (four.length < 4) return null;
      return { type, mode: 'entity-mc', predicate, factIds: [four[0].factId], optionOrder: pick(four, 4, rng).map((f) => f.factId) };
    }
    const [subject, other] = pick(pool, 2, rng);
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
  const chosen = pick(group, size, rng).map((f) => f.factId);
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
  const planned = [];
  for (let attempt = 0; planned.length < count && attempt < count * 15; attempt++) {
    const spec = candidate(type, predicate, facts, rng);
    if (!spec) continue;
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
