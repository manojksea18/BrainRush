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
import { DailyChallenge } from '../src/models/DailyChallenge.js';
import { Achievement, UserAchievement } from '../src/models/Achievement.js';
import { User } from '../src/models/User.js';
import { useInlineQueue } from '../src/jobs/inline.js';
import { generateQuestions } from '../src/jobs/question-generation.js';
import { syncAchievements } from '../src/game/achievements.js';
import { yetiGap } from '../src/game/modes.js';
import { clearLeaderboardCache } from '../src/routes/leaderboards.js';
import { createApp } from '../src/app.js';

let stopDb, app;
beforeAll(async () => {
  stopDb = await startDb();
  app = createApp();
  // Extra districts so quick modes (Avalanche: true/false + higher/lower) still have 10 non-easy questions.
  const more = [['Jumla District', 2531], ['Rolpa District', 1879], ['Ilam District', 1703], ['Chitwan District', 2238]]
    .map(([n, v], i) => fact(`wd:Q${200 + i}`, n, 'nepal-district', 'area', v));
  await VerifiedFact.insertMany([...capitals, ...districts, ...more]);
  await SystemSetting.create({ key: 'questionGeneration', value: { targetPerBucket: 12, maxPerRun: 200, puzzles: false } });
  useInlineQueue();
  await generateQuestions({ id: 'seed', data: {} }, { rng: rng(1) });
});
afterAll(() => stopDb?.());
beforeEach(async () => {
  await Promise.all([GameSession, QuestionAttempt, PlayerStats, User, DailyChallenge, UserAchievement, Achievement].map((M) => M.deleteMany({})));
  await syncAchievements();
  clearLeaderboardCache();
});

let n = 0;
async function player(name = `player${++n}`) {
  const agent = request.agent(app);
  const r = await agent.post('/api/auth/register').send({ email: `${name}@example.com`, username: name, password: 'password-123' });
  expect(r.status).toBe(201);
  return agent;
}

// Plays a whole game; `right(i)` decides which answers are correct.
async function play(agent, start, right = () => true) {
  const { body } = await start(agent);
  const id = body.session.id;
  const s = await GameSession.findById(id).lean();
  for (let i = 0; i < s.questionIds.length; i++) {
    const q = await GeneratedQuestion.findById(s.questionIds[i]).lean();
    const wrong = typeof q.answer === 'boolean' ? !q.answer
      : typeof q.answer === 'number' ? q.answer * 5
      : Array.isArray(q.answer) ? [...q.answer].reverse()
      : q.options.find((o) => o.id !== q.answer).id;
    await agent.get(`/api/games/${id}`);
    const r = await agent.post(`/api/games/${id}/answers`).send({ index: i, answer: right(i) ? q.answer : wrong });
    expect(r.status).toBe(200);
  }
  return (await agent.get(`/api/games/${id}/results`)).body.results;
}
const mode = (m) => (agent) => agent.post('/api/games').send({ mode: m });
const daily = (agent) => agent.post('/api/games/daily');

describe('achievements', () => {
  it('unlocks on finish, adds XP once, and never repeats', async () => {
    const agent = await player();
    const first = await play(agent, mode('MIXED'));
    const codes = first.newAchievements.map((a) => a.code);
    expect(codes).toEqual(expect.arrayContaining(['first_game', 'perfect_game', 'streak_5']));
    const bonus = first.newAchievements.reduce((s, a) => s + a.xpReward, 0);
    expect(first.xpEarned).toBe(Math.round(first.score / 10) + 20 + bonus);
    expect((await agent.get('/api/auth/me')).body.user.xp).toBe(first.xpEarned);

    const second = await play(agent, mode('MIXED'));
    expect(second.newAchievements.map((a) => a.code)).not.toContain('first_game');
    expect(await UserAchievement.countDocuments({ code: 'first_game' })).toBe(1);
  });

  it('does not award achievements an admin disabled', async () => {
    await Achievement.updateOne({ code: 'first_game' }, { active: false });
    const r = await play(await player(), mode('MULTIPLE_CHOICE'), () => false);
    expect(r.newAchievements.map((a) => a.code)).not.toContain('first_game');
  });
});

