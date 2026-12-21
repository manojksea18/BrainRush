// Deterministic fact verification. No AI is involved in deciding whether a fact is true.

export const POLICIES = {
  // Population changes yearly: compare only observations for the same year.
  population: { kind: 'number', unit: 'count', tolerance: 0.03, timeSeries: true, maxAgeYears: 6, positive: true, minSources: { country: 2 } },
  area: { kind: 'number', unit: 'km2', tolerance: 0.05, positive: true, minSources: { country: 2 } },
  elevation: { kind: 'number', unit: 'm', tolerance: 0.005, positive: true },
  height: { kind: 'number', unit: 'm', tolerance: 0.02, positive: true },
  length: { kind: 'number', unit: 'km', tolerance: 0.03, positive: true },
  orbitalPeriod: { kind: 'number', unit: 'd', tolerance: 0.01, positive: true },
  atomicNumber: { kind: 'number', unit: 'count', tolerance: 0, positive: true },
  // NASA Exoplanet Archive: one official source.
  yearLength: { kind: 'number', unit: 'd', tolerance: 0.01, positive: true },
  distanceFromEarth: { kind: 'number', unit: 'ly', tolerance: 0.02, positive: true },
  planetRadius: { kind: 'number', unit: 'earthRadii', tolerance: 0.05, positive: true },
  capital: { kind: 'entity', unit: null },
  currency: { kind: 'entity', unit: null },
  locatedIn: { kind: 'entity', unit: null },
  redListStatus: { kind: 'entity', unit: null },
  ...Object.fromEntries(['winner', 'hostCity', 'sport', 'developer', 'author', 'director', 'headquarters',
    'highestPoint', 'continent', 'partOfConflict', 'symbol', 'meaning'].map((p) => [p, { kind: 'entity', unit: null }])),
  // World Bank yearly indicators: one official source, compared only within a year.
  lifeExpectancy: { kind: 'number', unit: 'years', tolerance: 0.01, timeSeries: true, maxAgeYears: 6, positive: true },
  infantMortality: { kind: 'number', unit: 'per1000', tolerance: 0.02, timeSeries: true, maxAgeYears: 6, positive: true },
  fertilityRate: { kind: 'number', unit: 'births', tolerance: 0.02, timeSeries: true, maxAgeYears: 6, positive: true },
  urbanShare: { kind: 'number', unit: 'pct', tolerance: 0.01, timeSeries: true, maxAgeYears: 6, positive: true },
  populationDensity: { kind: 'number', unit: 'perkm2', tolerance: 0.02, timeSeries: true, maxAgeYears: 6, positive: true },
  womenInParliament: { kind: 'number', unit: 'pct', tolerance: 0.01, timeSeries: true, maxAgeYears: 4, positive: true },
};

const RANK = { official: 3, high: 2, medium: 1, low: 0 };
const BASE_CONFIDENCE = { official: 0.9, high: 0.8, medium: 0.6, low: 0.4 };
const TRUSTED = RANK.high; // a single source must be at least this reliable

const time = (o) => (o.observedAt ? new Date(o.observedAt).getTime() : 0);

/**
 * @param observations [{ sourceId, reliability, value, valueLabel, unit, observedAt }]
 *   one per current source observation for a single (subject, predicate).
 * @returns { status, value?, valueLabel?, unit?, observedAt?, period?, confidence?, observations, reasons }
 */
export function verifyObservations(predicate, subjectType, observations, now = new Date()) {
  const policy = POLICIES[predicate];
  if (!policy) return { status: 'UNVERIFIED', observations, reasons: [`No verification policy for "${predicate}"`] };

  const reasons = [];
  const minSources = policy.minSources?.[subjectType] ?? 1;
  const same = (a, b) =>
    policy.kind === 'number' ? Math.abs(a - b) <= policy.tolerance * Math.max(Math.abs(a), Math.abs(b)) : a === b;

  const groups = new Map();
  for (const o of observations) {
    if (o.unit !== policy.unit) { reasons.push(`${o.sourceId}: unit ${o.unit} does not match ${policy.unit}`); continue; }
    if (policy.kind === 'number' && (typeof o.value !== 'number' || !Number.isFinite(o.value))) { reasons.push(`${o.sourceId}: non-numeric value`); continue; }
    if (policy.positive && !(o.value > 0)) { reasons.push(`${o.sourceId}: implausible value ${o.value}`); continue; }
    const period = policy.timeSeries ? (o.observedAt ? new Date(o.observedAt).getUTCFullYear() : null) : 'static';
    if (period === null) { reasons.push(`${o.sourceId}: time-dependent value has no date`); continue; }
    if (!groups.has(period)) groups.set(period, []);
    groups.get(period).push(o);
  }

  let ambiguous = false;
  const periods = [...groups.keys()].sort((a, b) => (a === 'static' ? 0 : b - a)); // newest first

  for (const period of periods) {
    const bySource = Map.groupBy(groups.get(period), (o) => o.sourceId);
    const picks = [];
    for (const [sourceId, obs] of bySource) {
      // For static facts, a strictly newer statement supersedes older ones.
      const latest = Math.max(...obs.map(time));
      const current = policy.timeSeries ? obs : obs.filter((o) => time(o) === latest);
      // The same value stated twice (e.g. in days and in seconds) is not a disagreement.
      const distinct = current.filter((o, i) => !current.slice(0, i).some((p) => same(p.value, o.value)));
      if (distinct.length > 1) {
        ambiguous = true;
        reasons.push(`${sourceId}: ${distinct.length} different values (${distinct.map((o) => o.valueLabel ?? o.value).join(', ')})${period === 'static' ? '' : ` for ${period}`}`);
        continue;
      }
      picks.push(distinct[0]);
    }
    if (!picks.length) continue;

    for (let i = 0; i < picks.length; i++) {
      for (let j = i + 1; j < picks.length; j++) {
        if (!same(picks[i].value, picks[j].value)) {
          reasons.push(`Sources disagree${period === 'static' ? '' : ` for ${period}`}: ${picks.map((o) => `${o.sourceId}=${o.valueLabel ?? o.value}`).join(', ')}`);
          return { status: 'CONFLICTING', period, observations: picks, reasons };
        }
      }
    }

    const best = [...picks].sort((a, b) => RANK[b.reliability] - RANK[a.reliability] || time(b) - time(a))[0];
    if (picks.length < minSources || RANK[best.reliability] < TRUSTED) {
      reasons.push(`${period === 'static' ? '' : `${period}: `}${picks.length} trusted source(s), ${minSources} required`);
      continue;
    }

    const result = {
      status: 'VERIFIED',
      value: best.value,
      valueLabel: best.valueLabel,
      unit: policy.unit,
      observedAt: best.observedAt ?? null,
      period,
      confidence: Math.min(1, BASE_CONFIDENCE[best.reliability] + 0.05 * (picks.length - 1)),
      validUntil: policy.timeSeries ? new Date(Date.UTC(period + policy.maxAgeYears + 1, 0, 1)) : null,
      observations: picks,
      reasons,
    };
    if (result.validUntil && result.validUntil <= now) {
      result.status = 'OUTDATED';
      reasons.push(`Newest corroborated value is from ${period}, older than ${policy.maxAgeYears} years`);
    }
    return result;
  }

  return { status: ambiguous ? 'AMBIGUOUS' : 'UNVERIFIED', observations, reasons };
}
