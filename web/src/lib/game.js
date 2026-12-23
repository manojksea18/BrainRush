import { ArrowUpDown, Atom, Brain, BrainCircuit, CheckCircle2, Cpu, Dices, Eye, Footprints, Globe2, HeartPulse, Landmark, ListOrdered, ListChecks, Medal, Mountain, MountainSnow, Orbit, PawPrint, Ruler, Scale, Shuffle, Sigma, Target, Trophy, Lightbulb, Users } from "lucide-react";

export const MODE_META = {
  MIXED: { icon: Shuffle, blurb: "Every format, every field: football to psychology in ten questions.", accent: "from-yellow-400 to-rose-500" },
  HIGHER_LOWER: { icon: ArrowUpDown, blurb: "Two contenders, one number. Pick the bigger (or smaller).", accent: "from-sky-500 to-blue-600" },
  MULTIPLE_CHOICE: { icon: ListChecks, blurb: "Four options, one right answer.", accent: "from-violet-500 to-purple-600" },
  TRUE_FALSE: { icon: CheckCircle2, blurb: "Fact or fiction? Decide fast.", accent: "from-emerald-500 to-teal-600" },
  RANKING: { icon: ListOrdered, blurb: "Put four in the right order. Partial credit counts.", accent: "from-orange-500 to-amber-600" },
  ESTIMATION: { icon: Target, blurb: "Guess the number. The closer, the more points.", accent: "from-pink-500 to-rose-600" },
  YETI: { icon: Footprints, blurb: "It's right behind you. Fast answers keep you ahead, mistakes let it catch up.", accent: "from-cyan-400 to-indigo-600" },
  DARE: { icon: Dices, blurb: "See the topic, place your bet, then face the question.", accent: "from-fuchsia-500 to-orange-500" },
  AVALANCHE: { icon: MountainSnow, blurb: "60 seconds of snap calls. Every slip costs 3 seconds.", accent: "from-sky-300 to-blue-700", types: ["TRUE_FALSE", "HIGHER_LOWER"] },
};
export const NEW_MODES = [
  { id: "YETI", name: "Yeti Chase", pace: "endless" },
  { id: "DARE", name: "Triple Dare", pace: "10 rounds" },
  { id: "AVALANCHE", name: "Avalanche", pace: "one minute" },
];
export const FORMAT_NAME = { HIGHER_LOWER: "Higher or Lower", MULTIPLE_CHOICE: "Multiple Choice", TRUE_FALSE: "True or False", RANKING: "Ranking", ESTIMATION: "Closest Wins" };

// Pack art for each category.
export const CATEGORY_META = {
  nepal: { icon: Mountain, accent: "from-rose-500 to-orange-500" },
  "world-geography": { icon: Globe2, accent: "from-cyan-400 to-sky-600" },
  "general-knowledge": { icon: Lightbulb, accent: "from-amber-400 to-orange-500" },
  "science-technology": { icon: Atom, accent: "from-teal-400 to-emerald-600" },
  "history-culture": { icon: Landmark, accent: "from-yellow-500 to-amber-700" },
  mathematics: { icon: Sigma, accent: "from-indigo-400 to-violet-600" },
  "logical-iq": { icon: Brain, accent: "from-fuchsia-500 to-pink-600" },
  visual: { icon: Eye, accent: "from-purple-400 to-fuchsia-600" },
  estimation: { icon: Ruler, accent: "from-lime-400 to-green-600" },
  "world-records": { icon: Trophy, accent: "from-orange-400 to-red-600" },
  "nature-animals": { icon: PawPrint, accent: "from-green-400 to-emerald-700" },
  space: { icon: Orbit, accent: "from-blue-500 to-indigo-800" },
  sports: { icon: Medal, accent: "from-red-500 to-orange-500" },
  technology: { icon: Cpu, accent: "from-slate-400 to-cyan-600" },
  politics: { icon: Scale, accent: "from-blue-400 to-slate-600" },
  psychology: { icon: BrainCircuit, accent: "from-pink-400 to-violet-600" },
  health: { icon: HeartPulse, accent: "from-rose-400 to-red-600" },
  population: { icon: Users, accent: "from-amber-300 to-yellow-600" },
};

// "Daily Brain Challenge #3", "… #2 · practice", or the mode name.
export const sessionTitle = (s) =>
  s.dailyNumber ? `BrainRush #${s.dailyNumber}${s.practiceDate ? " · practice" : ""}` : s.modeName;

// Spoiler-free share text: one square per answer.
export function shareText(r, origin) {
  const squares = r.review.map((a) => (a.correct ? "🟩" : a.accuracy > 0 ? "🟨" : "🟥")).join("");
  return `${sessionTitle(r)} 🧠\n${r.score.toLocaleString("en-US")} pts · ${r.correct}/${r.review.length}\n${squares}\n${origin}`;
}

export const UNIT_LABEL = {
  km2: "km²", m: "m", km: "km", d: "days", count: "people", number: "",
  years: "years", pct: "%", per1000: "per 1,000 births", births: "births per woman", perkm2: "people per km²",
  ly: "light-years", earthRadii: "× Earth",
};

// Triple Dare can take points away.
export const signedPoints = (n) => (n < 0 ? `−${-n}` : `+${n}`);

export const formatNumber = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });

// Human-readable answer for any question type.
export function answerText(question, answer) {
  if (answer === null || answer === undefined) return "No answer";
  if (typeof answer === "boolean") return answer ? "True" : "False";
  if (typeof answer === "number") return `${formatNumber(answer)} ${UNIT_LABEL[question.unit] ?? ""}`.trim();
  const label = (id) => question.options.find((o) => o.id === id)?.label ?? id;
  return Array.isArray(answer) ? answer.map(label).join(" › ") : label(answer);
}

export const formatDuration = (ms) => {
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
};