describe('daily challenge', () => {
  it('gives everyone the same mixed questions, once per day', async () => {
    const a = await player();
    const b = await player();
    const status = (await a.get('/api/games/daily/today')).body;
    expect(status).toMatchObject({ available: true, questions: 10, mySession: null });

    const sa = (await a.post('/api/games/daily')).body.session;
    const sb = (await b.post('/api/games/daily')).body.session;
    expect(sa.mode).toBe('DAILY');
    const [da, db] = await Promise.all([GameSession.findById(sa.id).lean(), GameSession.findById(sb.id).lean()]);
    expect(da.questionIds.map(String)).toEqual(db.questionIds.map(String));
    const types = new Set((await GeneratedQuestion.find({ _id: { $in: da.questionIds } }).lean()).map((q) => q.type));
    expect(types.size).toBe(5);

    // Asking again resumes the same attempt.
    expect((await a.post('/api/games/daily')).body.session.id).toBe(sa.id);
    expect(await DailyChallenge.countDocuments()).toBe(1);
  });

  it('feeds the daily leaderboard and the Daily Thinker achievement', async () => {
    const a = await player('alice');
    const b = await player('bobby');
    const ra = await play(a, daily, () => true);
    await play(b, daily, (i) => i % 2 === 0);
    expect(ra.newAchievements.map((x) => x.code)).toContain('daily_first');
    expect((await a.get('/api/games/daily/today')).body.mySession).toMatchObject({ status: 'finished', score: ra.score });

    const board = (await a.get('/api/leaderboards?scope=daily')).body;
    expect(board.entries.map((e) => e.username)).toEqual(['alice', 'bobby']);
    expect(board.me).toMatchObject({ rank: 1, username: 'alice' });
  });
});

describe('leaderboards', () => {
  it('ranks weekly by total score, all-time and by domain, and shows my rank', async () => {
    const a = await player('anna');
    const b = await player('benny');
    const c = await player('cathy');
    await play(a, mode('MULTIPLE_CHOICE'), () => true);
    await play(b, mode('MULTIPLE_CHOICE'), () => false);
    await play(b, mode('MULTIPLE_CHOICE'), (i) => i < 3);
    await play(c, mode('MULTIPLE_CHOICE'), (i) => i < 6);

    const weekly = (await b.get('/api/leaderboards?scope=weekly')).body;
    expect(weekly.entries.map((e) => e.username)).toEqual(['anna', 'cathy', 'benny']);
    expect(weekly.entries.find((e) => e.username === 'benny').games).toBe(2);
    expect(weekly.me.rank).toBe(3);

    const geo = (await request(app).get('/api/leaderboards?scope=geography&limit=2')).body;
    expect(geo.entries).toHaveLength(2);
    expect(geo.me).toBeNull();
    expect(geo.totalPlayers).toBe(3);
    expect((await request(app).get('/api/leaderboards?scope=bogus')).body.scope).toBe('weekly');
  });

  it('hides disabled players', async () => {
    await play(await player('gone'), mode('MIXED'));
    await User.updateOne({ username: 'gone' }, { disabled: true });
    expect((await request(app).get('/api/leaderboards?scope=all-time')).body.entries).toEqual([]);
  });
});

describe('player profiles', () => {
  it('shows public stats, achievements, history and progress without private data', async () => {
    const agent = await player('dana');
    await play(agent, mode('RANKING'), () => true);
    await play(agent, mode('MULTIPLE_CHOICE'), (i) => i < 4);

    const { body } = await request(app).get('/api/players/dana');
    expect(JSON.stringify(body)).not.toMatch(/example\.com|passwordHash/);
    expect(body.player).toMatchObject({ username: 'dana', isMe: false, streak: { current: 1, playedToday: true } });
    expect(body.player.nextLevelXp).toBeGreaterThan(body.player.levelFloorXp);
    expect(body.stats.overall.games).toBe(2);
    expect(body.stats.domains.geography.answered).toBeGreaterThan(0);
    expect(body.history).toHaveLength(2);
    expect(body.history[0].modeName).toBe('Multiple Choice');
    expect(body.progress).toHaveLength(1);
    expect(body.favoriteCategories[0]).toMatchObject({ slug: 'nepal', name: 'Nepal Knowledge' });
    expect(body.personalRecords.map((r) => r.mode)).toEqual(expect.arrayContaining(['RANKING', 'MULTIPLE_CHOICE']));
    const first = body.achievements.find((a) => a.code === 'first_game');
    expect(first.unlockedAt).toBeTruthy();
    expect(body.achievements.find((a) => a.code === 'games_50').unlockedAt).toBeNull();

    expect((await agent.get('/api/players/dana')).body.player.isMe).toBe(true);
    expect((await request(app).get('/api/players/nobody')).status).toBe(404);
  });
});

