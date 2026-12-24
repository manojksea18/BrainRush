import { VerifiedFact } from '../models/VerifiedFact.js';
import { GeneratedQuestion } from '../models/GeneratedQuestion.js';
import { PREDICATES } from '../questions/build.js';
import { planQuestions, TYPES_BY_KIND } from '../questions/plan.js';
import { buildPuzzle, isTooBasic, NOT_TOO_BASIC, puzzleFingerprint, puzzleKinds, PUZZLE_CATEGORIES } from '../questions/puzzles.js';
import { QuestionError } from '../questions/build.js';
import { QUESTION_TYPES } from '../models/GeneratedQuestion.js';
import { wordQuestions } from '../questions/wording.js';
import { generationSettings } from '../questions/settings.js';
import { enqueue } from './runner.js';

const PENDING_OR_LIVE = ['GENERATED', 'VALIDATING', 'APPROVED'];

export async function generateQuestions(job, { rng = Math.random } = {}) {
  const settings = await generationSettings();
  const buckets = await VerifiedFact.aggregate([
    { $match: { verificationStatus: 'VERIFIED', predicate: { $in: Object.keys(PREDICATES) } } },
    { $group: { _id: { subjectType: '$subjectType', predicate: '$predicate' } } },
    { $sort: { _id: 1 } },
  ]);
  // Random order each run, so topics late in the list still get a share of a limited budget.
  for (let i = buckets.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [buckets[i], buckets[j]] = [buckets[j], buckets[i]]; }

  let budget = settings.maxPerRun;
  // Spread each run's budget over every (bucket, type) so no single topic eats it.
  const pairs = buckets.reduce((n, b) => n + TYPES_BY_KIND[PREDICATES[b._id.predicate].kind].length, 0);
  const perPair = Math.max(1, Math.ceil(settings.maxPerRun / pairs));
  const planned = [];
  for (const { _id: { subjectType, predicate } } of buckets) {
    if (budget <= 0) break;
    const facts = await VerifiedFact.find({ subjectType, predicate, verificationStatus: 'VERIFIED' }).lean();
    const extra = await VerifiedFact.find({ subjectKey: { $in: facts.map((f) => f.subjectKey) }, predicate: { $ne: predicate }, verificationStatus: 'VERIFIED' }).lean();
    const extraFacts = Map.groupBy(extra, (f) => f.subjectKey);

    for (const type of TYPES_BY_KIND[PREDICATES[predicate].kind]) {
      const have = await GeneratedQuestion.countDocuments({ subjectType, predicate, type, status: { $in: PENDING_OR_LIVE }, ...NOT_TOO_BASIC });
      const need = Math.min(settings.targetPerBucket - have, budget, perPair);
      if (need <= 0) continue;
      // Rejected questions keep their fingerprint so the same combination isn't retried.
      const taken = new Set(await GeneratedQuestion.distinct('activeFingerprint', { subjectType, predicate, type }));
      const batch = planQuestions({ type, predicate, facts, extraFacts, count: need, taken, rng, keep: (b) => !isTooBasic(b) });
      planned.push(...batch.map((b) => ({ ...b, fact: facts.find((f) => f.factId === b.spec.factIds[0]) })));
      budget -= batch.length;
    }
  }
  const puzzles = settings.puzzles ? await planPuzzles(settings, rng) : [];
  if (!planned.length && !puzzles.length) return { planned: 0, inserted: 0 };

  const { items: wording, usage } = planned.length ? await wordQuestions(planned, settings) : { items: [], usage: null };
  const docs = planned.map(({ spec, fingerprint, built, fact }, i) => ({
    type: spec.type,
    category: fact.category,
    subcategory: fact.subcategory,
    subjectType: fact.subjectType,
    predicate: spec.predicate,
    difficulty: built.difficulty,
    spec,
    options: built.options,
    answer: built.answer,
    unit: built.unit,
    factIds: [...new Set([...spec.factIds, ...(spec.optionOrder ?? []), ...(spec.funFactId ? [spec.funFactId] : [])])],
    factSnapshot: built.factSnapshot,
    fingerprint,
    activeFingerprint: fingerprint,
    ...wording[i],
  }));
  const refs = await VerifiedFact.find({ factId: { $in: [...new Set(docs.flatMap((d) => d.factIds))] } }, { factId: 1, sourceReferences: 1 }).lean();
  const refsById = new Map(refs.map((r) => [r.factId, r.sourceReferences]));
  for (const d of docs) {
    const r = d.factIds.flatMap((id) => refsById.get(id) ?? []);
    d.sourceUrls = [...new Set(r.map((x) => x.url))];
    d.attribution = [...new Set(r.map((x) => x.attribution))];
  }

  docs.push(...puzzles);

  let inserted = [];
  try {
    inserted = await GeneratedQuestion.insertMany(docs, { ordered: false });
  } catch (err) {
    if (err.code !== 11000 && !err.writeErrors) throw err;
    // Duplicates from a concurrent run are skipped; keep whatever this run did insert.
    inserted = await GeneratedQuestion.find({ activeFingerprint: { $in: docs.map((d) => d.fingerprint) }, status: 'GENERATED' }, { _id: 1 }).lean();
  }
  const ids = inserted.map((d) => String(d._id));
  for (let i = 0; i < ids.length; i += 50) {
    await enqueue('question-validation', { questionIds: ids.slice(i, i + 50) }, { jobId: `validate-${job.id}-${i / 50}` });
  }
  return { planned: planned.length + puzzles.length, inserted: ids.length, ai: usage };
}

