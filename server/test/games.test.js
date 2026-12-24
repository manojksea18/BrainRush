import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startDb } from './helpers/db.js';
import { capitals, districts, fact, rng } from './helpers/facts.js';
import { VerifiedFact } from '../src/models/VerifiedFact.js';
import { GeneratedQuestion } from '../src/models/GeneratedQuestion.js';
import { GameSession } from '../src/models/GameSession.js';
import { QuestionAttempt } from '../src/models/QuestionAttempt.js';
import { PlayerStats } from '../src/models/PlayerStats.js';
import { SystemSetting } from '../src/models/SystemSetting.js';
import { User } from '../src/models/User.js';
import { useInlineQueue } from '../src/jobs/inline.js';
import { generateQuestions } from '../src/jobs/question-generation.js';
import { createApp } from '../src/app.js';
import { spreadPick } from '../src/routes/games.js';

let stopDb, app;
beforeAll(async () => {
  stopDb = await startDb();
  app = createApp();
  // A game needs 10 questions: 8 shared districts plus 4 here give Estimation enough.
  const more = [['Jumla District', 2531], ['Rolpa District', 1879], ['Ilam District', 1703], ['Chitwan District', 2238]]
    .map(([n, v], i) => fact(`wd:Q${200 + i}`, n, 'nepal-district', 'area', v));
  await VerifiedFact.insertMany([...capitals, ...districts, ...more]);
  await SystemSetting.create({ key: 'questionGeneration', value: { targetPerBucket: 12, maxPerRun: 200, puzzles: false } });
  useInlineQueue();
  await generateQuestions({ id: 'seed', data: {} }, { rng: rng(1) });
});
afterAll(() => stopDb?.());
beforeEach(() => Promise.all([GameSession.deleteMany({}), QuestionAttempt.deleteMany({}), PlayerStats.deleteMany({}), User.deleteMany({})]));

// Fetching the game shows the current question and starts its timer.
const serve = (agent, id) => agent.get(`/api/games/${id}`);
const correctFor = async (sessionId, index) => {
  const s = await GameSession.findById(sessionId).lean();
  return (await GeneratedQuestion.findById(s.questionIds[index]).lean()).answer;
};

