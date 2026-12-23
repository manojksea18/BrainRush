// Turns a question spec + verified facts into answer, options, difficulty and draft wording.
// Pure and deterministic: generation and validation both call it, so answers are always
// derived from source data by code, never by the language model.
import { createHash } from 'node:crypto';

export class QuestionError extends Error {}

const num = (v) => v.toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) < 1 ? 3 : 2 }); // 0.138, not 0.14
const SUFFIX = {
  km2: ' km²', m: ' m', km: ' km', d: ' days', years: ' years', pct: '%',
  per1000: ' per thousand live births', births: ' births per woman', perkm2: ' people per km²',
  ly: ' light-years', earthRadii: ' times the width of Earth',
};
const capital = (s) => s[0].toUpperCase() + s.slice(1);
export const formatValue = (v, unit) => `${num(v)}${SUFFIX[unit] ?? ''}`;
export const yearOf = (f) => (f.validFrom ? new Date(f.validFrom).getUTCFullYear() : null);

const sized = (noun) => ({
  kind: 'number',
  comparative: { max: 'larger', min: 'smaller' },
  superlative: { max: 'largest', min: 'smallest' },
  hl: [
    (c, y) => `Which ${y ? 'had' : 'has'} the ${c} ${noun}${y ? ` in ${y}` : ''}?`,
    (c, y) => `Side by side: which one ${y ? 'had' : 'has'} the ${c} ${noun}${y ? ` in ${y}` : ''}?`,
  ],
  mc: (s, y) => `Which of these ${y ? 'had' : 'has'} the ${s} ${noun}${y ? ` in ${y}` : ''}?`,
  rank: (s, l, y) => `Rank these from ${s} to ${l} ${noun}${y ? ` (${y})` : ''}.`,
  claim: (a, c, b, y) => `${a} ${y ? 'had' : 'has'} a ${c} ${noun} than ${b}${y ? ` in ${y}` : ''}.`,
});

// World Bank indicators: yearly, so always asked about one year. Its list includes territories
// (Bermuda, Greenland), so the wording never calls them all countries.
const indicator = (noun, { ask, state, margin = 0.08 }) => ({
  kind: 'number', margin, timeSeries: true,
  comparative: { max: 'higher', min: 'lower' },
  superlative: { max: 'highest', min: 'lowest' },
  hl: [(c, y) => `Which had the ${c} ${noun} in ${y}?`, (c, y) => `Look back to ${y}: which had the ${c} ${noun}?`],
  mc: (s, y) => `Which of these had the ${s} ${noun} in ${y}?`,
  rank: (s, l, y) => `Rank these from ${s} to ${l} ${noun} (${y}).`,
  claim: (a, c, b, y) => `${a} had a ${c} ${noun} than ${b} in ${y}.`,
  ask, state,
});

const toFrom = (word) => (/^(closer|nearest)$/.test(word) ? 'to' : 'from'); // "closer to Earth", "farther from Earth"

// Fact -> answer questions. level: difficulty of the multiple-choice version (true/false is a step easier).
const EASIER = { expert: 'hard', hard: 'medium', medium: 'easy', easy: 'easy' };
// ask and hl may be a list of wordings; spec.variant picks one (missing = the first).
const say = (wording, variant = 0) => (Array.isArray(wording) ? wording[variant % wording.length] : wording);
export const wordings = (predicate) => Math.max(...['ask', 'hl'].map((k) => [PREDICATES[predicate][k]].flat().length));
// "The Amazon River", but "Yangtze".
const river = (name) => (/ River$/.test(name) ? `the ${name}` : name);
// Wikidata files battles under a war or one campaign of it, so one name covers both: "Eastern Front" and
// "World War II" must never be offered as different answers.
const WARS = [
  [/^Eastern Front$/, 'World War II'],
  [/Coalition$|^French Revolutionary Wars$|^Napoleonic Wars$|^French invasion of Russia$/, 'French Revolutionary and Napoleonic Wars'],
  [/Persian invasion of Greece$/, 'Greco-Persian Wars'],
  [/^(Byzantine|Hungarian)–Ottoman|^Ottoman/, 'Ottoman wars'],
  [/^Muslim conquest of the Levant$/, 'Arab–Byzantine wars'],
];
const theWar = (name) => (/^(World War|Caesar)/.test(name) ? name : `the ${name}`);
const war = (name) => WARS.find(([re]) => re.test(name))?.[1] ?? name;
const entity = (level, ask, assert, state, extra = {}) => ({ kind: 'entity', level, ask, assert, state, ...extra });