// Answers one served question; returns the answer response body.
async function answerOne(agent, id, correct) {
  const g = (await agent.get(`/api/games/${id}`)).body.session;
  const q = await GeneratedQuestion.findById((await GameSession.findById(id).lean()).questionIds[g.index]).lean();
  const wrong = typeof q.answer === 'boolean' ? !q.answer
    : typeof q.answer === 'number' ? q.answer * 5
    : Array.isArray(q.answer) ? [...q.answer].reverse()
    : q.options.find((o) => o.id !== q.answer).id;
  return (await agent.post(`/api/games/${id}/answers`).send({ index: g.index, answer: correct ? q.answer : wrong })).body;
}

describe('unlimited mode', () => {
  it('keeps adding questions past 10 and ends on the third wrong answer', async () => {
    const agent = await player();
    const { session } = (await agent.post('/api/games').send({ mode: 'UNLIMITED' })).body;
    expect(session.lives).toBe(3);
    for (let i = 0; i < 12; i++) await answerOne(agent, session.id, true);
    const mid = (await agent.get(`/api/games/${session.id}`)).body.session;
    expect(mid).toMatchObject({ status: 'active', index: 12, lives: 3 });
    expect(mid.total).toBeGreaterThan(12);
    const types = new Set((await GeneratedQuestion.find({ _id: { $in: (await GameSession.findById(session.id).lean()).questionIds } }).lean()).map((q) => q.type));
    expect(types.size).toBeGreaterThan(1);

    await answerOne(agent, session.id, false);
    expect((await answerOne(agent, session.id, false)).session.lives).toBe(1);
    const end = await answerOne(agent, session.id, false);
    expect(end.session).toMatchObject({ status: 'finished', lives: 0 });
    const r = (await agent.get(`/api/games/${session.id}/results`)).body.results;
    expect(r.correct).toBe(12);
    expect(r.xpEarned).toBeGreaterThan(0);
  });
});

describe('yeti chase', () => {
  it('ends when the yeti catches up, and the yeti speeds up with distance', async () => {
    const a = (correct, fast) => ({ correct, points: correct ? { base: 100, speed: fast ? 40 : 10 } : { base: 0, speed: 0 } });
    expect(yetiGap([])).toBe(5);
    expect(yetiGap([a(false), a(true, true), a(true, false)])).toBe(4); // -2, +1, then slow and right only holds
    expect(yetiGap([a(false), a(false)])).toBe(1); // two early slips are survivable
    expect(yetiGap(Array(9).fill(a(true, true)))).toBe(6); // capped
    expect(yetiGap([...Array(10).fill(a(true, true)), a(false)])).toBe(3); // 3 steps lost from question 11 on

    const agent = await player();
    const { session } = (await agent.post('/api/games').send({ mode: 'YETI' })).body;
    expect(session).toMatchObject({ yetiGap: 5, endless: true });
    for (let i = 0; i < 11; i++) await answerOne(agent, session.id, true);
    expect((await answerOne(agent, session.id, false)).session).toMatchObject({ status: 'active', yetiGap: 3 });
    expect((await answerOne(agent, session.id, false)).session).toMatchObject({ status: 'finished', yetiGap: 0 });
  });
});

