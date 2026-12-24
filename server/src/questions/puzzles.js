// Computed puzzles for the categories that are not about real-world facts (maths, logic, visual, estimation).
// Every puzzle is rebuilt from { category, type, kind, seed }, so validation re-derives its answer exactly like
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

// ---------- shared generators ----------

// Four distinct options: the answer plus the first distinct candidates.
function optionsFrom(t, correct, candidates) {
  const out = [...new Set([correct, ...candidates].map(String))].slice(0, 4);
  if (out.length < 4) throw new QuestionError('Not enough distinct options');
  return t.shuffle(out);
}
const wholeNumbers = (list) => list.filter((n) => n > 0 && Number.isInteger(n));
const withDistractors = (t, correct, candidates) => optionsFrom(t, correct, wholeNumbers(candidates));
// The same puzzle with two options instead of four, for Higher or Lower.
const twoWay = (gen) => (t) => {
  const g = gen(t);
  return { ...g, choices: t.shuffle([g.correct, g.choices.find((c) => String(c) !== String(g.correct))]) };
};
// Draws until ok(value) holds, so generators never emit ties.
function until(make, ok) {
  for (let tries = 0; tries < 200; tries++) { const v = make(); if (ok(v)) return v; }
  throw new QuestionError('No suitable values');
}
const separated = (values, ratio) => [...values].sort((a, b) => a - b).every((x, i, v) => i === 0 || x / v[i - 1] >= ratio);
const capital = (s) => s[0].toUpperCase() + s.slice(1);

