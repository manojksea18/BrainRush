import { Router } from 'express';
import { GameSession } from '../models/GameSession.js';
import { PlayerStats } from '../models/PlayerStats.js';
import { User } from '../models/User.js';
import { today } from '../game/modes.js';

const router = Router();
export const SCOPES = ['daily', 'weekly', 'all-time', 'geography', 'generalKnowledge', 'mathematics', 'logic', 'visual'];

// Full ranking as [{ userId, score, games }], best first.
async function ranking(scope, now = new Date()) {
  if (scope === 'daily') {
    const rows = await GameSession.find({ dailyDate: today(now), status: 'finished', userId: { $exists: true } }, { userId: 1, score: 1, finishedAt: 1 })
      .sort({ score: -1, finishedAt: 1 }).lean();
    return rows.map((r) => ({ userId: r.userId, score: r.score, games: 1 }));
  }
  if (scope === 'weekly') {
    return GameSession.aggregate([
      { $match: { status: 'finished', userId: { $exists: true }, practiceDate: { $exists: false }, finishedAt: { $gte: new Date(now - 7 * 864e5) } } },
      { $group: { _id: '$userId', score: { $sum: '$score' }, games: { $sum: 1 } } },
      { $sort: { score: -1, _id: 1 } },
      { $project: { _id: 0, userId: '$_id', score: 1, games: 1 } },
    ]);
  }
  const path = scope === 'all-time' ? 'overall' : `domains.${scope}`;
  const rows = await PlayerStats.find({ [`${path}.score`]: { $gt: 0 } }).sort({ [`${path}.score`]: -1, userId: 1 }).lean();
  return rows.map((r) => {
    const b = scope === 'all-time' ? r.overall : r.domains[scope];
    return { userId: r.userId, score: b.score, games: b.games ?? 0 };
  });
}

// shortcut: ranks computed from a 60 s in-process cache of the full ranking; fine for thousands of
// players on one instance. Move to Redis sorted sets for multi-instance or much larger scale.
const cache = new Map();
async function cachedRanking(scope) {
  const hit = cache.get(scope);
  if (hit && Date.now() - hit.at < 60_000) return hit.rows;
  const rows = await ranking(scope);
  cache.set(scope, { at: Date.now(), rows });
  return rows;
}
export const clearLeaderboardCache = () => cache.clear();

router.get('/', async (req, res) => {
  const scope = SCOPES.includes(req.query.scope) ? req.query.scope : 'weekly';
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const rows = await cachedRanking(scope);
  const top = rows.slice(0, limit);
  const users = new Map((await User.find({ _id: { $in: top.map((r) => r.userId) }, disabled: false }, { username: 1, level: 1 }).lean()).map((u) => [String(u._id), u]));
  const entries = top
    .filter((r) => users.has(String(r.userId)))
    .map((r, i) => ({ rank: i + 1, username: users.get(String(r.userId)).username, level: users.get(String(r.userId)).level, score: r.score, games: r.games }));
  const myIndex = req.user ? rows.findIndex((r) => String(r.userId) === String(req.user._id)) : -1;
  res.json({
    scope, entries, totalPlayers: rows.length,
    me: myIndex >= 0 ? { rank: myIndex + 1, score: rows[myIndex].score, username: req.user.username } : null,
  });
});

export default router;
