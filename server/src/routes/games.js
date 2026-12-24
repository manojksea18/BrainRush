import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import mongoose from 'mongoose';
import { GameSession } from '../models/GameSession.js';
import { GeneratedQuestion, QUESTION_TYPES } from '../models/GeneratedQuestion.js';
import { QuestionAttempt } from '../models/QuestionAttempt.js';
import { CATEGORIES, CATEGORY_NAME, CATEGORY_SLUGS } from '../categories.js';
import {
  AVALANCHE_MS, AVALANCHE_SLIP_MS, DARE_LOSS, DIFFICULTIES, GRACE_MS, MODES, QUESTIONS_PER_GAME, SESSION_MODES, UNLIMITED_LIVES,
  dailyNumber, today, yetiGap,
} from '../game/modes.js';
import { DailyChallenge } from '../models/DailyChallenge.js';
import { evaluate, points } from '../game/scoring.js';
import { finishGame } from '../game/finish.js';
import { validate } from '../middleware/validate.js';
import { config } from '../config.js';
import { questionMix } from '../questions/settings.js';
import { NOT_TOO_BASIC } from '../questions/puzzles.js';

const router = Router();
router.use(rateLimit({ windowMs: 15 * 60_000, limit: config.NODE_ENV === 'test' ? 10_000 : 600, standardHeaders: 'draft-7', legacyHeaders: false }));

const GUEST_COOKIE = 'br_guest';

// Logged-in players own sessions by user id; guests by an anonymous httpOnly cookie.
function owner(req, res, { create = false } = {}) {
  if (req.user) return { userId: req.user._id };
  let guestId = req.cookies?.[GUEST_COOKIE];
  if (!/^[0-9a-f-]{36}$/.test(guestId ?? '')) {
    if (!create) return null;
    guestId = randomUUID();
    res.cookie(GUEST_COOKIE, guestId, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: '/', maxAge: 365 * 864e5 });
  }
  return { guestId };
}

