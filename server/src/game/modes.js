// The five Phase 4 modes map 1:1 onto question types.
export const MODES = {
  HIGHER_LOWER: { name: 'Higher or Lower', timeLimitSec: 15, multiplier: 1 },
  MULTIPLE_CHOICE: { name: 'Multiple Choice', timeLimitSec: 20, multiplier: 1 },
  TRUE_FALSE: { name: 'True or False', timeLimitSec: 15, multiplier: 1 },
  RANKING: { name: 'Ranking Challenge', timeLimitSec: 40, multiplier: 1.2 },
  ESTIMATION: { name: 'Closest Wins', timeLimitSec: 30, multiplier: 1.2 },
};
// Every session mode: the five above, the mixed daily challenge, and endless mixed play.
export const SESSION_MODES = {
  ...MODES,
  MIXED: { name: 'Mixed Challenge', multiplier: 1 }, // 10 questions, every format and category mixed
  DAILY: { name: 'Daily Brain Challenge', multiplier: 1 },
  UNLIMITED: { name: 'Unlimited', multiplier: 1, endless: true },
  YETI: { name: 'Yeti Chase', multiplier: 1, endless: true },
  // Half points: dares multiply by up to 3, and Avalanche fits twice the questions into a minute.
  DARE: { name: 'Triple Dare', multiplier: 0.5 },
  AVALANCHE: { name: 'Avalanche', multiplier: 0.5, endless: true, types: ['TRUE_FALSE', 'HIGHER_LOWER'] },
};
export const UNLIMITED_LIVES = 3; // an Unlimited run ends on the third wrong answer
export const AVALANCHE_MS = 60_000;
export const AVALANCHE_SLIP_MS = 3000; // a wrong answer costs time, so blind tapping doesn't pay
export const DARE_LOSS = 75; // points lost on a wrong answer, per step above a x1 dare
export const YETI_START = 5;
export const YETI_MAX = 6;

/** Steps between the player and the yeti; caught at 0. Fast right answers gain a step, and the yeti speeds up every 10 questions. */
export function yetiGap(answers) {
  return answers.reduce((gap, a, i) => {
    if (gap === 0) return 0;
    const fast = a.points.speed * 4 >= a.points.base; // answered in the first half of the timer
    const step = a.correct ? Number(fast) : -(2 + Math.floor(i / 10));
    return Math.min(YETI_MAX, Math.max(0, gap + step));
  }, YETI_START);
}
// Daily challenges are numbered from launch day: #1 is DAILY_EPOCH.
export const DAILY_EPOCH = '2026-12-14';
export const dailyNumber = (date) => (date ? Math.round((Date.parse(date) - Date.parse(DAILY_EPOCH)) / 864e5) + 1 : null);
export const QUESTIONS_PER_GAME = 10;
export const today = (now = new Date()) => now.toISOString().slice(0, 10);
export const GRACE_MS = 2000; // network latency allowance on the timer
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'];

// Which score each category feeds. Not a scientific IQ measure.
export const DOMAIN_OF = {
  nepal: 'geography', 'world-geography': 'geography', population: 'geography',
  mathematics: 'mathematics', 'logical-iq': 'logic', visual: 'visual',
};
export const domainOf = (category) => DOMAIN_OF[category] ?? 'generalKnowledge';
