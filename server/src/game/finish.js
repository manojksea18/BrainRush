import { User } from '../models/User.js';
import { PlayerStats } from '../models/PlayerStats.js';
import { GameSession } from '../models/GameSession.js';
import { domainOf } from './modes.js';
import { levelForXp, nextStreak, xpForGame } from './scoring.js';
import { awardAchievements } from './achievements.js';

/** Awards XP, daily streak and stats once a registered player's game is finished. */
export async function finishGame(session, questions, now = new Date()) {
  if (!session.userId || session.practiceDate) return session; // guests and archive practice earn nothing
  const xp = xpForGame(session.score, true);

  const user = await User.findByIdAndUpdate(session.userId, { $inc: { xp } }, { returnDocument: 'after' });
  user.level = levelForXp(user.xp);
  user.streak = nextStreak(user.streak.toObject?.() ?? user.streak, now.toISOString().slice(0, 10));
  await user.save();

  const prev = await PlayerStats.findOne({ userId: session.userId }, { modes: 1 }).lean();
  const personalBest = session.score > (prev?.modes?.[session.mode]?.bestScore ?? 0);

  const inc = {};
  const max = {};
  const add = (path, answered, correct, score, game) => {
    inc[`${path}.answered`] = (inc[`${path}.answered`] ?? 0) + answered;
    inc[`${path}.correct`] = (inc[`${path}.correct`] ?? 0) + correct;
    inc[`${path}.score`] = (inc[`${path}.score`] ?? 0) + score;
    if (game) inc[`${path}.games`] = (inc[`${path}.games`] ?? 0) + 1;
  };
  const byId = new Map(questions.map((q) => [String(q._id), q]));
  const correct = session.answers.filter((a) => a.correct).length;
  add('overall', session.answers.length, correct, session.score, true);
  add(`modes.${session.mode}`, session.answers.length, correct, session.score, true);
  max['overall.bestScore'] = session.score;
  max[`modes.${session.mode}.bestScore`] = session.score;
  max.bestAnswerStreak = session.bestStreak;
  const seenCategory = new Set();
  const seenDomain = new Set();
  for (const a of session.answers) {
    const q = byId.get(String(a.questionId));
    const domain = domainOf(q.category);
    add(`categories.${q.category}`, 1, a.correct ? 1 : 0, a.points.total, !seenCategory.has(q.category));
    add(`domains.${domain}`, 1, a.correct ? 1 : 0, a.points.total, !seenDomain.has(domain));
    seenCategory.add(q.category);
    seenDomain.add(domain);
  }
  // Raw driver update: dotted paths into Maps are simplest without Mongoose casting.
  await PlayerStats.collection.updateOne(
    { userId: session.userId },
    { $inc: inc, $max: max, $setOnInsert: { createdAt: now }, $set: { updatedAt: now } },
    { upsert: true }
  );

  const stats = await PlayerStats.findOne({ userId: session.userId }).lean();
  const achievements = await awardAchievements({ user, stats, session });
  return GameSession.findByIdAndUpdate(
    session._id,
    { $set: { xpEarned: xp + achievements.reduce((n, a) => n + a.xpReward, 0), personalBest, newAchievements: achievements } },
    { returnDocument: 'after' }
  );
}
