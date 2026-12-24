import { Achievement, UserAchievement } from '../models/Achievement.js';
import { User } from '../models/User.js';
import { MODES } from './modes.js';
import { levelForXp } from './scoring.js';

// Rules live in code; display text and XP rewards live in the achievements collection (admin-editable).
// ctx: { user, stats (raw playerStats doc), session }
export const RULES = {
  first_game: { name: 'First Steps', description: 'Finish your first game.', icon: 'footprints', xpReward: 20, check: (c) => c.stats.overall.games >= 1 },
  games_10: { name: 'Regular', description: 'Finish 10 games.', icon: 'repeat', xpReward: 50, check: (c) => c.stats.overall.games >= 10 },
  games_50: { name: 'Devoted', description: 'Finish 50 games.', icon: 'gem', xpReward: 200, check: (c) => c.stats.overall.games >= 50 },
  perfect_game: {
    name: 'Flawless', description: 'Answer every question right in a game of 5 or more.', icon: 'sparkles', xpReward: 100,
    check: (c) => c.session.answers.length >= 5 && c.session.answers.every((a) => a.correct),
  },
  streak_5: { name: 'On a Roll', description: 'Get 5 answers right in a row.', icon: 'flame', xpReward: 30, check: (c) => c.session.bestStreak >= 5 },
  streak_10: { name: 'Unstoppable', description: 'Get 10 answers right in a row.', icon: 'zap', xpReward: 100, check: (c) => c.session.bestStreak >= 10 },
  daily_streak_3: { name: 'Habit Forming', description: 'Play 3 days in a row.', icon: 'calendar-check', xpReward: 30, check: (c) => c.user.streak.current >= 3 },
  daily_streak_7: { name: 'Week Warrior', description: 'Play 7 days in a row.', icon: 'calendar-heart', xpReward: 100, check: (c) => c.user.streak.current >= 7 },
  level_5: { name: 'Rising Star', description: 'Reach level 5.', icon: 'star', xpReward: 0, check: (c) => c.user.level >= 5 },
  level_10: { name: 'Big Brain', description: 'Reach level 10.', icon: 'brain', xpReward: 0, check: (c) => c.user.level >= 10 },
  high_score_2000: { name: 'High Scorer', description: 'Score 2,000 points in one game.', icon: 'trophy', xpReward: 75, check: (c) => c.session.score >= 2000 },
  all_modes: { name: 'All-Rounder', description: 'Finish a game in every mode.', icon: 'layout-grid', xpReward: 75, check: (c) => Object.keys(MODES).every((m) => c.stats.modes?.[m]?.games >= 1) },
  daily_first: { name: 'Daily Thinker', description: 'Complete a Daily Brain Challenge.', icon: 'sun', xpReward: 25, check: (c) => c.stats.modes?.DAILY?.games >= 1 },
  yeti_15: { name: 'Fleet Footed', description: 'Stay ahead of the yeti for 15 questions.', icon: 'wind', xpReward: 75, check: (c) => c.session.mode === 'YETI' && c.session.answers.length >= 15 },
  dare_x3: { name: 'High Roller', description: 'Win three ×3 dares in one game.', icon: 'dices', xpReward: 75, check: (c) => c.session.answers.filter((a) => a.stake === 3 && a.correct).length >= 3 },
  avalanche_12: { name: 'Snow Surfer', description: 'Get 12 right in one Avalanche.', icon: 'mountain-snow', xpReward: 75, check: (c) => c.session.mode === 'AVALANCHE' && c.session.answers.filter((a) => a.correct).length >= 12 },
  geography_100: { name: 'Globetrotter', description: 'Answer 100 geography questions correctly.', icon: 'globe', xpReward: 100, check: (c) => c.stats.domains?.geography?.correct >= 100 },
};

// Inserts missing definitions; never overwrites admin edits.
export async function syncAchievements() {
  await Promise.all(
    Object.entries(RULES).map(([code, { check, ...def }], order) =>
      Achievement.updateOne({ code }, { $setOnInsert: { code, ...def, order } }, { upsert: true })
    )
  );
}

/** Unlocks any newly earned achievements and grants their XP. Returns the unlocked definitions. */
export async function awardAchievements({ user, stats, session }) {
  const owned = new Set((await UserAchievement.find({ userId: user._id }, { code: 1 }).lean()).map((a) => a.code));
  const defs = await Achievement.find({ active: true, code: { $nin: [...owned] } }).lean();
  const earned = defs.filter((d) => RULES[d.code]?.check({ user, stats, session }));
  const unlocked = [];
  for (const d of earned) {
    try {
      await UserAchievement.create({ userId: user._id, code: d.code, sessionId: session._id });
      unlocked.push(d);
    } catch (err) {
      if (err.code !== 11000) throw err; // already unlocked by a concurrent finish
    }
  }
  const bonus = unlocked.reduce((n, d) => n + d.xpReward, 0);
  if (bonus) {
    const u = await User.findByIdAndUpdate(user._id, { $inc: { xp: bonus } }, { returnDocument: 'after' });
    await User.updateOne({ _id: user._id }, { $set: { level: levelForXp(u.xp) } });
  }
  return unlocked.map(({ code, name, description, icon, xpReward }) => ({ code, name, description, icon, xpReward }));
}
