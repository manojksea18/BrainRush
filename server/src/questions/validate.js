import { isDeepStrictEqual } from 'node:util';
import { CATEGORY_SLUGS } from '../categories.js';
import { buildQuestion, QuestionError, yearOf } from './build.js';
import { buildPuzzle } from './puzzles.js';

const SCALE = { thousand: 1e3, million: 1e6, billion: 1e9 };

export function numbersIn(text) {
  const re = /(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(thousand|million|billion)?/gi;
  return [...String(text ?? '').matchAll(re)].map((m) => Number(m[1].replace(/,/g, '') + (m[2] ?? '')) * (SCALE[m[3]?.toLowerCase()] ?? 1));
}

const near = (a, b) => Math.abs(a - b) <= 0.01 * Math.max(Math.abs(a), Math.abs(b));
const has = (text, s) => String(text).toLowerCase().includes(String(s).toLowerCase());
// Whole words only, so the answer "W" (tungsten) isn't "revealed" by the word "What".
const words = (s) => ` ${String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const hasWords = (text, s) => words(text).includes(words(s));
const tokens = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
export function jaccard(a, b) {
  const [x, y] = [tokens(a), tokens(b)];
  const inter = [...x].filter((t) => y.has(t)).length;
  return inter / (x.size + y.size - inter || 1);
}
export const comparableText = (q) => `${q.prompt} ${q.options.map((o) => o.label).sort().join(' ')}`;

const SHAPES = {
  MULTIPLE_CHOICE: (q) => q.options.length === 4 && typeof q.answer === 'string',
  HIGHER_LOWER: (q) => q.options.length === 2 && typeof q.answer === 'string',
  TRUE_FALSE: (q) => q.options.length === 0 && typeof q.answer === 'boolean',
  RANKING: (q) => q.options.length === 4 && Array.isArray(q.answer) && new Set(q.answer).size === 4,
  ESTIMATION: (q) => q.options.length === 0 && typeof q.answer === 'number' && Boolean(q.unit),
};

/**
 * Deterministic checks. facts: Map of current facts; similar: other live questions sharing facts.
 * Returns { checks, ok, rebuilt }.
 */
export function checkQuestion(q, facts, { similar = [], maxFactAgeDays = 60, now = new Date() } = {}) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

  add('format', SHAPES[q.type]?.(q) && q.options.every((o) => o.id && o.label) && new Set(q.options.map((o) => o.label)).size === q.options.length, `type ${q.type}`);
  add('category', CATEGORY_SLUGS.has(q.category), q.category);

  let rebuilt = null;
  try {
    rebuilt = q.spec.mode === 'puzzle' ? buildPuzzle(q.spec) : buildQuestion(q.spec, facts);
    const stale = q.factIds.map((id) => facts.get(id)).filter((f) => !f.lastVerifiedAt || now - new Date(f.lastVerifiedAt) > maxFactAgeDays * 864e5);
    add('source', stale.length === 0, stale.length ? `not re-verified in ${maxFactAgeDays} days: ${stale.map((f) => f.factId).join(', ')}` : 'all facts verified and fresh');
  } catch (err) {
    if (!(err instanceof QuestionError)) throw err;
    add('source', false, err.message);
    return { checks, ok: false, rebuilt };
  }

  add('answer', isDeepStrictEqual(rebuilt.answer, q.answer) && isDeepStrictEqual(rebuilt.options, q.options), 'answer and options re-derived from current facts');
  add('difficulty', rebuilt.difficulty === q.difficulty, `expected ${rebuilt.difficulty}`);

  // Ambiguity: the builder already rejected near-ties and shared answers; here we catch leaks.
  const nameNumbers = numbersIn(rebuilt.subjects.join(' ')); // e.g. "432 Park Avenue"
  const allowedPromptNumbers = q.factSnapshot.map((f) => f.observedAt && yearOf({ validFrom: f.observedAt })).filter(Boolean);
  // Puzzles are made of numbers; for facts, a number in the question can leak the answer.
  const promptNumbers = rebuilt.puzzle ? [] : numbersIn(q.prompt).filter((n) => !(n <= 12 && Number.isInteger(n)));
  const leaks = [
    ...rebuilt.noLeak.filter((s) => hasWords(q.prompt, s)),
    ...promptNumbers.filter((n) => !allowedPromptNumbers.includes(n) && !nameNumbers.includes(n)),
  ];
  add('ambiguity', leaks.length === 0, leaks.length ? `question reveals: ${leaks.join(', ')}` : '');

  const missing = rebuilt.promptMustInclude.filter((s) => !has(q.prompt, s));
  const order = rebuilt.promptOrder?.map((s) => q.prompt.toLowerCase().indexOf(s.toLowerCase()));
  const outOfOrder = order && order.some((v, i) => i > 0 && v < order[i - 1]);
  const okLength = q.prompt.length >= 10 && q.prompt.length <= 220 && /[?.]$/.test(q.prompt.trim());
  add('wording', !missing.length && !outOfOrder && okLength,
    [missing.length && `question must mention ${missing.join(', ')}`, outOfOrder && 'subjects in the wrong order', !okLength && 'bad length or punctuation'].filter(Boolean).join('; '));

  const unsupported = (text) => numbersIn(text).filter((n) => !(n <= 12 && Number.isInteger(n)) && !rebuilt.numbers.some((v) => near(n, v)) && !nameNumbers.includes(n));
  const explMissing = [
    ...rebuilt.mention.filter((s) => !has(q.explanation, s)),
    ...(rebuilt.mentionNumbers ?? []).filter((v) => !numbersIn(q.explanation).some((n) => near(n, v))),
  ];
  const badNumbers = [...unsupported(q.explanation), ...unsupported(q.funFact)];
  add('explanation', !explMissing.length && !badNumbers.length && q.explanation.length <= 400 && (!q.funFact || rebuilt.funFact),
    [explMissing.length && `must mention ${explMissing.join(', ')}`, badNumbers.length && `numbers not in source facts: ${badNumbers.join(', ')}`, q.funFact && !rebuilt.funFact && 'fun fact without a source fact'].filter(Boolean).join('; '));

  const dupe = similar.find((o) => jaccard(comparableText(q), comparableText(o)) >= 0.9);
  add('duplicate', !dupe, dupe ? `near-duplicate of ${dupe._id}` : '');

  return { checks, ok: checks.every((c) => c.ok), rebuilt };
}