// Computed puzzles cost nothing to make (no AI), so they have their own budget.
async function planPuzzles(settings, rng) {
  const docs = [];
  for (const category of PUZZLE_CATEGORIES) {
    for (const type of QUESTION_TYPES) {
      const have = await GeneratedQuestion.countDocuments({ subjectType: 'puzzle', category, type, status: { $in: PENDING_OR_LIVE }, ...NOT_TOO_BASIC });
      const need = Math.min(settings.targetPerBucket - have, Math.ceil(settings.maxPerRun / 4));
      if (need <= 0) continue;
      const taken = new Set(await GeneratedQuestion.distinct('fingerprint', { subjectType: 'puzzle', category, type }));
      // Fill the rarest pattern first, so no format is mostly one kind of puzzle. Used-up patterns drop out.
      const count = Object.fromEntries(puzzleKinds(category, type).map((k) => [k, { live: 0, misses: 0 }]));
      for (const { _id, n } of await GeneratedQuestion.aggregate([
        { $match: { subjectType: 'puzzle', category, type, status: { $in: PENDING_OR_LIVE } } }, { $group: { _id: '$predicate', n: { $sum: 1 } } },
      ])) if (count[_id]) count[_id].live = n;
      for (let made = 0; made < need; ) {
        const [kind, tally] = Object.entries(count).filter(([, c]) => c.misses < 30).sort((a, b) => a[1].live - b[1].live)[0] ?? [];
        if (!kind) break;
        tally.misses++;
        const spec = { type, mode: 'puzzle', category, kind, seed: Math.floor(rng() * 2 ** 31) };
        let built;
        try { built = buildPuzzle(spec); } catch (err) { if (err instanceof QuestionError) continue; throw err; }
        if (isTooBasic(built)) continue;
        const fingerprint = puzzleFingerprint(spec, built);
        if (taken.has(fingerprint)) continue;
        taken.add(fingerprint);
        made++;
        tally.live++;
        tally.misses = 0;
        docs.push({
          type, category, subjectType: 'puzzle', predicate: built.kind, difficulty: built.difficulty, spec,
          options: built.options, answer: built.answer, unit: built.unit, factIds: [], factSnapshot: [],
          fingerprint, activeFingerprint: fingerprint, sourceUrls: [], attribution: ['Puzzle computed by BrainRush'],
          prompt: built.prompt, explanation: built.explanation, funFact: null, wording: 'template',
        });
      }
    }
  }
  return docs;
}