export const PREDICATES = {
  area: {
    ...sized('area'), margin: 0.1,
    ask: (s) => `What is the area of ${s}, in km²?`,
    state: (f) => `${f.subject} covers ${formatValue(f.numericalValue, f.unit)}`,
  },
  population: {
    ...sized('population'), margin: 0.1, timeSeries: true,
    ask: (s, y) => `What was the population of ${s} in ${y}?`,
    state: (f) => `${f.subject} had a population of ${formatValue(f.numericalValue, f.unit)} in ${yearOf(f)}`,
  },
  elevation: {
    kind: 'number', margin: 0.01,
    comparative: { max: 'higher', min: 'lower' },
    superlative: { max: 'highest', min: 'lowest' },
    hl: (c) => `Which mountain is ${c}?`,
    mc: (s) => `Which of these mountains is the ${s}?`,
    rank: (s, l) => `Rank these mountains from ${s} to ${l}.`,
    claim: (a, c, b) => `${a} is ${c} than ${b}.`,
    ask: (s) => `How high is ${s} above sea level, in metres?`,
    state: (f) => `${f.subject} rises to ${formatValue(f.numericalValue, f.unit)} above sea level`,
  },
  height: {
    kind: 'number', margin: 0.05,
    comparative: { max: 'taller', min: 'shorter' },
    superlative: { max: 'tallest', min: 'shortest' },
    hl: (c) => `Which skyscraper is ${c}?`,
    mc: (s) => `Which of these skyscrapers is the ${s}?`,
    rank: (s, l) => `Rank these skyscrapers from ${s} to ${l}.`,
    claim: (a, c, b) => `${a} is ${c} than ${b}.`,
    ask: (s) => `How tall is ${s}, in metres?`,
    state: (f) => `${f.subject} is ${formatValue(f.numericalValue, f.unit)} tall`,
  },
  length: {
    kind: 'number', margin: 0.08,
    comparative: { max: 'longer', min: 'shorter' },
    superlative: { max: 'longest', min: 'shortest' },
    hl: (c) => `Which river is ${c}?`,
    mc: (s) => `Which of these rivers is the ${s}?`,
    rank: (s, l) => `Rank these rivers from ${s} to ${l}.`,
    claim: (a, c, b) => `${capital(river(a))} is ${c} than ${river(b)}.`,
    ask: (s) => `How long is ${river(s)}, in kilometres?`,
    state: (f) => `${capital(river(f.subject))} is ${formatValue(f.numericalValue, f.unit)} long`,
  },
  orbitalPeriod: {
    kind: 'number', margin: 0.1,
    comparative: { max: 'longer', min: 'less time' },
    superlative: { max: 'longest', min: 'shortest' },
    hl: (c) => `Which takes ${c} to orbit the Sun?`,
    mc: (s) => `Which of these takes the ${s} time to orbit the Sun?`,
    rank: (s, l) => `Rank these from ${s} to ${l} time to orbit the Sun.`,
    claim: (a, c, b) => `${a} takes ${c} to orbit the Sun than ${b}.`,
    ask: (s) => `How many days does ${s} take to orbit the Sun?`,
    state: (f) => `${f.subject} orbits the Sun once every ${formatValue(f.numericalValue, f.unit)}`,
  },
  atomicNumber: {
    kind: 'number', margin: 0.1, answerUnit: 'number', // "count" would read as "people" in the game
    comparative: { max: 'higher', min: 'lower' },
    superlative: { max: 'highest', min: 'lowest' },
    hl: (c) => `Which element has the ${c} atomic number?`,
    mc: (s) => `Which of these elements has the ${s} atomic number?`,
    rank: (s, l) => `Rank these elements from ${s} to ${l} atomic number.`,
    claim: (a, c, b) => `${capital(a)} has a ${c} atomic number than ${b}.`,
    ask: (s) => `What is the atomic number of ${s}?`,
    state: (f) => `${capital(f.subject)} has atomic number ${formatValue(f.numericalValue, f.unit)}`,
  },
  yearLength: {
    kind: 'number', margin: 0.1,
    comparative: { max: 'longer', min: 'shorter' },
    superlative: { max: 'longest', min: 'shortest' },
    hl: (c) => `Which exoplanet has the ${c} year?`,
    mc: (s) => `Which of these exoplanets has the ${s} year?`,
    rank: (s, l) => `Rank these exoplanets from ${s} to ${l} year.`,
    claim: (a, c, b) => `A year on ${a} is ${c} than a year on ${b}.`,
    ask: (s) => `How many Earth days does it take ${s} to orbit its star once?`,
    state: (f) => `${f.subject} orbits its star once every ${formatValue(f.numericalValue, f.unit)}`,
  },
  distanceFromEarth: {
    kind: 'number', margin: 0.1,
    comparative: { max: 'farther', min: 'closer' },
    superlative: { max: 'farthest', min: 'nearest' },
    hl: (c) => `Which exoplanet is ${c} ${toFrom(c)} Earth?`,
    mc: (s) => `Which of these exoplanets is the ${s} ${toFrom(s)} Earth?`,
    rank: (s, l) => `Rank these exoplanets from ${s} to ${l} from Earth.`,
    claim: (a, c, b) => `${a} is ${c} ${toFrom(c)} Earth than ${b}.`,
    ask: (s) => `How far is ${s} from Earth, in light-years?`,
    state: (f) => `${f.subject} is about ${formatValue(f.numericalValue, f.unit)} from Earth`,
  },
  planetRadius: {
    kind: 'number', margin: 0.1, answerUnit: 'earthRadii',
    comparative: { max: 'wider', min: 'narrower' },
    superlative: { max: 'widest', min: 'narrowest' },
    hl: (c) => `Which exoplanet is ${c}?`,
    mc: (s) => `Which of these exoplanets is the ${s}?`,
    rank: (s, l) => `Rank these exoplanets from ${s} to ${l}.`,
    claim: (a, c, b) => `${a} is ${c} than ${b}.`,
    ask: (s) => `How many times wider than Earth is ${s}?`,
    state: (f) => `${f.subject} is ${formatValue(f.numericalValue, f.unit)}`,
  },
  capital: {
    kind: 'entity',
    ask: [(s) => `What is the capital of ${s}?`, (s) => `Which city is the capital of ${s}?`, (s) => `You land in ${s} and head for the capital. Which city is it?`],
    assert: (o, s) => `${o} is the capital of ${s}.`,
    state: (f) => `The capital of ${f.subject} is ${f.object}`,
  },
  currency: {
    kind: 'entity',
    // "Zambian Kwacha" would give Zambia away, so options show only the money's own name.
    label: (o) => (/sterling/.test(o) ? 'pound' : o.split(' ').at(-1).toLowerCase()),
    ask: [(s) => `What is the official currency of ${s}?`, (s) => `You're paying in cash in ${s}. What do you hand over?`, (s) => `Prices in the shops of ${s} are written in which currency?`],
    assert: (o, s) => `The official currency of ${s} is the ${o}.`,
    state: (f) => `The official currency of ${f.subject} is the ${f.object}`,
  },
  locatedIn: {
    kind: 'entity',
    ask: [(s) => `In which country is the World Heritage Site ${s}?`, (s) => `Which country would you visit to see this World Heritage Site: ${s}?`, (s) => `${s} is a World Heritage Site. Where is it?`],
    assert: (o, s) => `The World Heritage Site ${s} is in ${o}.`,
    state: (f) => `${f.subject} is a World Heritage Site in ${f.object}`,
  },
  redListStatus: {
    kind: 'entity',
    ask: [(s) => `What is the IUCN Red List status of the ${s}?`, (s) => `How at risk is the ${s}, according to the IUCN Red List?`],
    assert: (o, s) => `The ${s} is listed as "${o}" on the IUCN Red List.`,
    state: (f) => `The ${f.subject} is listed as "${f.object}" on the IUCN Red List`,
  },
  winner: entity('medium',
    [(s) => `Football fans, think back: who lifted the trophy at the ${s}?`, (s) => `Which team won the ${s}?`, (s) => `Who were the champions of the ${s}?`],
    (o, s) => `${o} won the ${s}.`,
    (f) => `${f.object} won the ${f.subject}`),
  hostCity: entity('medium',
    [(s) => `The Olympic flame was lit for the ${s}. Which city was the host?`, (s) => `Which city hosted the ${s}?`, (s) => `Where in the world were the ${s} held?`],
    (o, s) => `${o} hosted the ${s}.`,
    (f) => `${f.object} hosted the ${f.subject}`),
  sport: entity('easy',
    [(s) => `${s} became a household name in which sport?`, (s) => `Which sport made ${s} famous?`, (s) => `What is ${s}'s sport?`],
    (o, s) => `${s} made their name in ${o}.`,
    (f) => `${f.subject} is famous for ${f.object}`,
    { label: (o) => ({ 'auto racing': 'motor racing', 'Formula One': 'motor racing', 'competitive swimming': 'swimming', 'association football': 'football' })[o] ?? o, not: ['wd:Q5912', 'wd:Q36591', 'wd:Q37327', 'wd:Q23505', 'wd:Q169963'] }), // famous, but not for sport: Duchamp, Nabokov, Beckett, Bush, Statham
  developer: entity('medium',
    [(s) => `Who is behind ${s}? Pick the developer.`, (s) => `Who developed ${s}?`, (s) => `${s} was created by which developer?`],
    (o, s) => `${s} was developed by ${o}.`,
    (f) => `${f.subject} was developed by ${f.object}`),
  author: entity('medium',
    [(s) => `Bookworm check: who wrote "${s}"?`, (s) => `Who is the author of "${s}"?`, (s) => `Whose name is on the cover of "${s}"?`],
    (o, s) => `"${s}" was written by ${o}.`,
    (f) => `"${f.subject}" was written by ${f.object}`),
  director: entity('medium',
    [(s) => `Lights, camera, action! Who directed "${s}"?`, (s) => `Who sat in the director's chair for "${s}"?`, (s) => `"${s}" is the work of which director?`],
    (o, s) => `"${s}" was directed by ${o}.`,
    (f) => `"${f.subject}" was directed by ${f.object}`),
  headquarters: entity('hard',
    [(s) => `If you wanted to visit the headquarters of ${s}, which city would you travel to?`, (s) => `${s}: in which city are its headquarters?`],
    (o, s) => `${s} has its headquarters in ${o}.`,
    (f) => `${f.subject} has its headquarters in ${f.object}`),
  highestPoint: entity('hard',
    [(s) => `Climbers, this one's for you: what is the highest point in ${s}?`, (s) => `What is the highest point in ${s}?`, (s) => `You can't climb any higher in ${s}. Where are you standing?`],
    (o, s) => `${o} is the highest point in ${s}.`,
    (f) => `The highest point in ${f.subject} is ${f.object}`),
  continent: entity('easy',
    [(s) => `Spin the globe: on which continent will you find ${s}?`, (s) => `Which continent is ${s} on?`],
    (o, s) => `${s} is in ${o}.`,
    (f) => `${f.subject} is in ${f.object}`),
  partOfConflict: entity('expert',
    [(s) => `History buffs: the ${s} was fought as part of which conflict?`, (s) => `Which war does the ${s} belong to?`, (s) => `The ${s} was a clash in which conflict?`],
    (o, s) => `The ${s} was part of ${theWar(o)}.`,
    (f) => `The ${f.subject} was part of ${theWar(f.object)}`, { label: war }),
  symbol: entity('medium',
    [(s) => `On the periodic table, which symbol stands for ${s}?`, (s) => `What is the chemical symbol for ${s}?`, (s) => `Which symbol do chemists write for ${s}?`],
    (o, s) => `${o} is the chemical symbol for ${s}.`,
    (f) => `The chemical symbol for ${f.subject} is ${f.object}`),
  meaning: entity('medium',
    [(s) => `You've probably experienced it: what does the "${s}" describe?`, (s) => `Psychologists talk about the "${s}". What is it?`],
    (o, s) => `The "${s}" describes this: ${o}.`,
    (f) => `The "${f.subject}" describes this: ${f.object}`),
  lifeExpectancy: indicator('life expectancy at birth', {
    margin: 0.03,
    ask: (s, y) => `How long could a baby born in ${s} in ${y} expect to live, in years?`,
    state: (f) => `Life expectancy at birth in ${f.subject} was ${formatValue(f.numericalValue, f.unit)} in ${yearOf(f)}`,
  }),
  infantMortality: indicator('infant mortality rate', {
    margin: 0.1,
    ask: (s, y) => `In ${y}, how many babies per thousand live births died before their first birthday in ${s}?`,
    state: (f) => `The infant mortality rate in ${f.subject} was ${formatValue(f.numericalValue, f.unit)} in ${yearOf(f)}`,
  }),
  fertilityRate: indicator('fertility rate', {
    margin: 0.08,
    ask: (s, y) => `On average, how many children did a woman in ${s} have in ${y}?`,
    state: (f) => `The fertility rate in ${f.subject} was ${formatValue(f.numericalValue, f.unit)} in ${yearOf(f)}`,
  }),
  urbanShare: indicator('share of people living in towns and cities', {
    margin: 0.08,
    ask: (s, y) => `What percentage of people in ${s} lived in towns and cities in ${y}?`,
    state: (f) => `In ${yearOf(f)}, ${formatValue(f.numericalValue, f.unit)} of people in ${f.subject} lived in towns and cities`,
  }),
  populationDensity: indicator('population density', {
    margin: 0.1,
    ask: (s, y) => `How many people lived on each km² of land in ${s} in ${y}?`,
    state: (f) => `${f.subject} had a population density of ${formatValue(f.numericalValue, f.unit)} in ${yearOf(f)}`,
  }),
  womenInParliament: indicator('share of parliament seats held by women', {
    margin: 0.1,
    ask: (s, y) => `What percentage of seats in the national parliament of ${s} were held by women in ${y}?`,
    state: (f) => `In ${yearOf(f)}, women held ${formatValue(f.numericalValue, f.unit)} of seats in the national parliament of ${f.subject}`,
  }),
};