describe('game sessions', () => {
  it('lets a guest start a game without ever seeing answers', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/games').send({ mode: 'HIGHER_LOWER' });
    expect(res.status).toBe(201);
    expect(res.headers['set-cookie'].join()).toMatch(/br_guest=.+HttpOnly/);
    expect(res.body.session).toMatchObject({ mode: 'HIGHER_LOWER', index: 0, total: 10, status: 'active', question: null });
    const shown = await serve(agent, res.body.session.id);
    expect(shown.body.session.question.options).toHaveLength(2);
    expect(JSON.stringify(shown.body)).not.toMatch(/"answer"|explanation/);
  });

  it('starts the clock only when a question is shown, and hides the next one until asked', async () => {
    const agent = request.agent(app);
    const { body } = await agent.post('/api/games').send({ mode: 'TRUE_FALSE' });
    const id = body.session.id;
    expect((await agent.post(`/api/games/${id}/answers`).send({ index: 0, answer: true })).status).toBe(409);
    const first = await serve(agent, id);
    const again = await serve(agent, id);
    expect(again.body.session.servedAt).toBe(first.body.session.servedAt); // refreshing doesn't reset the timer
    const res = await agent.post(`/api/games/${id}/answers`).send({ index: 0, answer: true });
    expect(res.body.session.question).toBeNull();
    expect((await GameSession.findById(id)).servedAt).toBeNull();
  });

  it("hides a game from anyone who doesn't own it", async () => {
    const a = request.agent(app);
    const { body } = await a.post('/api/games').send({ mode: 'TRUE_FALSE' });
    const b = request.agent(app);
    await b.post('/api/games').send({ mode: 'TRUE_FALSE' });
    expect((await b.get(`/api/games/${body.session.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/games/${body.session.id}`)).status).toBe(404);
  });

  it('scores on the server and ignores client-sent scores', async () => {
    const agent = request.agent(app);
    const { body } = await agent.post('/api/games').send({ mode: 'MULTIPLE_CHOICE', category: 'nepal' });
    const id = body.session.id;
    await serve(agent, id);
    const res = await agent.post(`/api/games/${id}/answers`).send({ index: 0, answer: await correctFor(id, 0), points: 99999, correct: true });
    expect(res.status).toBe(200);
    expect(res.body.result.correct).toBe(true);
    expect(res.body.result.points.total).toBeLessThanOrEqual(300);
    expect(res.body.result.explanation).toBeTruthy();
    expect(res.body.session.index).toBe(1);
  });

  it('rejects replays and concurrent double submits', async () => {
    const agent = request.agent(app);
    const { body } = await agent.post('/api/games').send({ mode: 'HIGHER_LOWER' });
    const id = body.session.id;
    const answer = await correctFor(id, 0);
    await serve(agent, id);
    const [r1, r2] = await Promise.all([
      agent.post(`/api/games/${id}/answers`).send({ index: 0, answer }),
      agent.post(`/api/games/${id}/answers`).send({ index: 0, answer }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    expect((await agent.post(`/api/games/${id}/answers`).send({ index: 0, answer })).status).toBe(409);
    expect(await QuestionAttempt.countDocuments({ sessionId: id })).toBe(1);
    expect((await GameSession.findById(id)).answers).toHaveLength(1);
  });

  it('rejects malformed answers without using up the question', async () => {
    const agent = request.agent(app);
    const { body } = await agent.post('/api/games').send({ mode: 'RANKING' });
    const id = body.session.id;
    await serve(agent, id);
    for (const answer of [['a', 'a', 'b', 'c'], ['a', 'b'], 'a', ['a', 'b', 'c', 'z']]) {
      expect((await agent.post(`/api/games/${id}/answers`).send({ index: 0, answer })).status).toBe(400);
    }
    expect((await agent.get(`/api/games/${id}`)).body.session.index).toBe(0);
  });

  it('gives no points after the timer runs out', async () => {
    const agent = request.agent(app);
    const { body } = await agent.post('/api/games').send({ mode: 'TRUE_FALSE' });
    const id = body.session.id;
    await serve(agent, id);
    await GameSession.updateOne({ _id: id }, { servedAt: new Date(Date.now() - 60_000) });
    const res = await agent.post(`/api/games/${id}/answers`).send({ index: 0, answer: await correctFor(id, 0) });
    expect(res.body.result).toMatchObject({ correct: false, timedOut: true, points: { total: 0 } });
    expect(res.body.result.correctAnswer).toBe(await correctFor(id, 0));
  });

  it('starts a mixed game with every format allowed', async () => {
    const res = await request.agent(app).post('/api/games').send({ mode: 'MIXED' });
    expect(res.status).toBe(201);
    expect(res.body.session).toMatchObject({ mode: 'MIXED', modeName: 'Mixed Challenge', total: 10 });
    const s = await GameSession.findById(res.body.session.id).lean();
    const types = new Set((await GeneratedQuestion.find({ _id: { $in: s.questionIds } }).lean()).map((q) => q.type));
    expect(types.size).toBeGreaterThan(1);
  });

  it('fills a puzzle-only game with unseen questions, spread over the patterns', async () => {
    // 5 patterns, 4 questions each
    await GeneratedQuestion.collection.insertMany(Array.from({ length: 20 }, (_, i) => ({
      type: 'TRUE_FALSE', category: 'logical-iq', subjectType: 'puzzle', predicate: `kind${i % 5}`, difficulty: 'medium', factIds: [],
      status: 'APPROVED', text: `Puzzle ${i}`, answer: true, fingerprint: `cap-${i}`, activeFingerprint: `cap-${i}`,
    })));
    try {
      const agent = request.agent(app);
      const play = async () => {
        const res = await agent.post('/api/games').send({ mode: 'TRUE_FALSE', category: 'logical-iq' });
        expect(res.status).toBe(201);
        const { questionIds, guestId } = await GameSession.findById(res.body.session.id).lean();
        await QuestionAttempt.insertMany(questionIds.map((questionId) => ({ sessionId: res.body.session.id, guestId, questionId })));
        return GeneratedQuestion.find({ _id: { $in: questionIds } }).lean();
      };
      const [first, second] = [await play(), await play()];
      expect(new Set([...first, ...second].map((q) => String(q._id))).size).toBe(20); // nothing repeats while unseen ones are left
      for (const game of [first, second]) {
        expect([...Map.groupBy(game, (q) => q.predicate).values()].map((l) => l.length)).toEqual([2, 2, 2, 2, 2]);
      }
    } finally {
      await GeneratedQuestion.deleteMany({ fingerprint: /^cap-/ });
    }
  });

  it('explains when a selection has no questions', async () => {
    const res = await request.agent(app).post('/api/games').send({ mode: 'HIGHER_LOWER', category: 'space' });
    expect(res.status).toBe(409);
    expect((await request(app).post('/api/games').send({ mode: 'NOPE' })).status).toBe(400);
  });

  it('runs a full game for a player: results, XP, level, streak and stats', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ email: 'p@example.com', username: 'player1', password: 'player-pass-1' });
    const { body } = await agent.post('/api/games').send({ mode: 'ESTIMATION' });
    const id = body.session.id;
    expect((await agent.get(`/api/games/${id}/results`)).status).toBe(409);

    let last;
    for (let i = 0; i < body.session.total; i++) {
      const truth = await correctFor(id, i);
      const answer = i % 2 === 0 ? truth : truth * 3; // half right, half way off
      await serve(agent, id);
      last = await agent.post(`/api/games/${id}/answers`).send({ index: i, answer });
      expect(last.status).toBe(200);
    }
    expect(last.body.session.status).toBe('finished');
    expect(last.body.session.question).toBeNull();

    const { body: { results } } = await agent.get(`/api/games/${id}/results`);
    const n = body.session.total;
    expect(n).toBe(10);
    const half = Math.ceil(n / 2);
    expect(results).toMatchObject({ correct: half, incorrect: n - half, guest: false, personalBest: true });
    expect(results.review).toHaveLength(n);
    expect(results.review[0]).toMatchObject({ correct: true, correctAnswer: expect.any(Number) });
    expect(results.byCategory.nepal.answered).toBe(n);
    expect(results.xpEarned).toBe(Math.round(results.score / 10) + 20);

    const me = (await agent.get('/api/auth/me')).body.user;
    expect(me.xp).toBe(results.xpEarned);
    expect(me.streak.current).toBe(1);
    expect(me.level).toBeGreaterThanOrEqual(1);
    const stats = await PlayerStats.findOne({ userId: me.id }).lean();
    expect(stats.overall).toMatchObject({ games: 1, answered: n, correct: half, score: results.score, bestScore: results.score });
    expect(stats.domains.geography).toMatchObject({ games: 1, answered: n, correct: half });
    expect(stats.modes.ESTIMATION.bestScore).toBe(results.score);

    // A finished game takes no more answers.
    expect((await agent.post(`/api/games/${id}/answers`).send({ index: n, answer: 1 })).status).toBe(409);

    // The first game was all new; the small Estimation pool now has to repeat some, and says how many.
    expect(body.repeats).toBe(0);
    const again = await agent.post('/api/games').send({ mode: 'ESTIMATION' });
    expect(again.status).toBe(201);
    expect(again.body.repeats).toBeGreaterThan(0);
  });

  it('does not award XP to guests', async () => {
    const agent = request.agent(app);
    const { body } = await agent.post('/api/games').send({ mode: 'TRUE_FALSE' });
    for (let i = 0; i < body.session.total; i++) {
      await serve(agent, body.session.id);
      await agent.post(`/api/games/${body.session.id}/answers`).send({ index: i, answer: null });
    }
    const { body: { results } } = await agent.get(`/api/games/${body.session.id}/results`);
    expect(results).toMatchObject({ guest: true, xpEarned: 0, score: 0, correct: 0 });
    expect(await PlayerStats.countDocuments()).toBe(0);
  });

  it('serves modes with pool sizes', async () => {
    const { body } = await request(app).get('/api/games/modes');
    expect(body.modes.map((m) => m.id)).toEqual(['MIXED', 'HIGHER_LOWER', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'RANKING', 'ESTIMATION']);
    expect(body.pool.find((p) => p.type === 'RANKING' && p.category === 'nepal').count).toBeGreaterThan(0);
    // Easy questions are never served, so "easy" is neither listed nor accepted.
    expect(body.difficulties).not.toContain('easy');
    expect(body.pool.some((p) => p.difficulty === 'easy')).toBe(false);
    expect((await request(app).post('/api/games').send({ mode: 'MIXED', difficulty: 'easy' })).status).toBe(400);
  });
});

