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

const POLYGONS = [[5, 'pentagon'], [6, 'hexagon'], [7, 'heptagon'], [8, 'octagon'], [9, 'nonagon'], [10, 'decagon'], [12, 'dodecagon']];
// "A total of 4 comes from 1+3, 2+2, 3+1"
const diceWays = (total) => {
  const pairs = [];
  for (let a = 1; a <= 6; a++) if (total - a >= 1 && total - a <= 6) pairs.push(`${a}+${total - a}`);
  return `A total of ${total} comes from ${pairs.join(', ')}`;
};

// ---------- generators: category -> type -> (t) => puzzle ----------

const GENERATORS = {
  mathematics: {
    // Everyday maths and curiosities, not drills: discounts, polygons, dice and handshakes.
    MULTIPLE_CHOICE(t) {
      const pick = t.int(0, 2);
      if (pick === 0) {
        const price = 20 * t.int(2, 25), p = t.one([10, 15, 20, 25, 30, 40, 50]), off = (price * p) / 100, v = price - off;
        return { kind: 'discount', prompt: `A jacket costs $${price}. The shop takes ${p}% off. What do you pay?`, choices: withDistractors(t, v, [price - p, off, v - 10, v + 10, price - 2 * p, v + p]), correct: v, explanation: `${p}% of $${price} is $${off}, so you pay $${price} − $${off} = $${v}.`, difficulty: 'easy' };
      }
      if (pick === 1) {
        const [n, name] = t.one(POLYGONS), v = (n - 2) * 180;
        return { kind: 'polygon-angles', prompt: `Draw any ${name}. What do its inside angles add up to?`, choices: withDistractors(t, v, [n * 180, (n - 1) * 180, (n - 3) * 180, n * 90, v + 90]).map((x) => `${x}°`), correct: `${v}°`, explanation: `A ${name} has ${n} sides and splits into ${n - 2} triangles of 180° each: ${n - 2} × 180° = ${v}°.`, difficulty: n > 6 ? 'hard' : 'medium' };
      }
      const total = t.int(2, 12), ways = 6 - Math.abs(total - 7);
      return { kind: 'dice', prompt: `You roll two ordinary dice. In how many of the 36 possible outcomes do they add up to ${total}?`, choices: withDistractors(t, ways, [1, 2, 3, 4, 5, 6, 7, 8].filter((x) => x !== ways)), correct: ways, explanation: `${diceWays(total)}: ${ways} of the 36 outcomes.`, difficulty: total === 7 ? 'easy' : 'medium' };
    },
    TRUE_FALSE(t) {
      if (t.int(0, 1)) {
        const n = t.int(2, 6), right = 2 ** n, wrong = 2 * n, answer = t.int(0, 1) === 1;
        return { kind: 'coins', prompt: `Flip ${n} fair coins. The chance that all of them land heads is 1 in ${answer ? right : wrong}.`, answer, explanation: `Each coin halves the chance: 2 multiplied by itself ${n} times is ${right}, so it's 1 in ${right}.`, difficulty: n > 3 ? 'medium' : 'easy' };
      }
      const [n, name] = t.one(POLYGONS), right = (n * (n - 3)) / 2, wrong = (n * (n - 1)) / 2, answer = t.int(0, 1) === 1;
      return { kind: 'diagonals', prompt: `A ${name} has exactly ${answer ? right : wrong} diagonals.`, answer, explanation: `Each of the ${n} corners connects to ${n - 3} non-neighbouring corners, and each diagonal is counted twice: ${n} × ${n - 3} ÷ 2 = ${right}.`, difficulty: 'hard' };
    },
    HIGHER_LOWER(t) {
      for (;;) {
        const a = t.int(2, 12), b = t.int(2, 12), [wa, wb] = [a, b].map((x) => 6 - Math.abs(x - 7));
        if (wa === wb) continue;
        const want = t.int(0, 1) ? 'more' : 'less';
        const correct = (want === 'more') === (wa > wb) ? `A total of ${a}` : `A total of ${b}`;
        return { kind: 'dice-odds', prompt: `Rolling two dice, which is ${want} likely?`, choices: t.shuffle([`A total of ${a}`, `A total of ${b}`]), correct, explanation: `${diceWays(a)}. ${diceWays(b)}.`, difficulty: Math.abs(wa - wb) === 1 ? 'hard' : 'medium' };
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
        return { kind: 'fractions', prompt: `Four friends each ate one of these fractions of a pizza. Rank them from ${asc ? 'smallest to largest' : 'largest to smallest'} share.`, choices: t.shuffle(labels), order, explanation: `In order: ${order.join(', ')}.`, difficulty: 'hard' };
      }
    },
    ESTIMATION(t) {
      if (t.int(0, 1)) {
        const n = t.int(5, 30), v = (n * (n - 1)) / 2;
        return { kind: 'handshakes', prompt: `${n} people meet, and everyone shakes hands with everyone else once. How many handshakes is that?`, answer: v, unit: 'number', explanation: `Each of the ${n} people shakes ${n - 1} hands, and each handshake involves two people: ${n} × ${n - 1} ÷ 2 = ${fmt(v)}.`, difficulty: 'hard' };
      }
      const n = t.int(5, 20), v = (n * (n - 3)) / 2;
      return { kind: 'diagonals', prompt: `How many diagonals does a polygon with ${n} sides have?`, answer: v, unit: 'number', explanation: `Each of the ${n} corners connects to ${n - 3} non-neighbouring corners, counted twice: ${n} × ${n - 3} ÷ 2 = ${v}.`, difficulty: 'expert' };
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
      const [[label, v]] = pickQuantities(t, 1);
      return { kind: 'ballpark', prompt: `Gut feeling, no calculator: roughly how big is ${label}?`, choices: withDistractors(t, v, [v * 10, Math.round(v / 10), v * 3, Math.round(v / 3), v * 2]).map(fmt), correct: fmt(v), explanation: `${label[0].toUpperCase()}${label.slice(1)} = ${fmt(v)}.`, difficulty: 'medium' };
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
      const [unit, per, span] = t.one([['seconds', 3600, 'hours'], ['minutes', 1440, 'days'], ['hours', 168, 'weeks']]);
      const n = t.int(2, 12);
      return { kind: 'conversion', prompt: `How many ${unit} are in ${n} ${span}?`, answer: n * per, unit, explanation: `${n} × ${fmt(per)} = ${fmt(n * per)} ${unit}.`, difficulty: 'medium' };
    },
  },
};

export const PUZZLE_CATEGORIES = Object.keys(GENERATORS);

// Too basic to be fun: emoji counting and the easy puzzles (2, 4, 8, 16…, coin flips, simple discounts).
const BASIC_KINDS = ['count', 'frequency'];
export const isTooBasic = (built) => built.difficulty === 'easy' || BASIC_KINDS.includes(built.kind);
// Easy questions of any kind (facts too) are never served.
export const NOT_TOO_BASIC = { $nor: [{ difficulty: 'easy' }, { subjectType: 'puzzle', predicate: { $in: BASIC_KINDS } }] };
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