const LETTERS = 'abcdefgh';
const flip = { max: 'min', min: 'max' };

// What players see as the answer: usually the fact's object, sometimes a shorter or shared name for it.
export const objectLabel = (f) => PREDICATES[f.predicate].label?.(f.object) ?? f.object;
// Explanations use the full name, unless the options show a different one.
const state = (p, f) => p.state(f.object.toLowerCase().includes(objectLabel(f).toLowerCase()) ? f : { ...f, object: objectLabel(f) });
export const sameObject = (a, b) => a.objectId === b.objectId || objectLabel(a) === objectLabel(b);
// "Mexico" / "Mexico City", "Tunisia" / "Tunis": the question would answer itself.
const givesAway = (subject, object) => {
  const words = (s) => s.toLowerCase().match(/\p{L}{4,}/gu) ?? [];
  return words(subject).some((a) => words(object).some((b) => a.startsWith(b) || b.startsWith(a)));
};

function difficultyFromRatio(sortedValues) {
  let min = Infinity;
  for (let i = 1; i < sortedValues.length; i++) {
    const [a, b] = [sortedValues[i - 1], sortedValues[i]].map(Math.abs);
    min = Math.min(min, Math.max(a, b) / Math.min(a, b));
  }
  return min >= 2 ? 'easy' : min >= 1.3 ? 'medium' : min >= 1.12 ? 'hard' : 'expert';
}

