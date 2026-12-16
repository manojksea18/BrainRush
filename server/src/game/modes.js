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
  UNLIMITED: { name: 'Unlimited', multiplier: 1 },
};
export const UNLIMITED_LIVES = 3; // an Unlimited run ends on the third wrong answer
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