describe('spreadPick', () => {
  const q = (id, category, subjects = []) => ({ _id: id, category, factIds: subjects.map((s) => `${s}|area`) });
  const candidates = () => [
    q(1, 'maths'), q(2, 'maths'), q(3, 'maths'), q(4, 'maths'),
    q(5, 'geo', ['country:NPL']), q(6, 'geo', ['country:NPL', 'country:IND']), q(7, 'geo', ['country:JPN']),
    q(8, 'space', ['wd:Q2']),
  ];
  const cat = (id) => candidates()[id - 1].category;

  it('covers every category before repeating one, and never reuses a subject in a game', () => {
    const ids = spreadPick(candidates(), 6, [], new Set(), {}, rng(3)).picked.map((p) => p._id);
    expect(new Set(ids.slice(0, 3).map(cat))).toEqual(new Set(['maths', 'geo', 'space']));
    expect(ids).toContain(7);
    expect(ids).not.toContain(6); // shares Nepal with question 5
    expect(ids).toHaveLength(6);
  });

  it('skips subjects the player saw recently and categories weighted to zero', () => {
    const ids = spreadPick(candidates(), 8, [], new Set(['country:JPN']), { maths: 0 }, rng(3)).picked.map((p) => p._id);
    expect(ids.sort()).toEqual([5, 8]);
  });

  it('uses each question template at most once per game', () => {
    const t = (id, category, predicate) => ({ _id: id, category, predicate, factIds: [] });
    const pool = [t(1, 'sci', 'atomicNumber'), t(2, 'sci', 'atomicNumber'), t(3, 'geo', 'heritageCountry'), t(4, 'geo', 'heritageCountry'), t(5, 'geo', 'capital')];
    const picked = spreadPick(pool, 5, [], new Set(), {}, rng(2)).picked;
    expect(picked.map((p) => p.predicate).sort()).toEqual(['atomicNumber', 'capital', 'heritageCountry']);
  });

  it('puts at most 3 questions of one subject type (e.g. countries) in a game', () => {
    const c = (id, category) => ({ _id: id, category, subjectType: 'country', predicate: `p${id}`, factIds: [] });
    const pool = [c(1, 'pop'), c(2, 'health'), c(3, 'politics'), c(4, 'geo'), c(5, 'pop'), { _id: 6, category: 'space', subjectType: 'planet', predicate: 'orbit', factIds: [] }];
    const picked = spreadPick(pool, 6, [], new Set(), {}, rng(4)).picked;
    expect(picked.filter((p) => p.subjectType === 'country')).toHaveLength(3);
    expect(picked.map((p) => p._id)).toContain(6);
  });

  it('favours heavier categories over many games', () => {
    const firsts = Array.from({ length: 400 }, (_, i) => cat(spreadPick(candidates(), 1, [], new Set(), { maths: 1, geo: 9, space: 1 }, rng(i + 1)).picked[0]._id));
    expect(firsts.filter((c) => c === 'geo').length).toBeGreaterThan(250);
  });
});