async function loadSession(req, res) {
  const who = owner(req, res);
  if (!who || !mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Game not found' }), null;
  const session = await GameSession.findOne({ _id: req.params.id, ...who });
  if (!session) return res.status(404).json({ error: 'Game not found' }), null;
  if (session.status === 'active' && session.expiresAt < new Date()) {
    session.status = 'abandoned';
    await session.save();
  }
  return session;
}

// Never includes the answer.
const publicQuestion = (q, index) => ({
  id: String(q._id), index, type: q.type, prompt: q.prompt, unit: q.unit ?? null,
  options: q.options.map(({ id, label }) => ({ id, label })),
  category: q.category, categoryName: CATEGORY_NAME[q.category], difficulty: q.difficulty, timeLimitSec: MODES[q.type].timeLimitSec,
});

// serve=true hands out the current question and starts its timer (once). Answer responses
// don't serve the next question, so its clock can't run while the player reads feedback.
async function view(session, { serve = false } = {}) {
  if (session.mode === 'DARE' && !session.stake) serve = false; // the dare comes before the question
  // Starting the timer and loading the question run in parallel: one database round trip instead of two.
  const questionId = serve && session.status === 'active' ? session.questionIds[session.currentIndex] : null;
  const loading = questionId ? GeneratedQuestion.findById(questionId).lean() : null;
  if (serve && session.status === 'active' && !session.servedAt) {
    session = (await GameSession.findOneAndUpdate(
      { _id: session._id, status: 'active', currentIndex: session.currentIndex, servedAt: null },
      { $set: { servedAt: new Date(), ...(session.mode === 'AVALANCHE' && !session.endsAt && { endsAt: new Date(Date.now() + AVALANCHE_MS) }) } },
      { returnDocument: 'after' }
    )) ?? (await GameSession.findById(session._id));
  }
  // A concurrent answer may have moved the game on meanwhile: only show the question if it is still current.
  const fetched = await loading;
  const q = fetched && session.status === 'active' && String(session.questionIds[session.currentIndex]) === String(questionId) ? fetched
    : serve && session.status === 'active' ? await GeneratedQuestion.findById(session.questionIds[session.currentIndex]).lean() : null;
  // What a dare is about: enough to judge the risk, never the question itself.
  const upNext = session.mode === 'DARE' && session.status === 'active' && !session.stake
    ? await GeneratedQuestion.findById(session.questionIds[session.currentIndex], { _id: 0, category: 1, difficulty: 1, type: 1 }).lean() : null;
  return {
    id: String(session._id), mode: session.mode, modeName: SESSION_MODES[session.mode].name,
    endless: Boolean(SESSION_MODES[session.mode].endless), upNext: upNext && { ...upNext, categoryName: CATEGORY_NAME[upNext.category] }, stake: session.stake ?? null, endsAt: session.endsAt ?? null,
    category: session.category ?? null, difficulty: session.difficulty ?? null,
    total: session.questionIds.length, index: session.currentIndex, score: session.score, streak: session.streak,
    status: session.status, question: q ? publicQuestion(q, session.currentIndex) : null, ...extras(session),
    servedAt: session.servedAt, serverNow: new Date(),
  };
}

const livesLeft = (s) => (s.mode === 'UNLIMITED' ? UNLIMITED_LIVES - s.answers.filter((a) => !a.correct).length : null);
const extras = (s) => ({
  dailyDate: s.dailyDate ?? null, practiceDate: s.practiceDate ?? null,
  dailyNumber: dailyNumber(s.dailyDate ?? s.practiceDate), lives: livesLeft(s),
  yetiGap: s.mode === 'YETI' ? yetiGap(s.answers) : null,
});

// shortcut: candidates are a random 2000 of the pool; raise or page if one selection outgrows that.
const sampleOf = (match, avoid) => GeneratedQuestion.aggregate([
  { $match: { ...match, ...NOT_TOO_BASIC, _id: { $nin: avoid } } }, { $sample: { size: 2000 } }, { $project: { category: 1, factIds: 1, predicate: 1, subjectType: 1 } },
]);

// factId is "<subjectKey>|<predicate>": two questions about Nepal, or one fact asked two ways, share a subject.
const subjectsOf = (q) => (q.factIds ?? []).map((f) => f.split('|')[0]);

// Categories take turns in a weighted random order (Efraimidis–Spirakis: key = u^(1/weight)), so heavier
// categories come up more often but every game spreads across fields; no two picks share a subject,
// no template (predicate, e.g. "atomic number") is used twice in one game, and at most SAME_KIND_PER_GAME
// questions share a subject type (so a game is not mostly "rank these countries by …").
// relaxed drops the last two rules, for when a selection has too little variety: least-used templates come first.
const SAME_KIND_PER_GAME = 3;
export function spreadPick(candidates, size, picked = [], usedSubjects = new Set(), weights = {}, rng = Math.random, relaxed = false) {
  const order = [...Map.groupBy(candidates, (q) => q.category)]
    .map(([category, list]) => ({ list, weight: weights[category] ?? 1 }))
    .filter((g) => g.weight > 0)
    .map((g) => ({ ...g, key: rng() ** (1 / g.weight) }))
    .sort((a, b) => b.key - a.key);
  const uses = (q) => picked.filter((p) => p.predicate && p.predicate === q.predicate).length;
  const newSubject = (q) => !subjectsOf(q).some((s) => usedSubjects.has(s));
  const fresh = (q) => newSubject(q) && !uses(q)
    && (!q.subjectType || picked.filter((p) => p.subjectType === q.subjectType).length < SAME_KIND_PER_GAME);
  for (let progress = true; picked.length < size && progress; ) {
    progress = false;
    for (const { list } of order) {
      if (picked.length >= size) break;
      const i = relaxed
        ? list.reduce((best, q, j) => (newSubject(q) && (best < 0 || uses(q) < uses(list[best])) ? j : best), -1)
        : list.findIndex(fresh);
      if (i < 0) continue;
      const [q] = list.splice(i, 1);
      subjectsOf(q).forEach((s) => usedSubjects.add(s));
      picked.push(q);
      progress = true;
    }
  }
  return { picked, usedSubjects };
}

// Unanswered questions first; subjects from the player's recent answers wait a while before coming back.
async function pickQuestions(who, match, size, exclude = []) {
  const [seen, recent, weights] = await Promise.all([
    who ? QuestionAttempt.distinct('questionId', who) : [],
    who ? QuestionAttempt.find(who, { questionId: 1 }).sort({ createdAt: -1 }).limit(50).lean() : [],
    questionMix(),
  ]);
  const recentQuestions = await GeneratedQuestion.find({ _id: { $in: recent.map((a) => a.questionId) } }, { factIds: 1 }).lean();
  const unseen = await sampleOf(match, [...exclude, ...seen]);
  const { picked, usedSubjects } = spreadPick(unseen, size, [], new Set(recentQuestions.flatMap(subjectsOf)), weights);
  // Too little variety (e.g. a puzzle-only category): more of the same kind beats questions already answered.
  if (picked.length < size) spreadPick(unseen.filter((q) => !picked.includes(q)), size, picked, usedSubjects, weights, Math.random, true);
  if (picked.length < size) {
    // Pool exhausted for this player: repeat older questions rather than end the game short,
    // and as a last resort allow a shared fact (tiny categories have few distinct facts).
    const rest = await sampleOf(match, [...exclude, ...picked.map((p) => p._id)]);
    spreadPick(rest, size, picked, usedSubjects, weights, Math.random, true);
    picked.push(...rest.filter((q) => !picked.includes(q)).slice(0, size - picked.length));
  }
  const seenIds = new Set(seen.map(String));
  return { ids: picked.map((p) => p._id), repeats: picked.filter((p) => seenIds.has(String(p._id))).length };
}

// Easy questions are never served, so "easy" is not offered as a choice.
const PLAYABLE_DIFFICULTIES = DIFFICULTIES.filter((d) => d !== 'easy');

// shortcut: 60 s in-process cache of pool sizes; move to Redis if the API runs on several instances.
let poolCache = { at: 0, data: null };
router.get('/modes', async (_req, res) => {
  if (Date.now() - poolCache.at > 60_000) {
    const rows = await GeneratedQuestion.aggregate([
      { $match: { status: 'APPROVED', ...NOT_TOO_BASIC } },
      { $group: { _id: { type: '$type', category: '$category', difficulty: '$difficulty' }, n: { $sum: 1 } } },
    ]);
    poolCache = { at: Date.now(), data: rows.map(({ _id, n }) => ({ ..._id, count: n })) };
  }
  res.json({
    modes: [{ id: 'MIXED', name: SESSION_MODES.MIXED.name, timeLimitSec: null }, ...Object.entries(MODES).map(([id, m]) => ({ id, ...m }))],
    categories: CATEGORIES,
    difficulties: PLAYABLE_DIFFICULTIES,
    pool: poolCache.data,
    questionsPerGame: QUESTIONS_PER_GAME,
  });
});

const matchFor = ({ mode, category, difficulty }) => {
  const type = MODES[mode] ? mode : SESSION_MODES[mode].types && { $in: SESSION_MODES[mode].types }; // undefined = every type
  return { status: 'APPROVED', ...(type && { type }), ...(category && { category }), ...(difficulty && { difficulty }) };
};

const startSchema = z.object({
  mode: z.enum([...QUESTION_TYPES, 'MIXED', 'UNLIMITED', 'YETI', 'DARE', 'AVALANCHE']),
  category: z.string().refine((c) => CATEGORY_SLUGS.has(c), 'Unknown category').optional(),
  difficulty: z.enum(PLAYABLE_DIFFICULTIES).optional(),
});

router.post('/', validate(startSchema), async (req, res) => {
  const who = owner(req, res, { create: true });
  const { mode, category, difficulty } = req.body;
  const { ids: picked, repeats } = await pickQuestions(who, matchFor(req.body), QUESTIONS_PER_GAME);
  if (picked.length < QUESTIONS_PER_GAME) return res.status(409).json({ error: `This selection has fewer than ${QUESTIONS_PER_GAME} questions. Try another category or difficulty.` });

  const session = await GameSession.create({ ...who, mode, category, difficulty, questionIds: picked, servedAt: null });
  res.status(201).json({ session: await view(session), repeats }); // repeats > 0: player has seen every fresh question here
});

// Same questions for everyone today: 2 per type, picked once when first requested.
async function dailyChallenge(date) {
  const existing = await DailyChallenge.findOne({ date }).lean();
  if (existing) return existing;
  const picks = [];
  const [weights, used] = [await questionMix(), new Set()];
  for (const type of Object.keys(MODES)) {
    const pool = await sampleOf({ status: 'APPROVED', type }, []);
    const got = spreadPick(pool, 2, [], used, weights).picked;
    picks.push(...got, ...pool.filter((q) => !got.includes(q)).slice(0, 2 - got.length)); // tiny pools: allow a shared subject
  }
  if (picks.length < 3) return null;
  // Upsert so two first requests at once agree on one set.
  return DailyChallenge.findOneAndUpdate(
    { date },
    { $setOnInsert: { date, questionIds: picks.map((p) => p._id) } },
    { upsert: true, returnDocument: 'after' }
  ).lean();
}

router.get('/daily/today', async (req, res) => {
  const date = today();
  const challenge = await dailyChallenge(date);
  const who = owner(req, res);
  const mine = who ? await GameSession.findOne({ dailyDate: date, ...who }, { status: 1, score: 1 }).lean() : null;
  const [players, [playing]] = await Promise.all([
    GameSession.countDocuments({ dailyDate: date, status: 'finished' }),
    // Distinct players (accounts or guests) who started any game today.
    GameSession.aggregate([
      { $match: { startedAt: { $gte: new Date(`${date}T00:00:00Z`) } } },
      { $group: { _id: { $ifNull: ['$userId', '$guestId'] } } },
      { $count: 'n' },
    ]),
  ]);
  res.json({
    date, number: dailyNumber(date), playingToday: playing?.n ?? 0, available: Boolean(challenge), questions: challenge?.questionIds.length ?? 0, players,
    mySession: mine && { id: String(mine._id), status: mine.status, score: mine.score },
  });
});

router.post('/daily', async (req, res) => {
  const who = owner(req, res, { create: true });
  const date = today();
  const existing = await GameSession.findOne({ dailyDate: date, ...who });
  if (existing) return res.json({ session: await view(existing) }); // one attempt per day: resume it
  const challenge = await dailyChallenge(date);
  if (!challenge) return res.status(409).json({ error: "Today's challenge isn't ready yet." });
  try {
    const session = await GameSession.create({ ...who, mode: 'DAILY', dailyDate: date, questionIds: challenge.questionIds, servedAt: null });
    res.status(201).json({ session: await view(session) });
  } catch (err) {
    if (err.code !== 11000) throw err;
    res.json({ session: await view(await GameSession.findOne({ dailyDate: date, ...who })) });
  }
});

// Past dailies, newest first, with the caller's ranked score if they played that day.
router.get('/daily/archive', async (req, res) => {
  const challenges = await DailyChallenge.find({ date: { $lt: today() } }, { date: 1 }).sort({ date: -1 }).limit(90).lean();
  const who = owner(req, res);
  const mine = who
    ? new Map((await GameSession.find({ ...who, dailyDate: { $in: challenges.map((c) => c.date) }, status: 'finished' }, { dailyDate: 1, score: 1 }).lean()).map((s) => [s.dailyDate, s.score]))
    : new Map();
  res.json({ days: challenges.map((c) => ({ date: c.date, number: dailyNumber(c.date), myScore: mine.get(c.date) ?? null })) });
});

// Practice replay of a past daily: same questions, unlimited tries, no XP, stats or ranking.
router.post('/daily/:date/practice', async (req, res) => {
  const date = String(req.params.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date >= today()) return res.status(400).json({ error: 'Pick a past daily challenge' });
  const challenge = await DailyChallenge.findOne({ date }).lean();
  if (!challenge) return res.status(404).json({ error: 'No challenge on that day' });
  const session = await GameSession.create({ ...owner(req, res, { create: true }), mode: 'DAILY', practiceDate: date, questionIds: challenge.questionIds, servedAt: null });
  res.status(201).json({ session: await view(session) });
});

router.get('/:id', async (req, res) => {
  const session = await loadSession(req, res);
  if (session) res.json({ session: await view(session, { serve: true }) });
});

// Triple Dare: choose the stake for the current question before seeing it.
router.post('/:id/dare', validate(z.object({ index: z.number().int().min(0), stake: z.union([z.literal(1), z.literal(2), z.literal(3)]) })), async (req, res) => {
  const session = await loadSession(req, res);
  if (!session) return;
  const { index, stake } = req.body;
  const updated = await GameSession.findOneAndUpdate(
    { _id: session._id, mode: 'DARE', status: 'active', currentIndex: index, stake: null },
    { $set: { stake } },
    { returnDocument: 'after' }
  );
  if (!updated) return res.status(409).json({ error: 'That dare is already set' });
  res.json({ session: await view(updated, { serve: true }) });
});

function parseAnswer(q, answer) {
  if (answer === null) return { ok: true, value: null }; // timer ran out / skipped
  const ids = q.options.map((o) => o.id);
  switch (q.type) {
    case 'MULTIPLE_CHOICE':
    case 'HIGHER_LOWER':
      return { ok: ids.includes(answer), value: answer };
    case 'TRUE_FALSE':
      return { ok: typeof answer === 'boolean', value: answer };
    case 'RANKING':
      return { ok: Array.isArray(answer) && answer.length === ids.length && new Set(answer).size === ids.length && answer.every((a) => ids.includes(a)), value: answer };
    case 'ESTIMATION':
      return { ok: typeof answer === 'number' && Number.isFinite(answer) && answer > 0 && answer < 1e13, value: answer };
    default:
      return { ok: false };
  }
}

const finish = async (session, now) =>
  finishGame(session, await GeneratedQuestion.find({ _id: { $in: session.questionIds } }, { category: 1 }).lean(), now);

const answerSchema = z.object({ index: z.number().int().min(0), answer: z.unknown() });

router.post('/:id/answers', validate(answerSchema), async (req, res) => {
  const session = await loadSession(req, res);
  if (!session) return;
  if (session.status !== 'active') return res.status(409).json({ error: `Game is ${session.status}` });
  const idx = req.body.index;
  if (idx !== session.currentIndex) return res.status(409).json({ error: 'That question was already answered' });
  if (!session.servedAt) return res.status(409).json({ error: 'Fetch the question before answering it' });

  const q = await GeneratedQuestion.findById(session.questionIds[idx]).lean();
  const parsed = parseAnswer(q, req.body.answer ?? null);
  if (!parsed.ok) return res.status(400).json({ error: 'Invalid answer for this question type' });

  const now = new Date();
  if (session.mode === 'AVALANCHE' && (now - session.endsAt > GRACE_MS || (parsed.value === null && now >= session.endsAt))) {
    // The minute is up: the question on screen doesn't count.
    const ended = await GameSession.findOneAndUpdate(
      { _id: session._id, status: 'active', currentIndex: idx },
      { $set: { status: 'finished', finishedAt: now, servedAt: null } },
      { returnDocument: 'after' }
    );
    if (!ended) return res.status(409).json({ error: 'That question was already answered' });
    return res.json({ result: null, session: await view(await finish(ended, now)) });
  }
  const timeLimitSec = MODES[q.type].timeLimitSec;
  const elapsedMs = now - session.servedAt;
  const timedOut = parsed.value === null || elapsedMs > timeLimitSec * 1000 + GRACE_MS;
  const ev = timedOut ? { correct: false, accuracy: 0 } : evaluate(q, parsed.value);
  const streak = ev.correct ? session.streak + 1 : 0;
  const pts = points({ difficulty: q.difficulty, accuracy: ev.accuracy, elapsedMs, timeLimitSec, streak, multiplier: SESSION_MODES[session.mode].multiplier });
  if (session.mode === 'DARE' && session.stake > 1) {
    pts.total = ev.correct ? pts.total * session.stake : Math.max(-session.score, pts.total - DARE_LOSS * (session.stake - 1)); // score never drops below 0
  }
  const answered = { questionId: q._id, answer: parsed.value, correct: ev.correct, accuracy: ev.accuracy, timedOut, elapsedMs, points: pts, ...(session.stake && { stake: session.stake }) };
  let last = idx === session.questionIds.length - 1;
  let refill = [];
  const { endless } = SESSION_MODES[session.mode];
  if (endless) {
    const answers = [...session.answers, answered];
    last = (session.mode === 'UNLIMITED' && answers.filter((a) => !a.correct).length >= UNLIMITED_LIVES) || (session.mode === 'YETI' && yetiGap(answers) === 0);
    if (!last && idx === session.questionIds.length - 1) {
      refill = (await pickQuestions(owner(req, res), matchFor(session), QUESTIONS_PER_GAME, session.questionIds)).ids;
      last = refill.length === 0; // pool exhausted: the run ends
    }
  }

  // Conditional on currentIndex: a concurrent or replayed submit for the same question matches nothing.
  let updated = await GameSession.findOneAndUpdate(
    { _id: session._id, status: 'active', currentIndex: idx },
    {
      $push: {
        answers: answered,
        ...(refill.length && { questionIds: { $each: refill } }),
      },
      $inc: { currentIndex: 1, score: pts.total },
      $set: {
        streak, servedAt: null, stake: null, ...(last && { status: 'finished', finishedAt: now }),
        ...(endless && { expiresAt: new Date(now.getTime() + 3600_000) }), // long runs stay alive while played
        ...(session.mode === 'AVALANCHE' && !ev.correct && { endsAt: new Date(session.endsAt - AVALANCHE_SLIP_MS) }),
      },
      $max: { bestStreak: streak },
    },
    { returnDocument: 'after' }
  );
  if (!updated) return res.status(409).json({ error: 'That question was already answered' });

  await QuestionAttempt.create({
    sessionId: session._id, userId: session.userId, guestId: session.guestId, questionId: q._id, type: q.type,
    category: q.category, difficulty: q.difficulty, correct: ev.correct, accuracy: ev.accuracy, points: pts.total, elapsedMs, timedOut,
  });

  if (last) updated = await finish(updated, now);

  res.json({
    result: {
      correct: ev.correct, accuracy: ev.accuracy, timedOut, points: pts,
      yourAnswer: parsed.value, correctAnswer: q.answer, unit: q.unit ?? null,
      explanation: q.explanation, funFact: q.funFact ?? null, sourceUrls: q.sourceUrls, attribution: q.attribution,
    },
    session: await view(updated, { serve: session.mode === 'AVALANCHE' }), // the avalanche doesn't wait: the next question comes straight away
  });
});

router.get('/:id/results', async (req, res) => {
  const session = await loadSession(req, res);
  if (!session) return;
  if (session.status !== 'finished') return res.status(409).json({ error: 'Game is not finished' });
  const questions = new Map((await GeneratedQuestion.find({ _id: { $in: session.questionIds } }).lean()).map((q) => [String(q._id), q]));

  const breakdown = (key) => {
    const out = {};
    for (const a of session.answers) {
      const k = questions.get(String(a.questionId))?.[key] ?? 'unknown';
      out[k] ??= { answered: 0, correct: 0, points: 0 };
      out[k].answered++;
      out[k].correct += a.correct ? 1 : 0;
      out[k].points += a.points.total;
    }
    return out;
  };
  const correct = session.answers.filter((a) => a.correct).length;
  res.json({
    results: {
      id: String(session._id), mode: session.mode, modeName: SESSION_MODES[session.mode].name,
      score: session.score, correct, incorrect: session.answers.length - correct,
      accuracy: session.answers.length ? correct / session.answers.length : 0,
      timeTakenMs: session.finishedAt - session.startedAt, bestStreak: session.bestStreak,
      xpEarned: session.xpEarned, personalBest: session.personalBest, guest: !session.userId,
      newAchievements: session.newAchievements ?? [], ...extras(session),
      byDifficulty: breakdown('difficulty'), byCategory: breakdown('category'),
      review: session.answers.map((a) => {
        const q = questions.get(String(a.questionId));
        return {
          prompt: q.prompt, type: q.type, options: q.options.map(({ id, label }) => ({ id, label })), unit: q.unit ?? null,
          yourAnswer: a.answer, correctAnswer: q.answer, correct: a.correct, accuracy: a.accuracy, timedOut: a.timedOut,
          points: a.points.total, explanation: q.explanation, funFact: q.funFact ?? null, attribution: q.attribution,
        };
      }),
    },
  });
});

export default router;