const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47];
// Each rule gives six terms; the last one is the answer.
const SEQUENCES = {
  square(t) { const k = t.int(1, 8); return [Array.from({ length: 6 }, (_, i) => (k + i) ** 2), `These are square numbers: ${k}², ${k + 1}², … so next is ${k + 5}²`, 'medium']; },
  cube(t) { const k = t.int(1, 4); return [Array.from({ length: 5 }, (_, i) => (k + i) ** 3), `These are cube numbers: ${k}³, ${k + 1}³, … so next is ${k + 4}³`, 'hard']; },
  prime(t) { const k = t.int(0, PRIMES.length - 6); return [PRIMES.slice(k, k + 6), 'These are prime numbers in order', 'medium']; },
  fibonacci(t) { const s = [t.int(1, 5)]; s.push(t.int(s[0] + 1, 9)); while (s.length < 6) s.push(s.at(-1) + s.at(-2)); return [s, 'Each number is the sum of the two before it', 'medium']; },
  alternate(t) { const up = t.int(4, 9), down = t.int(1, up - 1), s = [t.int(10, 40)]; while (s.length < 7) s.push(s.at(-1) + (s.length % 2 ? up : -down)); return [s, `The steps alternate: add ${up}, subtract ${down}`, 'hard']; },
  grow(t) { const d = t.int(1, 4), s = [t.int(1, 20)]; while (s.length < 6) s.push(s.at(-1) + d * s.length); return [s, `The gap grows by ${d} each time (${d}, ${2 * d}, ${3 * d}, …)`, 'hard']; },
  double(t) { const c = t.one([-1, 1, 2, 3]), s = [t.int(2, 9)]; while (s.length < 6) s.push(s.at(-1) * 2 + c); return [s, `Each number is double the one before, ${c > 0 ? 'plus' : 'minus'} ${Math.abs(c)}`, 'hard']; },
  interleaved(t) { const a = t.int(1, 12), b = t.int(20, 50), p = t.int(2, 6), q = t.int(2, 6); return [[a, b, a + p, b - q, a + 2 * p, b - 2 * q, a + 3 * p], `Two sequences take turns: one goes up by ${p}, the other goes down by ${q}`, 'expert']; },
};
function sequence(t) {
  const [all, why, difficulty] = SEQUENCES[t.one(Object.keys(SEQUENCES))](t);
  const next = all.at(-1), terms = all.slice(0, -1), last = terms.at(-1), step = next - last;
  return {
    prompt: `What comes next: ${terms.join(', ')}, …?`, correct: next, difficulty,
    choices: withDistractors(t, next, t.shuffle([next + 1, next - 1, last + (last - terms.at(-2)), next + step, last * 2, next + 2, next - 2])),
    explanation: `${why}, so the next number is ${next}.`,
  };
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function dayOfWeek(t) {
  const from = t.int(0, 6), n = until(() => t.int(10, 100), (x) => x % 7), ahead = t.int(0, 2) > 0;
  const right = DAYS[(((from + (ahead ? n : -n)) % 7) + 7) % 7];
  return {
    prompt: ahead ? `Today is ${DAYS[from]}. What day will it be in ${n} days?` : `Today is ${DAYS[from]}. What day was it ${n} days ago?`,
    choices: optionsFrom(t, right, t.shuffle(DAYS)), correct: right, difficulty: ahead && n < 40 ? 'medium' : 'hard',
    explanation: `${n} days is ${Math.floor(n / 7)} full week${n < 14 ? '' : 's'} and ${n % 7} more day${n % 7 > 1 ? 's' : ''}, so count ${n % 7} ${ahead ? 'on' : 'back'} from ${DAYS[from]}: ${right}.`,
  };
}

const WORDS = ['CAT', 'DOG', 'SUN', 'MAP', 'ICE', 'KEY', 'BUS', 'HAT', 'TEA', 'FOX', 'JAM', 'OWL', 'PEN', 'RED', 'SKY', 'YAK', 'LION', 'MOON', 'FISH', 'KITE'];
const shift = (word, by) => [...word].map((c) => String.fromCharCode(65 + ((c.charCodeAt(0) - 65 + by + 26) % 26))).join('');
function secretCode(t) {
  const [a, b] = t.shuffle(WORDS), by = t.one([-2, -1, 1, 2, 3]), right = shift(b, by), n = Math.abs(by);
  return {
    prompt: `In a secret code, ${a} is written ${shift(a, by)}. How is ${b} written?`,
    choices: optionsFrom(t, right, t.shuffle([shift(b, -by), shift(b, by + 1), shift(b, by - 1), [...right].reverse().join('')]).filter((w) => w !== b)),
    correct: right, difficulty: by === 1 ? 'medium' : 'hard',
    explanation: `Every letter moves ${n} place${n > 1 ? 's' : ''} ${by > 0 ? 'forward' : 'back'} in the alphabet, so ${b} becomes ${right}.`,
  };
}
function letterSequence(t) {
  const growing = t.int(0, 1) === 1, gap = growing ? 1 : t.int(2, 5), size = 5;
  const steps = [0]; for (let i = 1; i < size; i++) steps.push(steps.at(-1) + (growing ? i : gap));
  const start = t.int(0, 25 - steps.at(-1) - 1), letter = (n) => String.fromCharCode(65 + n), at = start + steps.at(-1);
  return {
    prompt: `Which letter comes next: ${steps.slice(0, -1).map((s) => letter(start + s)).join(', ')}, …?`,
    choices: optionsFrom(t, letter(at), t.shuffle([at - 1, at + 1, at - 2, at + 2].filter((n) => n < 26)).map(letter)), correct: letter(at), difficulty: growing ? 'hard' : 'medium',
    explanation: `${growing ? 'The jump grows by one letter each time' : `Each step moves ${gap} letters forward`}, so ${letter(at)} comes next.`,
  };
}

const NAMES = ['Asha', 'Bikash', 'Chen', 'Dawa', 'Elena', 'Farid', 'Gita', 'Hari', 'Ines', 'Jamal', 'Kiran', 'Leela'];
const TRAITS = [
  { more: 'taller', less: 'shorter', top: 'tallest', bottom: 'shortest' },
  { more: 'older', less: 'younger', top: 'oldest', bottom: 'youngest' },
  { more: 'faster', less: 'slower', top: 'fastest', bottom: 'slowest' },
];
// Two clues about three people, and a conclusion that does or doesn't follow.
const ORDER_CLAIMS = [
  { s: (a, b, c, x) => `${a} is ${x.more} than ${b}, and ${c} is ${x.less} than ${b}. So ${a} must be ${x.more} than ${c}.`, valid: true },
  { s: (a, b, c, x) => `${a} is ${x.less} than ${b}, and ${b} is ${x.less} than ${c}. So ${c} must be ${x.more} than ${a}.`, valid: true },
  { s: (a, b, c, x) => `${a} is ${x.more} than ${b}, and ${a} is ${x.more} than ${c}. So ${b} must be ${x.more} than ${c}.`, valid: false },
  { s: (a, b, c, x) => `${a} is ${x.less} than ${b}, and ${c} is ${x.less} than ${b}. So ${a} must be ${x.less} than ${c}.`, valid: false },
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
function symbolPosition(t) {
  const set = t.shuffle(SYMBOLS), size = t.int(3, 5), unit = set.slice(0, size), n = t.int(20, 99), right = unit[(n - 1) % size];
  return {
    prompt: `${unit.join(' ')} repeats forever. Which symbol is number ${n} in the row?`, choices: optionsFrom(t, right, [...unit, ...set]), correct: right, difficulty: size === 5 ? 'medium' : 'hard',
    explanation: `The pattern has ${size} symbols. ${n} = ${Math.floor(n / size)} × ${size} + ${n % size}, so it is the ${n % size ? `symbol in place ${n % size}` : 'last symbol'} of the pattern: ${right}.`,
  };
}

const ARROWS = ['⬆️', '➡️', '⬇️', '⬅️'];
function rotation(t) {
  const start = t.int(0, 3), turns = [0, 1].map(() => ({ q: t.int(1, 3), cw: t.int(0, 1) === 1 }));
  const net = (turns.reduce((n, x) => n + (x.cw ? x.q : -x.q), 0) + 8) % 4, end = ARROWS[(start + net) % 4];
  const say = turns.map((x) => `${x.q * 90}° ${x.cw ? 'clockwise' : 'anticlockwise'}`);
  return {
    text: `Turn ${ARROWS[start]} ${say[0]}, then ${say[1]}`, end, choices: t.shuffle(ARROWS), difficulty: turns.some((x) => x.q === 3) ? 'hard' : 'medium',
    explanation: `Together the two turns ${net ? `equal ${net * 90}° clockwise` : 'cancel out'}, so the arrow ends at ${end}.`,
  };
}

// Clock times on a ten-minute grid, where the angle between the hands is a whole number of degrees.
const clockAngle = ([h, m]) => { const a = Math.abs(30 * (h % 12) - 5.5 * m); return Math.min(a, 360 - a); };
const clockText = ([h, m]) => `${h}:${String(m).padStart(2, '0')}`;
const clockTime = (t) => until(() => [t.int(1, 12), t.int(0, 5) * 10], (x) => clockAngle(x) >= 20);
const clockWhy = (times) => `${times.map((x) => `${clockText(x)} is ${clockAngle(x)}°`).join(', ')}. The hour hand moves half a degree every minute.`;

// [name, faces, edges, corners]
const SOLIDS = [
  ['tetrahedron', 4, 6, 4], ['square-based pyramid', 5, 8, 5], ['triangular prism', 5, 9, 6], ['cube', 6, 12, 8], ['octahedron', 8, 12, 6], ['pentagonal prism', 7, 15, 10],
  ['hexagonal prism', 8, 18, 12], ['octagonal prism', 10, 24, 16], ['dodecahedron', 12, 30, 20], ['icosahedron', 20, 30, 12],
];
const SOLID_PARTS = ['faces', 'edges', 'corners'];
const partOf = (solid, part) => solid[SOLID_PARTS.indexOf(part) + 1];
const solidsWhy = (list, part) => `${capital(list.map((s) => `${s[0]}: ${partOf(s, part)}`).join(', '))} ${part}.`;
const pickSolids = (t, n) => until(() => ({ part: t.one(SOLID_PARTS), list: t.shuffle(SOLIDS).slice(0, n) }), ({ part, list }) => new Set(list.map((s) => partOf(s, part))).size === n);

// Letters whose usual capital form is unchanged by a mirror (left-right) or by a half turn.
const FLIPS = [
  { ask: (l) => `The capital letter ${l} looks the same in a mirror.`, same: 'AHIMOTUVWXY', yes: 'its left and right halves match', no: "its left and right halves don't match" },
  { ask: (l) => `The capital letter ${l} looks the same after a half turn.`, same: 'HINOSXZ', yes: 'turned upside down, it looks unchanged', no: 'turned upside down, it looks different' },
];

// Quantities with exactly computable values: [things, where, how many].
const COUNTS = [
  ['seconds', 'in an hour', 3600], ['seconds', 'in a day', 86400], ['seconds', 'in a week', 604800], ['seconds', 'in a 365-day year', 31536000],
  ['minutes', 'in a day', 1440], ['minutes', 'in a week', 10080], ['minutes', 'in a 365-day year', 525600], ['hours', 'in a week', 168], ['hours', 'in January', 744],
  ['hours', 'in a 365-day year', 8760], ['days', 'in four years, one of them a leap year', 1461], ['metres', 'in a marathon', 42195], ['feet', 'in a mile', 5280],
  ['inches', 'in a mile', 63360], ['squares of any size', 'on a chessboard', 204], ['four-digit PINs', 'to choose from', 10000], ['keys', 'on a standard piano', 88],
  ['pixels', 'on a 1920 × 1080 screen', 2073600], ['five-card hands', 'in a 52-card deck', 2598960], ['ways', 'to line up six people', 720], ['ways', 'to line up ten people', 3628800],
  ['ways', 'to order the letters of BRAIN', 120], ['possible results', 'when you flip ten coins', 1024], ['possible results', 'when you roll three dice', 216],
  ['cards', 'in 12 decks without jokers', 624], ['dots', 'on a pair of dice', 42], ['possible pairs', 'in a class of 30', 435], ['matches', 'in a 128-player knockout', 127],
];
const POWERS = [
  ['3 to the power of 7', 2187], ['5 to the power of 5', 3125], ['2 to the power of 15', 32768], ['the sum 1 + 2 + … + 100', 5050], ['12 × 12 × 12', 1728],
  ['99 squared', 9801], ['7 × 6 × 5 × 4 × 3 × 2 × 1', 5040], ['10 to the power of 6', 1000000], ['9 to the power of 4', 6561], ['15 × 15 × 15', 3375],
];
const QUANTITIES = [...COUNTS.map(([what, where, v]) => [`${what} ${where}`, v]), ...POWERS];
// Pairs stay within 20x of each other: piano keys against pixels is no contest.
const pickQuantities = (t, n, pool = QUANTITIES) => until(() => t.shuffle(pool).slice(0, n), (q) => {
  const v = q.map((x) => x[1]);
  return separated(v, 1.08) && (n > 2 || Math.max(...v) / Math.min(...v) <= 20);
});
const quantityLevel = (values) => (Math.max(...values) / Math.min(...values) < 3 ? 'hard' : 'medium');

// Everyday rates: something steady, and how much it adds up to.
const RATES = [
  { a: 60, b: 90, step: 5, per: 60, span: [2, 12, 'hours'], ask: (r, n) => `A heart beats ${r} times a minute. How many beats is that in ${n} hours?` },
  { a: 20, b: 60, step: 10, per: 60, span: [2, 12, 'hours'], ask: (r, n) => `A tap drips ${r} times a minute. How many drips is that in ${n} hours?` },
  { a: 200, b: 300, step: 25, per: 60, span: [2, 8, 'hours'], ask: (r, n) => `You read ${r} words a minute. How many words is that in ${n} hours?` },
  { a: 3, b: 9, step: 1, per: 365, span: [1, 5, 'years'], ask: (r, n) => `You spend $${r} a day on coffee. How many dollars is that in ${n === 1 ? 'one 365-day year' : `${n} years of 365 days`}?` },
  { a: 6000, b: 12000, step: 1000, per: 7, span: [2, 10, 'weeks'], ask: (r, n) => `You walk ${fmt(r)} steps a day. How many steps is that in ${n} weeks?` },
];
function rate(t) {
  const s = t.one(RATES), r = s.a + s.step * t.int(0, (s.b - s.a) / s.step), n = t.int(s.span[0], s.span[1]), v = r * s.per * n;
  return { prompt: s.ask(r, n), v, explanation: `${fmt(r)} × ${s.per} × ${n} = ${fmt(v)}.`, difficulty: 'hard' };
}

const POLYGONS = [[5, 'pentagon'], [6, 'hexagon'], [7, 'heptagon'], [8, 'octagon'], [9, 'nonagon'], [10, 'decagon'], [12, 'dodecagon']];
const PRICED = [['tent', 'lamp'], ['racket', 'ball'], ['jacket', 'scarf'], ['desk', 'stool'], ['guitar', 'tuner'], ['bike', 'helmet']];
// Speeds whose round-trip average is a whole number.
const ROUND_TRIPS = [[30, 60], [20, 30], [40, 60], [60, 90], [10, 15], [12, 24], [20, 60], [30, 45], [40, 120], [50, 75], [60, 120], [10, 40], [15, 30], [24, 40]];
const percentOf = (t) => { const p = 5 * t.int(2, 19), of = 20 * t.int(2, 20); return [`${p}% of ${of}`, (p * of) / 100]; };
const listValues = (pairs) => pairs.map(([l, v]) => `${l} = ${fmt(v)}`).join('; ');
// "A total of 4 comes from 1+3, 2+2, 3+1"
const diceWays = (total) => {
  const pairs = [];
  for (let a = 1; a <= 6; a++) if (total - a >= 1 && total - a <= 6) pairs.push(`${a}+${total - a}`);
  return `A total of ${total} comes from ${pairs.join(', ')}`;
};
const ranked = (t, pairs, asc) => ({ choices: t.shuffle(pairs.map((p) => p[0])), order: [...pairs].sort((a, b) => (asc ? a[1] - b[1] : b[1] - a[1])).map((p) => p[0]) });

// ---------- generators: category -> type -> kind -> (t) => puzzle ----------
// Several kinds per format, so one format never means one pattern. None may be too basic to publish.

const GENERATORS = {
  mathematics: {
    MULTIPLE_CHOICE: {
      'polygon-angles'(t) {
        const [n, name] = t.one(POLYGONS), v = (n - 2) * 180;
        return { prompt: `Draw any ${name}. What do its inside angles add up to?`, choices: withDistractors(t, v, [n * 180, (n - 1) * 180, (n - 3) * 180, n * 90, v + 90]).map((x) => `${x}°`), correct: `${v}°`, explanation: `A ${name} has ${n} sides and splits into ${n - 2} triangles of 180° each: ${n - 2} × 180° = ${v}°.`, difficulty: n > 6 ? 'hard' : 'medium' };
      },
      dice(t) {
        const total = t.int(2, 12), ways = 6 - Math.abs(total - 7);
        return { prompt: `You roll two ordinary dice. In how many of the 36 possible outcomes do they add up to ${total}?`, choices: withDistractors(t, ways, t.shuffle([1, 2, 3, 4, 5, 6, 7, 8])), correct: ways, explanation: `${diceWays(total)}: ${ways} of the 36 outcomes.`, difficulty: 'medium' };
      },
      'double-discount'(t) {
        const a = 10 * t.int(1, 5), b = 10 * t.int(1, 5), off = 100 - ((100 - a) * (100 - b)) / 100;
        return { prompt: `A shop takes ${a}% off, then another ${b}% off the reduced price. What is the total discount?`, choices: withDistractors(t, off, [a + b, off - 5, off + 3, off - 9]).map((x) => `${x}%`), correct: `${off}%`, explanation: `You pay ${100 - a}% of the price, then ${100 - b}% of that: ${100 - off}% in total, so ${off}% off, not ${a + b}%.`, difficulty: 'medium' };
      },
      'average-speed'(t) {
        const [a, b] = t.shuffle(t.one(ROUND_TRIPS)), v = (2 * a * b) / (a + b);
        return { prompt: `You drive somewhere at ${a} km/h and come back the same way at ${b} km/h. What is your average speed for the whole trip?`, choices: withDistractors(t, v, [(a + b) / 2, v + 2, v - 3, v + 8, v + 5]).map((x) => `${x} km/h`), correct: `${v} km/h`, explanation: `The slower leg takes longer, so it counts for more: 2 × ${a} × ${b} ÷ (${a} + ${b}) = ${v} km/h.`, difficulty: 'expert' };
      },
      'bat-and-ball'(t) {
        const [big, small] = t.one(PRICED), v = t.int(2, 15), more = 10 * t.int(2, 9), total = 2 * v + more;
        return { prompt: `A ${big} and a ${small} cost $${total} together. The ${big} costs $${more} more than the ${small}. How much is the ${small}?`, choices: withDistractors(t, v, [2 * v, v + 1, v + 3, 3 * v, v - 1]).map((x) => `$${x}`), correct: `$${v}`, explanation: `At $${v} for the ${small}, the ${big} is $${v + more}, and together they make $${total}.`, difficulty: 'hard' };
      },
      'work-rate'(t) {
        const n = t.int(3, 9), m = 10 * t.int(2, 10);
        return { prompt: `${n} machines make ${n} toys in ${n} minutes. How long do ${m} machines need to make ${m} toys?`, choices: withDistractors(t, n, [m, 2 * n, m / 2, m + n]).map((x) => `${x} minutes`), correct: `${n} minutes`, explanation: `Each machine needs ${n} minutes for one toy, so ${m} machines make ${m} toys in the same ${n} minutes.`, difficulty: 'hard' };
      },
    },
    TRUE_FALSE: {
      coins(t) {
        const n = t.int(4, 10), right = 2 ** n, answer = t.int(0, 1) === 1;
        return { prompt: `Flip ${n} fair coins. The chance that all of them land heads is 1 in ${fmt(answer ? right : 2 * n)}.`, answer, explanation: `Each coin halves the chance: 2 multiplied by itself ${n} times is ${fmt(right)}, so it's 1 in ${fmt(right)}.`, difficulty: 'medium' };
      },
      diagonals(t) {
        const [n, name] = t.one(POLYGONS), right = (n * (n - 3)) / 2, wrong = (n * (n - 1)) / 2, answer = t.int(0, 1) === 1;
        return { prompt: `A ${name} has exactly ${answer ? right : wrong} diagonals.`, answer, explanation: `Each of the ${n} corners connects to ${n - 3} non-neighbouring corners, and each diagonal is counted twice: ${n} × ${n - 3} ÷ 2 = ${right}.`, difficulty: 'hard' };
      },
      'up-then-down'(t) {
        const price = 100 * t.int(1, 9), p = 10 * t.int(1, 5), right = price - (price * p * p) / 10000, answer = t.int(0, 1) === 1;
        return { prompt: `A $${price} bike goes up ${p}% in price, then down ${p}%. It now costs $${answer ? right : price}.`, answer, explanation: `The ${p}% cut is taken from the higher price of $${price + (price * p) / 100}, so it ends at $${right}.`, difficulty: 'medium' };
      },
      divisible(t) {
        const d = t.one([3, 9]), answer = t.int(0, 1) === 1, n = d * t.int(40, 999) + (answer ? 0 : t.int(1, d - 1)), sum = [...String(n)].reduce((a, c) => a + Number(c), 0);
        return { prompt: `${fmt(n)} can be divided by ${d} with nothing left over.`, answer, explanation: `Its digits add up to ${sum}, which is ${answer ? '' : 'not '}a multiple of ${d}, so ${d} ${answer ? 'divides it exactly' : `leaves ${n % d} over`}.`, difficulty: d === 9 ? 'hard' : 'medium' };
      },
    },
    HIGHER_LOWER: {
      'dice-odds'(t) {
        const ways = (x) => 6 - Math.abs(x - 7), [a, b] = until(() => [t.int(2, 12), t.int(2, 12)], ([x, y]) => ways(x) !== ways(y)), want = t.int(0, 1) ? 'more' : 'less';
        const correct = (want === 'more') === (ways(a) > ways(b)) ? `A total of ${a}` : `A total of ${b}`;
        return { prompt: `Rolling two dice, which is ${want} likely?`, choices: t.shuffle([`A total of ${a}`, `A total of ${b}`]), correct, explanation: `${diceWays(a)}. ${diceWays(b)}.`, difficulty: Math.abs(ways(a) - ways(b)) === 1 ? 'hard' : 'medium' };
      },
      'percent-of'(t) {
        const pair = until(() => [percentOf(t), percentOf(t)], (p) => separated(p.map((x) => x[1]), 1.1) && p[0][1] / p[1][1] < 2.5 && p[1][1] / p[0][1] < 2.5), more = t.int(0, 1) === 1;
        return { prompt: `No calculator: which is ${more ? 'more' : 'less'}?`, choices: pair.map((p) => p[0]), correct: ranked(t, pair, !more).order[0], explanation: `${listValues(pair)}.`, difficulty: 'hard' };
      },
      'better-deal'(t) {
        const deals = until(() => [0, 1].map(() => { const n = t.int(3, 12), each = t.int(4, 14) / 4; return [`${n} for $${(n * each).toFixed(2)}`, each]; }), (d) => separated(d.map((x) => x[1]), 1.1) && d[0][0].split(' ')[0] !== d[1][0].split(' ')[0]);
        return { prompt: 'Same snack, two offers. Which one costs less per piece?', choices: deals.map((d) => d[0]), correct: ranked(t, deals, true).order[0], explanation: `${deals.map(([l, v]) => `${l} is $${v.toFixed(2)} each`).join('; ')}.`, difficulty: 'hard' };
      },
    },
    RANKING: {
      fractions(t) {
        const fr = until(() => Array.from({ length: 4 }, () => { const d = t.int(3, 12), n = t.int(1, d - 1); return [`${n}/${d}`, n / d]; }), (f) => separated(f.map((x) => x[1]), 1.02)), asc = t.int(0, 1) === 1, r = ranked(t, fr, asc);
        return { prompt: `Four friends each ate one of these fractions of a pizza. Rank them from ${asc ? 'smallest to largest' : 'largest to smallest'} share.`, ...r, explanation: `In order: ${r.order.join(', ')}.`, difficulty: 'hard' };
      },
      'percent-of'(t) {
        const four = until(() => Array.from({ length: 4 }, () => percentOf(t)), (p) => separated(p.map((x) => x[1]), 1.1)), asc = t.int(0, 1) === 1;
        return { prompt: `Rank these from ${asc ? 'smallest to largest' : 'largest to smallest'}, without a calculator.`, ...ranked(t, four, asc), explanation: `${listValues(four)}.`, difficulty: 'hard' };
      },
    },
    ESTIMATION: {
      handshakes(t) {
        const n = t.int(5, 30), v = (n * (n - 1)) / 2;
        return { prompt: `${n} people meet, and everyone shakes hands with everyone else once. How many handshakes is that?`, answer: v, unit: 'number', explanation: `Each of the ${n} people shakes ${n - 1} hands, and each handshake involves two people: ${n} × ${n - 1} ÷ 2 = ${fmt(v)}.`, difficulty: 'hard' };
      },
      diagonals(t) {
        const n = t.int(5, 20), v = (n * (n - 3)) / 2;
        return { prompt: `How many diagonals does a polygon with ${n} sides have?`, answer: v, unit: 'number', explanation: `Each of the ${n} corners connects to ${n - 3} non-neighbouring corners, counted twice: ${n} × ${n - 3} ÷ 2 = ${v}.`, difficulty: 'expert' };
      },
      'sum-to-n'(t) {
        const n = t.int(15, 100), v = (n * (n + 1)) / 2;
        return { prompt: `Add up every whole number from 1 to ${n}. What do you get?`, answer: v, unit: 'number', explanation: `Pair the ends: ${n} × ${n + 1} ÷ 2 = ${fmt(v)}.`, difficulty: 'hard' };
      },
      doubling(t) {
        const n = t.int(8, 20), v = 2 ** (n - 1);
        return { prompt: `Put 1 grain of rice on a square, 2 on the next, 4 on the next, and keep doubling. How many grains go on square ${n}?`, answer: v, unit: 'number', explanation: `Square ${n} has doubled ${n - 1} times: ${fmt(v)} grains.`, difficulty: n > 12 ? 'expert' : 'hard' };
      },
    },
  },

  'logical-iq': {
    MULTIPLE_CHOICE: { sequence, 'day-of-week': dayOfWeek, 'secret-code': secretCode, 'letter-sequence': letterSequence },
    TRUE_FALSE: {
      syllogism(t) {
        const form = t.one(SYLLOGISMS), [a, b, c] = t.shuffle(NONSENSE);
        return { prompt: form.s(a, b, c), answer: form.valid, explanation: form.valid ? 'True. The conclusion follows from the two statements, whatever the words mean.' : 'False. Both statements can be true while the conclusion is false, so it does not have to follow.', difficulty: form.valid ? 'medium' : 'hard' };
      },
      'ordering-claim'(t) {
        const form = t.one(ORDER_CLAIMS), [a, b, c] = t.shuffle(NAMES);
        return { prompt: form.s(a, b, c, t.one(TRAITS)), answer: form.valid, explanation: form.valid ? 'True. The two clues put all three people in one fixed order.' : 'False. The clues never compare those two people, so either could come first.', difficulty: 'medium' };
      },
    },
    HIGHER_LOWER: { sequence: twoWay(sequence), 'day-of-week': twoWay(dayOfWeek), 'secret-code': twoWay(secretCode), 'letter-sequence': twoWay(letterSequence) },
    RANKING: {
      ordering(t) {
        const trait = t.one(TRAITS), people = t.shuffle(NAMES).slice(0, 4); // people[0] has the most of the trait
        const clues = t.shuffle([0, 1, 2].map((i) => (t.int(0, 1) ? `${people[i]} is ${trait.more} than ${people[i + 1]}.` : `${people[i + 1]} is ${trait.less} than ${people[i]}.`)));
        const down = t.int(0, 1) === 1;
        return { prompt: `${clues.join(' ')} Rank them from ${down ? trait.top : trait.bottom} to ${down ? trait.bottom : trait.top}.`, choices: t.shuffle(people), order: down ? people : [...people].reverse(), explanation: `Chaining the clues gives ${people.join(' > ')} (${trait.top} first).`, difficulty: 'medium' };
      },
      ages(t) {
        const people = t.shuffle(NAMES).slice(0, 4);
        const ages = until(() => { const a = [t.int(20, 40)]; while (a.length < 4) a.push(a.at(-1) + t.int(2, 9) * (t.int(0, 1) ? 1 : -1)); return a; }, (a) => new Set(a).size === 4);
        const clues = [1, 2, 3].map((i) => `${people[i]} is ${Math.abs(ages[i] - ages[i - 1])} years ${ages[i] > ages[i - 1] ? 'older' : 'younger'} than ${people[i - 1]}.`);
        const asc = t.int(0, 1) === 1, r = ranked(t, people.map((p, i) => [p, ages[i]]), asc);
        return { prompt: `${clues.join(' ')} Rank them from ${asc ? 'youngest to oldest' : 'oldest to youngest'}.`, ...r, explanation: `If ${people[0]} is ${ages[0]}, then ${people.slice(1).map((p, i) => `${p} is ${ages[i + 1]}`).join(', ')}.`, difficulty: 'hard' };
      },
    },
    ESTIMATION: {
      'digit-count'(t) {
        const top = 50 * t.int(2, 20), d = t.int(1, 9);
        let v = 0; for (let i = 1; i <= top; i++) v += String(i).split(String(d)).length - 1;
        return { prompt: `You write out every whole number from 1 to ${fmt(top)}. How many times do you write the digit ${d}?`, answer: v, unit: 'number', explanation: `Counting the ones, tens and hundreds places, the digit ${d} appears ${fmt(v)} times.`, difficulty: 'expert' };
      },
      'grid-squares'(t) {
        const n = t.int(3, 12), v = (n * (n + 1) * (2 * n + 1)) / 6;
        return { prompt: `How many squares of any size can you find in a ${n} × ${n} grid?`, answer: v, unit: 'number', explanation: `Count each size: ${n}² small ones, then ${n - 1}² of the next size, down to 1 big one. That makes ${v}.`, difficulty: 'hard' };
      },
      'painted-cube'(t) {
        const n = t.int(4, 12), none = t.int(0, 1) === 1, k = n - 2, v = none ? k ** 3 : 6 * k ** 2;
        return { prompt: `A big cube is painted all over, then cut into ${n} × ${n} × ${n} small cubes. How many small cubes have ${none ? 'no paint at all' : 'paint on exactly one side'}?`, answer: v, unit: 'number', explanation: none ? `Only the hidden inside has no paint: ${k} × ${k} × ${k} = ${fmt(v)}.` : `Each of the 6 faces has ${k} × ${k} of them away from the edges: 6 × ${k * k} = ${fmt(v)}.`, difficulty: 'expert' };
      },
    },
  },

  visual: {
    MULTIPLE_CHOICE: {
      pattern(t) {
        const set = t.shuffle(SYMBOLS), unit = set.slice(0, 4), shown = t.int(7, 11), next = unit[shown % 4];
        const seq = Array.from({ length: shown }, (_, i) => unit[i % 4]);
        return { prompt: `${seq.join(' ')} — which symbol comes next?`, choices: t.shuffle(unit), correct: next, explanation: `The pattern repeats ${unit.join(' ')}, so ${next} comes next.`, difficulty: 'medium' };
      },
      'symbol-position': symbolPosition,
      rotation(t) { const r = rotation(t); return { prompt: `${r.text}. Which way does it point?`, choices: r.choices, correct: r.end, explanation: r.explanation, difficulty: r.difficulty }; },
      'symbol-grid'(t) {
        const set = t.shuffle(SYMBOLS), rows = t.shuffle([0, 1, 2]), at = [t.int(0, 2), t.int(0, 2)], cell = (r, c) => set[(rows[r] + c) % 3], right = cell(...at);
        const text = [0, 1, 2].map((r) => [0, 1, 2].map((c) => (r === at[0] && c === at[1] ? '❓' : cell(r, c))).join(' ')).join('\n');
        return { prompt: `${text}\nEvery row and column holds the same three symbols. What replaces the ❓?`, choices: t.shuffle(set.slice(0, 4)), correct: right, explanation: `Row ${at[0] + 1} and column ${at[1] + 1} are both missing only ${right}.`, difficulty: 'medium' };
      },
      'clock-mirror'(t) {
        const m = 5 * t.int(1, 11), h = t.int(1, 12), rh = ((11 - h + 12) % 12) || 12, right = clockText([rh, 60 - m]);
        const hour = (x) => ((x + 11) % 12) + 1;
        return { prompt: `In a mirror, a clock with no numbers seems to show ${clockText([h, m])}. What time is it really?`, choices: optionsFrom(t, right, [clockText([hour(rh + 1), 60 - m]), clockText([rh, m]), clockText([h, 60 - m]), clockText([hour(rh - 1), 60 - m]), clockText([hour(rh + 2), 60 - m])]), correct: right, explanation: `A mirror swaps left and right, so the real time and the mirror time add up to 12 hours: ${right}.`, difficulty: 'hard' };
      },
      solids(t) {
        const s = t.one(SOLIDS), part = t.one(SOLID_PARTS), v = partOf(s, part);
        return { prompt: `Picture ${/^[aeiou]/.test(s[0]) ? 'an' : 'a'} ${s[0]}. How many ${part} does it have?`, choices: withDistractors(t, v, [...SOLID_PARTS.map((p) => partOf(s, p)), v + 2, v - 2, v + 4]), correct: v, explanation: `It has ${s[1]} faces, ${s[2]} edges and ${s[3]} corners.`, difficulty: 'medium' };
      },
    },
    TRUE_FALSE: {
      rotation(t) {
        const r = rotation(t), answer = t.int(0, 1) === 1, shown = answer ? r.end : t.one(ARROWS.filter((a) => a !== r.end));
        return { prompt: `${r.text}. It now points ${shown}.`, answer, explanation: r.explanation, difficulty: r.difficulty };
      },
      'flipped-letter'(t) {
        const f = t.one(FLIPS), answer = t.int(0, 1) === 1, letter = t.one([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter((l) => f.same.includes(l) === answer));
        return { prompt: f.ask(letter), answer, explanation: `Picture the ${letter}: ${answer ? f.yes : f.no}.`, difficulty: 'medium' };
      },
      'clock-angle'(t) {
        const time = clockTime(t), v = clockAngle(time), answer = t.int(0, 1) === 1, shown = answer ? v : until(() => v + t.one([-30, -20, 20, 30]), (x) => x > 0 && x <= 180);
        return { prompt: `At ${clockText(time)}, the smaller angle between a clock's hands is ${shown}°.`, answer, explanation: clockWhy([time]), difficulty: time[1] ? 'expert' : 'medium' };
      },
      solids(t) {
        const { part, list: [a, b] } = pickSolids(t, 2);
        return { prompt: `A solid ${a[0]} has more ${part} than a solid ${b[0]}.`, answer: partOf(a, part) > partOf(b, part), explanation: solidsWhy([a, b], part), difficulty: 'medium' };
      },
    },
    HIGHER_LOWER: {
      'symbol-position': twoWay(symbolPosition),
      'clock-angle'(t) {
        const pair = until(() => [clockTime(t), clockTime(t)], (p) => Math.abs(clockAngle(p[0]) - clockAngle(p[1])) >= 15), wide = t.int(0, 1) === 1;
        return { prompt: `At which time is the angle between a clock's hands ${wide ? 'wider' : 'narrower'}?`, choices: pair.map(clockText), correct: ranked(t, pair.map((p) => [clockText(p), clockAngle(p)]), !wide).order[0], explanation: clockWhy(pair), difficulty: 'hard' };
      },
      solids(t) {
        const { part, list } = pickSolids(t, 2), more = t.int(0, 1) === 1;
        return { prompt: `Which solid shape has ${more ? 'more' : 'fewer'} ${part}?`, choices: list.map((s) => capital(s[0])), correct: ranked(t, list.map((s) => [capital(s[0]), partOf(s, part)]), !more).order[0], explanation: solidsWhy(list, part), difficulty: 'medium' };
      },
    },
    RANKING: {
      'clock-angle'(t) {
        const four = until(() => Array.from({ length: 4 }, () => clockTime(t)), (l) => { const a = l.map(clockAngle).sort((x, y) => x - y); return a.every((x, i) => i === 0 || x - a[i - 1] >= 15); }), asc = t.int(0, 1) === 1;
        return { prompt: `Rank these times by the angle between a clock's hands, ${asc ? 'narrowest to widest' : 'widest to narrowest'}.`, ...ranked(t, four.map((x) => [clockText(x), clockAngle(x)]), asc), explanation: clockWhy(four), difficulty: 'expert' };
      },
      solids(t) {
        const { part, list } = pickSolids(t, 4), asc = t.int(0, 1) === 1;
        return { prompt: `Rank these solid shapes from ${asc ? 'fewest to most' : 'most to fewest'} ${part}.`, ...ranked(t, list.map((s) => [capital(s[0]), partOf(s, part)]), asc), explanation: solidsWhy(list, part), difficulty: 'hard' };
      },
    },
    ESTIMATION: {
      'clock-angle'(t) {
        const time = clockTime(t), v = clockAngle(time);
        return { prompt: `At ${clockText(time)}, how many degrees is the smaller angle between a clock's hands?`, answer: v, unit: 'number', explanation: clockWhy([time]), difficulty: 'hard' };
      },
      'step-pyramid'(t) {
        const n = t.int(4, 15), v = (n * (n + 1) * (2 * n + 1)) / 6;
        return { prompt: `A step pyramid has 1 cube on top, then a 2 × 2 layer, then 3 × 3, down to ${n} × ${n}. How many cubes is that?`, answer: v, unit: 'number', explanation: `Add the layers 1 + 4 + 9 + … + ${n * n}: ${fmt(v)} cubes.`, difficulty: 'hard' };
      },
      'border-tiles'(t) {
        const a = t.int(8, 40), b = t.int(8, 40), v = 2 * (a + b) - 4;
        return { prompt: `A floor is ${a} square tiles long and ${b} tiles wide. How many tiles touch a wall?`, answer: v, unit: 'number', explanation: `Four walls give 2 × (${a} + ${b}) = ${2 * (a + b)}, minus the 4 corner tiles counted twice: ${v}.`, difficulty: 'medium' };
      },
    },
  },

  estimation: {
    MULTIPLE_CHOICE: {
      ballpark(t) {
        const [what, where, v] = t.one(COUNTS);
        return { prompt: `Gut feeling, no calculator: how many ${what} are there ${where}?`, choices: withDistractors(t, v, t.shuffle([v * 10, Math.round(v / 10), v * 3, Math.round(v / 3), v * 2])).map((n) => fmt(Number(n))), correct: fmt(v), explanation: `There are ${fmt(v)} ${what} ${where}.`, difficulty: 'medium' };
      },
      rate(t) {
        const { v, ...r } = rate(t);
        return { ...r, choices: withDistractors(t, v, t.shuffle([v * 10, v / 10, v * 3, Math.round(v / 3), v * 2])).map((n) => fmt(Number(n))), correct: fmt(v) };
      },
    },
    TRUE_FALSE: {
      quantities(t) {
        const [[la, va], [lb, vb]] = pickQuantities(t, 2, QUANTITIES.slice(0, COUNTS.length));
        return { prompt: `There are more ${la} than ${lb}.`, answer: va > vb, explanation: `${capital(la)}: ${fmt(va)}; ${lb}: ${fmt(vb)}.`, difficulty: quantityLevel([va, vb]) };
      },
    },
    HIGHER_LOWER: {
      quantities(t) {
        const two = pickQuantities(t, 2), more = t.int(0, 1) === 1;
        return { prompt: `Which number is ${more ? 'bigger' : 'smaller'}?`, choices: two.map((q) => q[0]), correct: ranked(t, two, !more).order[0], explanation: `${capital(listValues(two))}.`, difficulty: quantityLevel(two.map((q) => q[1])) };
      },
    },
    RANKING: {
      quantities(t) {
        const four = pickQuantities(t, 4), asc = t.int(0, 1) === 1;
        return { prompt: `Rank these from ${asc ? 'smallest to biggest' : 'biggest to smallest'}.`, ...ranked(t, four, asc), explanation: `${capital(listValues(four))}.`, difficulty: 'hard' };
      },
    },
    ESTIMATION: {
      conversion(t) {
        const [unit, per, span] = t.one([['seconds', 3600, 'hours'], ['minutes', 1440, 'days'], ['hours', 168, 'weeks']]), n = t.int(2, 12);
        return { prompt: `How many ${unit} are in ${n} ${span}?`, answer: n * per, unit, explanation: `${n} × ${fmt(per)} = ${fmt(n * per)} ${unit}.`, difficulty: 'medium' };
      },
      rate(t) { const { v, ...r } = rate(t); return { ...r, answer: v, unit: 'number' }; },
      ballpark(t) {
        const [what, where, v] = t.one(COUNTS);
        return { prompt: `How many ${what} are there ${where}?`, answer: v, unit: 'number', explanation: `There are ${fmt(v)} ${what} ${where}.`, difficulty: 'hard' };
      },
    },
  },
};

export const PUZZLE_CATEGORIES = Object.keys(GENERATORS);
export const puzzleKinds = (category, type) => Object.keys(GENERATORS[category]?.[type] ?? {});

// Too basic to be fun: easy puzzles and emoji counting. No longer made, but older ones may still be in the pool.
const BASIC_KINDS = ['count', 'frequency'];
export const isTooBasic = (built) => built.difficulty === 'easy' || BASIC_KINDS.includes(built.kind);
// Easy questions of any kind (facts too) are never served.
export const NOT_TOO_BASIC = { $nor: [{ difficulty: 'easy' }, { subjectType: 'puzzle', predicate: { $in: BASIC_KINDS } }] };
const numbersIn = (s) => (String(s).match(/\d[\d,]*(\.\d+)?/g) ?? []).map((x) => Number(x.replace(/,/g, '')));

/** spec: { mode: 'puzzle', type, category, kind, seed } -> the same shape buildQuestion returns. No kind = any. */
export function buildPuzzle(spec) {
  const kinds = puzzleKinds(spec.category, spec.type);
  const t = tools(rngFrom(spec.seed));
  const kind = spec.kind ?? t.one(kinds);
  if (!kinds.includes(kind)) throw new QuestionError(`No puzzles for ${spec.category}/${spec.type}/${kind}`);
  const g = GENERATORS[spec.category][spec.type][kind](t);
  const options = (g.choices ?? []).map((label, i) => ({ id: LETTERS[i], label: String(label) }));
  const idOf = (label) => options.find((o) => o.label === String(label))?.id;
  const answer = spec.type === 'RANKING' ? g.order.map(idOf) : 'correct' in g ? idOf(g.correct) : g.answer;
  if (answer === undefined || (Array.isArray(answer) && answer.includes(undefined))) throw new QuestionError('Answer missing from options');
  return {
    puzzle: true, kind, options, answer, unit: g.unit ?? null, difficulty: g.difficulty,
    prompt: g.prompt, explanation: g.explanation, funFact: null,
    mention: [], noLeak: [], subjects: [], promptMustInclude: [],
    numbers: numbersIn(`${g.prompt} ${options.map((o) => o.label).join(' ')} ${g.explanation}`),
    factSnapshot: [],
  };
}

export const puzzleFingerprint = (spec, built) =>
  createHash('sha1').update([spec.type, 'puzzle', spec.category, built.prompt, ...built.options.map((o) => o.label).sort()].join('|')).digest('hex');