/**
 * spec: { type, mode, predicate, factIds, direction?, funFactId? }
 * facts: Map factId -> VerifiedFact (lean)
 */
export function buildQuestion(spec, facts) {
  const p = PREDICATES[spec.predicate];
  if (!p) throw new QuestionError(`No question templates for ${spec.predicate}`);
  const get = (id) => {
    const f = facts.get(id);
    if (!f) throw new QuestionError(`Fact ${id} not found`);
    if (f.verificationStatus !== 'VERIFIED') throw new QuestionError(`Fact ${id} is ${f.verificationStatus}`);
    if (f.validUntil && new Date(f.validUntil) <= new Date()) throw new QuestionError(`Fact ${id} has expired`);
    return f;
  };
  const list = spec.factIds.map(get);
  if (p.not?.includes(list[0].subjectKey)) throw new QuestionError(`${list[0].subject} is not used for ${spec.predicate}`);
  if (new Set(spec.factIds).size !== spec.factIds.length && spec.mode !== 'entity-claim') throw new QuestionError('Repeated fact');
  for (const f of list) if (f.predicate !== spec.predicate) throw new QuestionError(`Fact ${f.factId} is not about ${spec.predicate}`);

  const numbers = []; // numbers the wording may mention
  const addYear = (f) => yearOf(f) && numbers.push(yearOf(f));
  let out;

  if (spec.mode === 'entity-mc') {
    const subject = list[0];
    const order = spec.optionOrder.map(get);
    if (order.some((f, i) => order.slice(0, i).some((g) => sameObject(f, g)))) throw new QuestionError('Two options share the same answer');
    const options = order.map((f, i) => ({ id: LETTERS[i], label: objectLabel(f) }));
    const correct = order.findIndex((f) => f.objectId === subject.objectId);
    if (givesAway(subject.subject, objectLabel(subject))) throw new QuestionError('The question names its own answer');
    if (correct < 0) throw new QuestionError('Correct answer missing from options');
    out = {
      options, answer: LETTERS[correct], difficulty: p.level ?? 'medium',
      prompt: say(p.ask, spec.variant)(subject.subject), explanation: `${state(p, subject)}.`,
      mention: [objectLabel(subject)], noLeak: [objectLabel(subject)], subjects: [subject.subject],
      promptMustInclude: [subject.subject],
    };
  } else if (spec.mode === 'entity-claim') {
    const [subject, claim] = list;
    const answer = sameObject(subject, claim);
    if (answer && givesAway(subject.subject, objectLabel(claim))) throw new QuestionError('The claim gives itself away');
    const prompt = capital(p.assert(objectLabel(claim), subject.subject));
    const must = [objectLabel(claim), subject.subject];
    out = {
      options: [], answer, difficulty: p.level ? EASIER[p.level] : 'easy', prompt,
      explanation: answer ? `True. ${state(p, subject)}.` : `False. ${state(p, claim)}. ${state(p, subject)}.`,
      // claim.subject too: a false claim's explanation names it, e.g. the 1962 World Cup.
      mention: [objectLabel(subject)], noLeak: [], subjects: [subject.subject, claim.subject],
      promptMustInclude: must, promptOrder: [...must].sort((a, b) => prompt.indexOf(a) - prompt.indexOf(b)),
    };
  } else if (spec.mode === 'compare' || spec.mode === 'compare-claim') {
    if (p.kind !== 'number') throw new QuestionError('Comparison needs a numeric predicate');
    if (new Set(list.map((f) => f.unit)).size !== 1) throw new QuestionError('Mixed units');
    const year = p.timeSeries ? yearOf(list[0]) : null;
    if (p.timeSeries && list.some((f) => yearOf(f) !== year)) throw new QuestionError('Values are from different years');
    const dir = spec.direction;
    const sorted = [...list].sort((a, b) => (dir === 'max' ? b.numericalValue - a.numericalValue : a.numericalValue - b.numericalValue));
    for (let i = 1; i < sorted.length; i++) {
      const [a, b] = [sorted[i - 1].numericalValue, sorted[i].numericalValue];
      if (Math.abs(a - b) < p.margin * Math.max(a, b)) throw new QuestionError(`Values too close to compare fairly (${a} vs ${b})`);
    }
    list.forEach((f) => { numbers.push(f.numericalValue); addYear(f); });
    if (list.length === 2) {
      const [hi, lo] = [Math.max(...list.map((f) => f.numericalValue)), Math.min(...list.map((f) => f.numericalValue))];
      numbers.push(hi - lo, Math.round((hi / lo) * 10) / 10);
    }
    const explanation = `${sorted.map((f) => p.state(f)).join('. ')}.`;
    const difficulty = difficultyFromRatio(sorted.map((f) => f.numericalValue));
    const options = list.map((f, i) => ({ id: LETTERS[i], label: f.subject }));
    const idOf = (f) => LETTERS[list.indexOf(f)];
    const subjects = list.map((f) => f.subject);
    const withYear = (words) => (year ? [...words, String(year)] : words);

    if (spec.mode === 'compare-claim') {
      const [a, b] = list;
      const answer = dir === 'max' ? a.numericalValue > b.numericalValue : a.numericalValue < b.numericalValue;
      out = {
        options: [], answer, difficulty, prompt: p.claim(a.subject, p.comparative[dir], b.subject, year), explanation, mention: subjects, noLeak: [], subjects,
        promptMustInclude: withYear([a.subject, b.subject, p.comparative[dir]]), promptOrder: [a.subject, b.subject],
      };
    } else if (spec.type === 'RANKING') {
      out = {
        options, answer: sorted.map(idOf), difficulty, prompt: p.rank(p.superlative[dir], p.superlative[flip[dir]], year), explanation, mention: subjects, noLeak: [], subjects,
        promptMustInclude: withYear([p.superlative[dir], p.superlative[flip[dir]]]), promptOrder: [p.superlative[dir], p.superlative[flip[dir]]],
      };
    } else {
      const prompt = list.length === 2 ? say(p.hl, spec.variant)(p.comparative[dir], year) : p.mc(p.superlative[dir], year);
      const word = list.length === 2 ? p.comparative[dir] : p.superlative[dir];
      out = { options, answer: idOf(sorted[0]), difficulty, prompt, explanation, mention: [sorted[0].subject], noLeak: [], subjects, promptMustInclude: withYear([word]) };
    }
  } else if (spec.mode === 'value') {
    if (p.kind !== 'number') throw new QuestionError('Estimation needs a numeric predicate');
    const [f] = list;
    numbers.push(f.numericalValue);
    addYear(f);
    out = {
      options: [], answer: f.numericalValue, unit: p.answerUnit ?? f.unit, difficulty: 'hard',
      prompt: p.ask(f.subject, yearOf(f)), explanation: `${p.state(f)}.`,
      mention: [], mentionNumbers: [f.numericalValue], noLeak: [], noLeakNumbers: [f.numericalValue], subjects: [f.subject],
      promptMustInclude: yearOf(f) && p.timeSeries ? [f.subject, String(yearOf(f))] : [f.subject],
    };
  } else {
    throw new QuestionError(`Unknown mode ${spec.mode}`);
  }

  let funFact = null;
  if (spec.funFactId) {
    const ff = get(spec.funFactId);
    if (ff.subjectKey !== list[0].subjectKey || ff.predicate === spec.predicate) throw new QuestionError('Fun fact must be another fact about the same subject');
    funFact = `${PREDICATES[ff.predicate].state(ff)}.`;
    if (ff.numericalValue != null) numbers.push(ff.numericalValue);
    addYear(ff);
  }

  return {
    ...out,
    funFact,
    numbers,
    unit: out.unit ?? null,
    factSnapshot: [...list, ...(spec.funFactId ? [facts.get(spec.funFactId)] : [])].map((f) => ({
      factId: f.factId, subject: f.subject, value: f.objectId ? f.object : f.numericalValue, unit: f.unit, observedAt: f.validFrom,
    })),
  };
}

// Same facts asked the same way = same question, whatever the wording, option order or direction.
export function fingerprint(spec) {
  const ids = spec.mode === 'entity-mc' ? [spec.factIds[0]] : spec.mode === 'entity-claim' ? spec.factIds : [...spec.factIds].sort();
  return createHash('sha1').update([spec.type, spec.mode, spec.predicate, ...ids].join('|')).digest('hex');
}
