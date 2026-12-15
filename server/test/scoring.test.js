import { describe, expect, it } from 'vitest';
import { evaluate, levelForXp, nextStreak, points, xpForGame } from '../src/game/scoring.js';

describe('evaluate', () => {
  it('scores choice and true/false answers exactly', () => {
    expect(evaluate({ type: 'MULTIPLE_CHOICE', answer: 'b' }, 'b')).toEqual({ correct: true, accuracy: 1 });
    expect(evaluate({ type: 'HIGHER_LOWER', answer: 'a' }, 'b')).toEqual({ correct: false, accuracy: 0 });
    expect(evaluate({ type: 'TRUE_FALSE', answer: false }, false).correct).toBe(true);
    expect(evaluate({ type: 'TRUE_FALSE', answer: false }, null).correct).toBe(false);
  });

  it('gives partial credit for rankings by pairs in the right order', () => {
    const q = { type: 'RANKING', answer: ['a', 'b', 'c', 'd'] };
    expect(evaluate(q, ['a', 'b', 'c', 'd'])).toEqual({ correct: true, accuracy: 1 });
    expect(evaluate(q, ['b', 'a', 'c', 'd'])).toEqual({ correct: false, accuracy: 5 / 6 });
    expect(evaluate(q, ['d', 'c', 'b', 'a']).accuracy).toBe(0);
  });

  it('scores estimates on a log scale, symmetric for over and under', () => {
    const q = { type: 'ESTIMATION', answer: 1000 };
    expect(evaluate(q, 1000)).toEqual({ correct: true, accuracy: 1 });
    expect(evaluate(q, 1050).correct).toBe(true);
    expect(evaluate(q, 1200).correct).toBe(false);
    expect(evaluate(q, 2000).accuracy).toBeCloseTo(0);
    expect(evaluate(q, 500).accuracy).toBeCloseTo(evaluate(q, 2000).accuracy);
    expect(evaluate(q, 1414).accuracy).toBeCloseTo(0.5, 2);
  });
});

describe('points', () => {
  const base = { difficulty: 'medium', accuracy: 1, timeLimitSec: 20, streak: 1 };
  it('rewards difficulty, speed and streaks', () => {
    expect(points({ ...base, elapsedMs: 20_000 })).toEqual({ base: 150, speed: 0, streakBonus: 0, total: 150 });
    expect(points({ ...base, elapsedMs: 0 }).speed).toBe(75);
    expect(points({ ...base, elapsedMs: 20_000, streak: 3 }).streakBonus).toBe(30);
    expect(points({ ...base, elapsedMs: 20_000, streak: 50 }).streakBonus).toBe(75); // capped at +50%
    expect(points({ ...base, difficulty: 'hard', elapsedMs: 20_000 }).total).toBe(200);
    expect(points({ ...base, elapsedMs: 20_000, multiplier: 1.2 }).total).toBe(180);
  });

  it('gives nothing for a wrong answer', () => {
    expect(points({ ...base, accuracy: 0, elapsedMs: 0 }).total).toBe(0);
  });
});

describe('progression', () => {
  it('maps XP to levels', () => {
    expect(xpForGame(1530, true)).toBe(173);
    expect([0, 99, 100, 400, 900].map(levelForXp)).toEqual([1, 1, 2, 3, 4]);
  });

  it('tracks daily streaks in UTC days', () => {
    const s0 = { current: 0, best: 0, lastPlayedOn: null };
    const s1 = nextStreak(s0, '2026-12-14');
    expect(s1).toEqual({ current: 1, best: 1, lastPlayedOn: '2026-12-14' });
    expect(nextStreak(s1, '2026-12-14')).toBe(s1);
    expect(nextStreak(s1, '2026-12-15').current).toBe(2);
    expect(nextStreak({ current: 5, best: 5, lastPlayedOn: '2026-12-10' }, '2026-12-15')).toEqual({ current: 1, best: 5, lastPlayedOn: '2026-12-15' });
  });
});
