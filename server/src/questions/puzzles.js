// Computed puzzles for the categories that are not about real-world facts (maths, logic, visual, estimation).
// Every puzzle is rebuilt from { category, type, seed }, so validation re-derives its answer exactly like
// fact questions: the answer always comes from code, never from a language model.
import { createHash } from 'node:crypto';
import { QuestionError } from './build.js';

const LETTERS = 'abcd';
const fmt = (n) => n.toLocaleString('en-US');

function rngFrom(seed) {
  let a = seed >>> 0; // mulberry32
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const tools = (r) => {
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const one = (arr) => arr[int(0, arr.length - 1)];
  const shuffle = (arr) => {
    const c = [...arr];
    for (let i = c.length - 1; i > 0; i--) { const j = int(0, i); [c[i], c[j]] = [c[j], c[i]]; }
    return c;
  };
  return { int, one, shuffle };
};

// Four distinct options: the answer plus the first distinct distractors.
function withDistractors(t, correct, candidates) {
  const seen = new Set([String(correct)]);
  const out = [correct];
  for (const c of candidates) {
    if (out.length === 4) break;
    if (c > 0 && Number.isInteger(c) && !seen.has(String(c))) { seen.add(String(c)); out.push(c); }
  }
  if (out.length < 4) throw new QuestionError('Not enough distinct options');
  return t.shuffle(out);
}

// ---------- shared generators ----------

function sequence(t) {
  const rule = t.one(['add', 'multiply', 'square', 'fibonacci', 'alternate', 'grow']);
  let terms, next, why, difficulty;
  if (rule === 'add') {
    const a = t.int(1, 30), d = t.int(2, 15);
    terms = Array.from({ length: 5 }, (_, i) => a + i * d); next = a + 5 * d;
    why = `Each number is ${d} more than the one before`; difficulty = 'easy';
  } else if (rule === 'multiply') {
    const a = t.int(1, 6), m = t.int(2, 3);
    terms = Array.from({ length: 5 }, (_, i) => a * m ** i); next = a * m ** 5;
    why = `Each number is ${m} times the one before`; difficulty = 'easy';
  } else if (rule === 'square') {
    const k = t.int(1, 8);
    terms = Array.from({ length: 5 }, (_, i) => (k + i) ** 2); next = (k + 5) ** 2;
    why = `These are square numbers: ${k}², ${k + 1}², … so next is ${k + 5}²`; difficulty = 'medium';
  } else if (rule === 'fibonacci') {
    const a = t.int(1, 5), b = t.int(a + 1, 9);
    terms = [a, b]; while (terms.length < 6) terms.push(terms.at(-1) + terms.at(-2));
    next = terms.pop(); why = 'Each number is the sum of the two before it'; difficulty = 'medium';
  } else if (rule === 'alternate') {
    const a = t.int(10, 40), up = t.int(4, 9), down = t.int(1, up - 1);
    terms = [a]; while (terms.length < 7) terms.push(terms.at(-1) + (terms.length % 2 ? up : -down));
    next = terms.pop(); why = `The steps alternate: add ${up}, subtract ${down}`; difficulty = 'hard';
  } else {
    const a = t.int(1, 20), d = t.int(1, 4);
    terms = [a]; while (terms.length < 6) terms.push(terms.at(-1) + d * terms.length);
    next = terms.pop(); why = `The gap grows by ${d} each time (${d}, ${2 * d}, ${3 * d}, …)`; difficulty = 'hard';
  }
  return { terms, next, why, difficulty, rule };
}

const NAMES = ['Asha', 'Bikash', 'Chen', 'Dawa', 'Elena', 'Farid', 'Gita', 'Hari', 'Ines', 'Jamal', 'Kiran', 'Leela'];
const TRAITS = [
  { more: 'taller', less: 'shorter', top: 'tallest', bottom: 'shortest' },
  { more: 'older', less: 'younger', top: 'oldest', bottom: 'youngest' },
  { more: 'faster', less: 'slower', top: 'fastest', bottom: 'slowest' },
];

const NONSENSE = ['bloops', 'razzies', 'lazzies', 'wigs', 'tozzles', 'fribs', 'glims', 'snarks', 'zorps', 'quibbles'];
const SYLLOGISMS = [
  { s: (a, b, c) => `All ${a} are ${b} and all ${b} are ${c}, so all ${a} must be ${c}.`, valid: true },
  { s: (a, b, c) => `All ${a} are ${b} and all ${c} are ${b}, so all ${a} must be ${c}.`, valid: false },
  { s: (a, b, c) => `No ${a} are ${b} and all ${c} are ${a}, so no ${c} can be ${b}.`, valid: true },
  { s: (a, b, c) => `Some ${a} are ${b} and all ${b} are ${c}, so some ${a} must be ${c}.`, valid: true },
  { s: (a, b, c) => `All ${a} are ${b} and some ${b} are ${c}, so some ${a} must be ${c}.`, valid: false },
  { s: (a, b, c) => `All ${a} are ${b} and no ${b} are ${c}, so no ${a} can be ${c}.`, valid: true },
  { s: (a, b, c) => `Some ${a} are not ${b} and all ${c} are ${b}, so some ${a} must be ${c}.`, valid: false },
];

const SYMBOLS = ['🔺', '🔷', '⭐', '🟢', '🟣', '🟡', '🔶', '🌙'];
function row(t, kinds, counts) {
  return t.shuffle(kinds.flatMap((k, i) => Array(counts[i]).fill(k)));
}

// Quantities with exactly computable values, for estimation comparisons.
const QUANTITIES = [
  ['seconds in a day', 86400], ['minutes in a week', 10080], ['hours in a 365-day year', 8760],
  ['days in 4 years (one leap year)', 1461], ['2 to the power of 10', 1024], ['10 to the power of 3', 1000],
  ['3 to the power of 7', 2187], ['5 to the power of 5', 3125], ['the sum 1 + 2 + … + 100', 5050],
  ['12 × 12 × 12', 1728], ['99 squared', 9801], ['7 factorial (7!)', 5040], ['minutes in a day', 1440],
  ['seconds in an hour', 3600],
];
const TIME_QUANTITIES = QUANTITIES.filter(([label]) => /^(seconds|minutes|hours|days) /.test(label));

function pickQuantities(t, n, pool = QUANTITIES) {
  for (let tries = 0; tries < 50; tries++) {
    const picked = t.shuffle(pool).slice(0, n);
    const v = picked.map((q) => q[1]).sort((a, b) => a - b);
    if (v.every((x, i) => i === 0 || x / v[i - 1] >= 1.08)) return picked;
  }
  throw new QuestionError('No well-separated quantities');
}

// ---------- generators: category -> type -> (t) => puzzle ----------

const GENERATORS = {
  mathematics: {
    MULTIPLE_CHOICE(t) {
      if (t.int(0, 1)) {
        const p = t.one([5, 10, 15, 20, 25, 30, 40, 75]), base = 20 * t.int(2, 30), v = (p * base) / 100;
        return { kind: 'percent', prompt: `What is ${p}% of ${base}?`, choices: withDistractors(t, v, [v + 10, v - 5, v * 2, v + p, Math.round(v / 2), v + 1]), correct: v, explanation: `${p}% of ${base} = ${base} × ${p} / 100 = ${v}.`, difficulty: 'medium' };
      }
      const a = t.int(12, 99), b = t.int(3, 19), v = a * b;
      return { kind: 'arithmetic', prompt: `What is ${a} × ${b}?`, choices: withDistractors(t, v, [v + b, v - b, v + 10, v - 10, v + 1, v + a]), correct: v, explanation: `${a} × ${b} = ${fmt(v)}.`, difficulty: a * b > 600 ? 'medium' : 'easy' };
    },
    TRUE_FALSE(t) {
      const a = t.int(2, 20), b = t.int(2, 12), c = t.int(2, 12), right = a + b * c, wrong = (a + b) * c;
      const answer = t.int(0, 1) === 1;
      return { kind: 'order-of-operations', prompt: `${a} + ${b} × ${c} = ${answer ? right : wrong}.`, answer, explanation: `Multiplication comes first: ${b} × ${c} = ${b * c}, then ${a} + ${b * c} = ${right}.`, difficulty: 'easy' };
    },
    HIGHER_LOWER(t) {
      for (;;) {
        const x = t.int(11, 40), y = t.int(11, 40), z = t.int(11, 40);
        const [l, r] = [x * x, y * z];
        if (Math.abs(l - r) < 3) continue;
        const want = t.int(0, 1) ? 'larger' : 'smaller';
        const correct = (want === 'larger') === (l > r) ? `${x}²` : `${y} × ${z}`;
        return { kind: 'compare', prompt: `Which is ${want}?`, choices: t.shuffle([`${x}²`, `${y} × ${z}`]), correct, explanation: `${x}² = ${l} and ${y} × ${z} = ${r}.`, difficulty: Math.abs(l - r) < 40 ? 'hard' : 'medium' };
      }
    },
    RANKING(t) {
      for (;;) {
        const fr = Array.from({ length: 4 }, () => { const d = t.int(3, 12); return [t.int(1, d - 1), d]; });
        const labels = fr.map(([n, d]) => `${n}/${d}`);
        const vals = fr.map(([n, d]) => n / d);
        if (new Set(labels).size < 4 || new Set(vals.map((v) => v.toFixed(6))).size < 4) continue;
        const asc = t.int(0, 1) === 1;
        const order = labels.map((l, i) => [l, vals[i]]).sort((a, b) => (asc ? a[1] - b[1] : b[1] - a[1])).map((p) => p[0]);
        return { kind: 'fractions', prompt: `Rank these fractions from ${asc ? 'smallest to largest' : 'largest to smallest'}.`, choices: t.shuffle(labels), order, explanation: `In order: ${order.join(', ')}.`, difficulty: 'hard' };
      }
    },
    ESTIMATION(t) {
      const a = t.int(11, 49), b = t.int(11, 49);
      return { kind: 'mental-math', prompt: `What is ${a} × ${b}?`, answer: a * b, unit: 'number', explanation: `${a} × ${b} = ${fmt(a * b)}.`, difficulty: 'medium' };
    },
  },

  'logical-iq': {
    MULTIPLE_CHOICE(t) {
      const s = sequence(t), last = s.terms.at(-1), step = s.next - last;
      return { kind: 'sequence', prompt: `What comes next: ${s.terms.join(', ')}, …?`, choices: withDistractors(t, s.next, [s.next + 1, s.next - 1, last + step + 2, s.next + step, last * 2, s.next - 2]), correct: s.next, explanation: `${s.why}, so the next number is ${s.next}.`, difficulty: s.difficulty };
    },
    TRUE_FALSE(t) {
      const form = t.one(SYLLOGISMS), [a, b, c] = t.shuffle(NONSENSE);
      return { kind: 'syllogism', prompt: form.s(a, b, c), answer: form.valid, explanation: form.valid ? 'True. The conclusion follows from the two statements, whatever the words mean.' : 'False. Both statements can be true while the conclusion is false, so it does not have to follow.', difficulty: form.valid ? 'medium' : 'hard' };
    },
    HIGHER_LOWER(t) {
      const s = sequence(t), wrong = s.terms.at(-1) * 2 === s.next ? s.next + s.terms.at(-1) - s.terms.at(-2) : s.terms.at(-1) * 2;
      if (wrong === s.next) throw new QuestionError('Distractor equals answer');
      return { kind: 'sequence', prompt: `What comes next: ${s.terms.join(', ')}, …?`, choices: t.shuffle([String(s.next), String(wrong)]), correct: String(s.next), explanation: `${s.why}, so the next number is ${s.next}.`, difficulty: s.difficulty };
    },
    RANKING(t) {
      const trait = t.one(TRAITS), people = t.shuffle(NAMES).slice(0, 4); // people[0] has the most of the trait
      const clues = t.shuffle([0, 1, 2].map((i) => (t.int(0, 1) ? `${people[i]} is ${trait.more} than ${people[i + 1]}.` : `${people[i + 1]} is ${trait.less} than ${people[i]}.`)));
      const down = t.int(0, 1) === 1;
      const order = down ? people : [...people].reverse();
      return { kind: 'ordering', prompt: `${clues.join(' ')} Rank them from ${down ? trait.top : trait.bottom} to ${down ? trait.bottom : trait.top}.`, choices: t.shuffle(people), order, explanation: `Chaining the clues gives ${people.join(' > ')} (${trait.top} first).`, difficulty: 'medium' };
    },
    ESTIMATION(t) {
      const s = sequence(t);
      return { kind: 'sequence', prompt: `What number comes next: ${s.terms.join(', ')}, …?`, answer: s.next, unit: 'number', explanation: `${s.why}, so the next number is ${s.next}.`, difficulty: s.difficulty };
    },
  },

  visual: {
    MULTIPLE_CHOICE(t) {
      if (t.int(0, 2) === 0) {
        const arrows = ['⬆️', '➡️', '⬇️', '⬅️'], start = t.int(0, 3), turns = t.one([1, 2, 3]), cw = t.int(0, 1) === 1;
        const end = arrows[(start + (cw ? turns : 4 - turns)) % 4];
        return { kind: 'rotation', prompt: `Turn ${arrows[start]} by ${turns * 90}° ${cw ? 'clockwise' : 'anticlockwise'}. Which arrow do you get?`, choices: t.shuffle(arrows), correct: end, explanation: `${turns * 90}° ${cw ? 'clockwise' : 'anticlockwise'} is ${turns} quarter turn${turns > 1 ? 's' : ''}, ending at ${end}.`, difficulty: turns === 2 ? 'easy' : 'medium' };
      }
      const set = t.shuffle(SYMBOLS), unit = set.slice(0, t.int(2, 4)), shown = t.int(unit.length + 3, 9);
      const seq = Array.from({ length: shown }, (_, i) => unit[i % unit.length]);
      const next = unit[shown % unit.length];
      return { kind: 'pattern', prompt: `${seq.join(' ')} — which symbol comes next?`, choices: t.shuffle([...new Set([next, ...unit, ...set])].slice(0, 4)), correct: next, explanation: `The pattern repeats ${unit.join(' ')}, so ${next} comes next.`, difficulty: unit.length > 3 ? 'medium' : 'easy' };
    },
    TRUE_FALSE(t) {
      const kinds = t.shuffle(SYMBOLS).slice(0, 3), counts = kinds.map(() => t.int(2, 6)), items = row(t, kinds, counts);
      const claim = counts[0] + t.one([-1, 0, 0, 1]);
      return { kind: 'count', prompt: `${items.join(' ')} — this row has exactly ${claim} ${kinds[0]}.`, answer: claim === counts[0], explanation: `There are ${counts[0]} ${kinds[0]} in the row.`, difficulty: items.length > 13 ? 'medium' : 'easy' };
    },
    HIGHER_LOWER(t) {
      const kinds = t.shuffle(SYMBOLS).slice(0, 2), a = t.int(3, 8), b = a + t.one([-2, -1, 1, 2]);
      const items = row(t, kinds, [a, b]), more = a > b ? kinds[0] : kinds[1];
      return { kind: 'count', prompt: `${items.join(' ')} — which symbol appears more often?`, choices: t.shuffle(kinds), correct: more, explanation: `${kinds[0]} appears ${a} times and ${kinds[1]} appears ${b} times.`, difficulty: Math.abs(a - b) === 1 ? 'hard' : 'medium' };
    },
    RANKING(t) {
      const kinds = t.shuffle(SYMBOLS).slice(0, 4), counts = t.shuffle([1, 2, 3, 4]);
      const items = row(t, kinds, counts);
      const order = kinds.map((k, i) => [k, counts[i]]).sort((x, y) => y[1] - x[1]).map((p) => p[0]);
      return { kind: 'frequency', prompt: `${items.join(' ')} — rank the symbols from most to least frequent.`, choices: t.shuffle(kinds), order, explanation: `Counts: ${order.map((k) => `${k} ×${counts[kinds.indexOf(k)]}`).join(', ')}.`, difficulty: 'medium' };
    },
    ESTIMATION(t) {
      const kinds = t.shuffle(SYMBOLS).slice(0, 3), counts = kinds.map(() => t.int(3, 8)), items = row(t, kinds, counts);
      return { kind: 'count', prompt: `${items.join(' ')} — how many ${kinds[0]} are there?`, answer: counts[0], unit: 'number', explanation: `There are ${counts[0]} ${kinds[0]} in the row.`, difficulty: items.length > 15 ? 'hard' : 'medium' };
    },
  },

  estimation: {
    MULTIPLE_CHOICE(t) {
      const a = t.int(21, 98), b = t.int(21, 98), v = a * b;
      const near = Number(v.toPrecision(2));
      return { kind: 'closest', prompt: `Without a calculator: which is closest to ${a} × ${b}?`, choices: withDistractors(t, near, [Number((near * 10).toPrecision(2)), Number((near / 10).toPrecision(2)), Number((near * 3).toPrecision(2)), Number((near / 3).toPrecision(2))]).map(fmt), correct: fmt(near), explanation: `${a} × ${b} = ${fmt(v)}, closest to ${fmt(near)}.`, difficulty: 'easy' };
    },
    TRUE_FALSE(t) {
      const [[la, va], [lb, vb]] = pickQuantities(t, 2, TIME_QUANTITIES);
      return { kind: 'quantities', prompt: `There are more ${la} than ${lb}.`, answer: va > vb, explanation: `${la[0].toUpperCase()}${la.slice(1)}: ${fmt(va)}; ${lb}: ${fmt(vb)}.`, difficulty: Math.max(va, vb) / Math.min(va, vb) < 1.5 ? 'hard' : 'medium' };
    },
    HIGHER_LOWER(t) {
      const [[la, va], [lb, vb]] = pickQuantities(t, 2);
      return { kind: 'quantities', prompt: 'Which is bigger?', choices: [la, lb], correct: va > vb ? la : lb, explanation: `${la[0].toUpperCase()}${la.slice(1)} = ${fmt(va)}; ${lb} = ${fmt(vb)}.`, difficulty: Math.max(va, vb) / Math.min(va, vb) < 1.5 ? 'hard' : 'medium' };
    },
    RANKING(t) {
      const picked = pickQuantities(t, 4);
      const order = [...picked].sort((a, b) => b[1] - a[1]).map((q) => q[0]);
      return { kind: 'quantities', prompt: 'Rank these from biggest to smallest.', choices: picked.map((q) => q[0]), order, explanation: `${[...picked].sort((a, b) => b[1] - a[1]).map(([l, v]) => `${l} = ${fmt(v)}`).join('; ')}.`, difficulty: 'hard' };
    },
    ESTIMATION(t) {
      const pick = t.int(0, 2);
      if (pick === 0) {
        const a = t.int(120, 980), b = t.int(12, 99);
        return { kind: 'product', prompt: `Estimate ${a} × ${b}.`, answer: a * b, unit: 'number', explanation: `${a} × ${b} = ${fmt(a * b)}.`, difficulty: 'hard' };
      }
      const [unit, per, span] = t.one([['seconds', 3600, 'hours'], ['minutes', 1440, 'days'], ['hours', 168, 'weeks']]);
      const n = t.int(2, 12);
      return { kind: 'conversion', prompt: `How many ${unit} are in ${n} ${span}?`, answer: n * per, unit, explanation: `${n} × ${fmt(per)} = ${fmt(n * per)} ${unit}.`, difficulty: 'medium' };
    },
  },
};

export const PUZZLE_CATEGORIES = Object.keys(GENERATORS);
const numbersIn = (s) => (String(s).match(/\d[\d,]*(\.\d+)?/g) ?? []).map((x) => Number(x.replace(/,/g, '')));

/** spec: { mode: 'puzzle', type, category, seed } -> the same shape buildQuestion returns. */
export function buildPuzzle(spec) {
  const gen = GENERATORS[spec.category]?.[spec.type];
  if (!gen) throw new QuestionError(`No puzzles for ${spec.category}/${spec.type}`);
  const g = gen(tools(rngFrom(spec.seed)));
  const options = (g.choices ?? []).map((label, i) => ({ id: LETTERS[i], label: String(label) }));
  const idOf = (label) => options.find((o) => o.label === String(label))?.id;
  const answer = spec.type === 'RANKING' ? g.order.map(idOf) : 'correct' in g ? idOf(g.correct) : g.answer;
  if (answer === undefined || (Array.isArray(answer) && answer.includes(undefined))) throw new QuestionError('Answer missing from options');
  return {
    puzzle: true, kind: g.kind, options, answer, unit: g.unit ?? null, difficulty: g.difficulty,
    prompt: g.prompt, explanation: g.explanation, funFact: null,
    mention: [], noLeak: [], subjects: [], promptMustInclude: [],
    numbers: numbersIn(`${g.prompt} ${options.map((o) => o.label).join(' ')} ${g.explanation}`),
    factSnapshot: [],
  };
}

export const puzzleFingerprint = (spec, built) =>
  createHash('sha1').update([spec.type, 'puzzle', spec.category, built.prompt, ...built.options.map((o) => o.label).sort()].join('|')).digest('hex');