describe('triple dare', () => {
  it('shows only the topic until a stake is chosen, then multiplies wins and takes losses', async () => {
    const agent = await player();
    const { session } = (await agent.post('/api/games').send({ mode: 'DARE' })).body;
    const url = `/api/games/${session.id}`;
    const before = (await agent.get(url)).body.session;
    expect(before.question).toBeNull();
    expect(before.servedAt).toBeNull();
    expect(Object.keys(before.upNext).sort()).toEqual(['category', 'categoryName', 'difficulty', 'type']);
    expect((await agent.post(`${url}/answers`).send({ index: 0, answer: null })).status).toBe(409);
    expect((await agent.post(`${url}/dare`).send({ index: 0, stake: 9 })).status).toBe(400);

    expect((await agent.post(`${url}/dare`).send({ index: 0, stake: 3 })).body.session).toMatchObject({ stake: 3, upNext: null, question: { index: 0 } });
    expect((await agent.post(`${url}/dare`).send({ index: 0, stake: 1 })).status).toBe(409); // no changing your mind once you've seen it
    const won = await answerOne(agent, session.id, true);
    const plain = won.result.points;
    expect(plain.total).toBe(Math.round((plain.base + plain.speed + plain.streakBonus) * 0.5) * 3);

    await agent.post(`${url}/dare`).send({ index: 1, stake: 2 });
    const lost = await answerOne(agent, session.id, false);
    expect(lost.session.score).toBeLessThan(won.session.score);
    // A loss can't push the score below zero.
    await GameSession.updateOne({ _id: session.id }, { $set: { score: 10 } });
    await agent.post(`${url}/dare`).send({ index: 2, stake: 3 });
    expect((await answerOne(agent, session.id, false)).session.score).toBeGreaterThanOrEqual(0);
  });
});

describe('avalanche', () => {
  it('serves the next question straight away, charges time for mistakes and ends with the minute', async () => {
    const agent = await player();
    const { session } = (await agent.post('/api/games').send({ mode: 'AVALANCHE' })).body;
    const url = `/api/games/${session.id}`;
    const first = (await agent.get(url)).body.session;
    expect(['TRUE_FALSE', 'HIGHER_LOWER']).toContain(first.question.type);
    expect(new Date(first.endsAt) - new Date(first.servedAt)).toBeGreaterThan(59_000);

    const right = (await answerOne(agent, session.id, true)).session;
    expect(right.question.index).toBe(1);
    expect(right.endsAt).toBe(first.endsAt);
    const wrong = (await answerOne(agent, session.id, false)).session;
    expect(new Date(first.endsAt) - new Date(wrong.endsAt)).toBe(3000);

    await GameSession.updateOne({ _id: session.id }, { $set: { endsAt: new Date(Date.now() - 5000) } });
    const late = await answerOne(agent, session.id, true); // too late: not counted
    expect(late).toMatchObject({ result: null, session: { status: 'finished', index: 2 } });
    const r = (await agent.get(`${url}/results`)).body.results;
    expect(r.review).toHaveLength(2);
    expect(r.xpEarned).toBeGreaterThan(0);
  });
});

describe('daily archive', () => {
  it('numbers dailies, lists past ones, and replays them as practice that earns nothing', async () => {
    const agent = await player('archie');
    const today = (await agent.get('/api/games/daily/today')).body;
    expect(today.number).toBe(Math.round((Date.parse(today.date) - Date.parse('2026-12-14')) / 864e5) + 1);
    const ids = (await GeneratedQuestion.find({ status: 'APPROVED' }).limit(5).lean()).map((q) => q._id);
    await DailyChallenge.create({ date: '2026-01-05', questionIds: ids });

    const { days } = (await agent.get('/api/games/daily/archive')).body;
    expect(days).toEqual([{ date: '2026-01-05', number: dailyNumberOf('2026-01-05'), myScore: null }]);

    const before = (await agent.get('/api/auth/me')).body.user.xp;
    const { session } = (await agent.post('/api/games/daily/2026-01-05/practice')).body;
    expect(session).toMatchObject({ mode: 'DAILY', practiceDate: '2026-01-05', total: 5, dailyDate: null });
    for (let i = 0; i < 5; i++) await answerOne(agent, session.id, true);
    const r = (await agent.get(`/api/games/${session.id}/results`)).body.results;
    expect(r.score).toBeGreaterThan(0);
    expect(r.xpEarned).toBe(0);
    expect((await agent.get('/api/auth/me')).body.user.xp).toBe(before);
    expect((await request(app).get('/api/leaderboards?scope=weekly')).body.entries).toEqual([]);
    expect((await request(app).get('/api/players/archie')).body.history).toEqual([]);

    expect((await agent.post(`/api/games/daily/${today.date}/practice`)).status).toBe(400);
    expect((await agent.post('/api/games/daily/2025-01-01/practice')).status).toBe(404);
    expect((await agent.get('/api/games/daily/today')).body.playingToday).toBe(1);
  });
});

const dailyNumberOf = (d) => Math.round((Date.parse(d) - Date.parse('2026-12-14')) / 864e5) + 1;
