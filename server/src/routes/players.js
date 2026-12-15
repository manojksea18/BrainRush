import { Router } from 'express';
import { User } from '../models/User.js';
import { PlayerStats } from '../models/PlayerStats.js';
import { GameSession } from '../models/GameSession.js';
import { Achievement, UserAchievement } from '../models/Achievement.js';
import { SESSION_MODES, today } from '../game/modes.js';
import { CATEGORIES } from '../categories.js';
import { xpForLevel } from '../game/scoring.js';

const router = Router();
const CATEGORY_NAME = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c.name]));
const rate = (b) => (b?.answered ? b.correct / b.answered : null);

// Public profile: no email or private fields. Game history shows scores only.
router.get('/:username', async (req, res) => {
  const user = await User.findOne({ username: String(req.params.username), disabled: false }).lean();
  if (!user) return res.status(404).json({ error: 'Player not found' });
  const [stats, owned, defs, recent, perDay] = await Promise.all([
    PlayerStats.findOne({ userId: user._id }).lean(),
    UserAchievement.find({ userId: user._id }).lean(),
    Achievement.find({ active: true }).sort({ order: 1 }).lean(),
    GameSession.find({ userId: user._id, status: 'finished', practiceDate: { $exists: false } }).sort({ finishedAt: -1 }).limit(15).lean(),
    GameSession.aggregate([
      { $match: { userId: user._id, status: 'finished', practiceDate: { $exists: false }, finishedAt: { $gte: new Date(Date.now() - 30 * 864e5) } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$finishedAt' } }, score: { $sum: '$score' }, games: { $sum: 1 }, answered: { $sum: { $size: '$answers' } }, correct: { $sum: { $size: { $filter: { input: '$answers', cond: '$$this.correct' } } } } } },
      { $sort: { _id: 1 } },
    ]),
  ]);
  const unlocked = new Map(owned.map((a) => [a.code, a.unlockedAt]));
  const bucket = (b) => b && { games: b.games ?? 0, answered: b.answered ?? 0, correct: b.correct ?? 0, accuracy: rate(b), score: b.score ?? 0, bestScore: b.bestScore ?? 0 };
  const map = (m = {}) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, bucket(v)]));

  res.json({
    player: {
      username: user.username, role: user.role, level: user.level, xp: user.xp,
      levelFloorXp: xpForLevel(user.level), nextLevelXp: xpForLevel(user.level + 1),
      streak: { current: user.streak.lastPlayedOn && user.streak.lastPlayedOn >= new Date(Date.now() - 864e5).toISOString().slice(0, 10) ? user.streak.current : 0, best: user.streak.best, playedToday: user.streak.lastPlayedOn === today() },
      memberSince: user.createdAt,
      isMe: req.user ? String(req.user._id) === String(user._id) : false,
    },
    stats: {
      overall: bucket(stats?.overall) ?? bucket({}),
      domains: map(stats?.domains),
      modes: map(stats?.modes),
      bestAnswerStreak: stats?.bestAnswerStreak ?? 0,
    },
    favoriteCategories: Object.entries(stats?.categories ?? {})
      .map(([slug, b]) => ({ slug, name: CATEGORY_NAME[slug] ?? slug, answered: b.answered, accuracy: rate(b) }))
      .sort((a, b) => b.answered - a.answered).slice(0, 5),
    personalRecords: Object.entries(stats?.modes ?? {}).map(([mode, b]) => ({ mode, name: SESSION_MODES[mode]?.name ?? mode, bestScore: b.bestScore ?? 0 }))
      .sort((a, b) => b.bestScore - a.bestScore),
    achievements: defs.map(({ code, name, description, icon, xpReward }) => ({ code, name, description, icon, xpReward, unlockedAt: unlocked.get(code) ?? null })),
    history: recent.map((s) => ({
      id: String(s._id), mode: s.mode, modeName: SESSION_MODES[s.mode]?.name ?? s.mode, score: s.score,
      correct: s.answers.filter((a) => a.correct).length, answered: s.answers.length, finishedAt: s.finishedAt,
    })),
    progress: perDay.map((d) => ({ date: d._id, score: d.score, games: d.games, accuracy: d.answered ? d.correct / d.answered : 0 })),
  });
});

export default router;
