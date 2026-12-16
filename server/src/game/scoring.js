// Pure scoring. All inputs come from the server's own records; the client only sends its answer.

const BASE = { easy: 100, medium: 150, hard: 200, expert: 250 };

/** How right an answer is: accuracy 0..1, and whether it counts as correct. */
export function evaluate(question, answer) {
  if (answer === null || answer === undefined) return { correct: false, accuracy: 0 };
  switch (question.type) {
    case 'MULTIPLE_CHOICE':
    case 'HIGHER_LOWER':
    case 'TRUE_FALSE': {
      const ok = answer === question.answer;
      return { correct: ok, accuracy: ok ? 1 : 0 };
    }
    case 'RANKING': {
      // Share of item pairs placed in the right relative order (Kendall-style partial credit).
      const pos = new Map(answer.map((id, i) => [id, i]));
      const truth = question.answer;
      let right = 0, total = 0;
      for (let i = 0; i < truth.length; i++) {
        for (let j = i + 1; j < truth.length; j++) {
          total++;
          if (pos.get(truth[i]) < pos.get(truth[j])) right++;
        }
      }
      return { correct: right === total, accuracy: right / total };
    }
    case 'ESTIMATION': {
      // Log error so 2x too high and 2x too low score the same; within 10% counts as correct.
      const err = Math.abs(Math.log(answer / question.answer));
      return { correct: err <= Math.log(1.1), accuracy: Math.max(0, 1 - err / Math.log(2)) };
    }
    default:
      throw new Error(`Unknown question type ${question.type}`);
  }
}

/**
 * @param accuracy 0..1 from evaluate
 * @param streak consecutive correct answers including this one (0 if wrong)
 */
export function points({ difficulty, accuracy, elapsedMs, timeLimitSec, streak, multiplier = 1 }) {
  if (accuracy <= 0) return { base: 0, speed: 0, streakBonus: 0, total: 0 };
  const base = Math.round(BASE[difficulty] * accuracy);
  const speed = Math.round(base * 0.5 * Math.max(0, 1 - elapsedMs / (timeLimitSec * 1000)));
  const streakFactor = Math.min(Math.max(streak - 1, 0), 5) * 0.1; // up to +50% from the 2nd in a row
  const streakBonus = Math.round((base + speed) * streakFactor);
  return { base, speed, streakBonus, total: Math.round((base + speed + streakBonus) * multiplier) };
}

export const xpForGame = (score, finished) => Math.round(score / 10) + (finished ? 20 : 0);
export const levelForXp = (xp) => Math.floor(Math.sqrt(xp / 100)) + 1;
export const xpForLevel = (level) => (level - 1) ** 2 * 100;

/** Daily streak update; dates are YYYY-MM-DD in UTC. */
export function nextStreak(streak, today) {
  if (streak.lastPlayedOn === today) return streak;
  const yesterday = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  const current = streak.lastPlayedOn === yesterday ? streak.current + 1 : 1;
  return { current, best: Math.max(streak.best, current), lastPlayedOn: today };
}
