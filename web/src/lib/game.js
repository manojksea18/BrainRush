import { ArrowUpDown, Atom, Brain, CheckCircle2, Eye, Globe2, Landmark, ListOrdered, ListChecks, Mountain, Orbit, PawPrint, Ruler, Sigma, Target, Trophy, Lightbulb } from "lucide-react";

export const MODE_META = {
  HIGHER_LOWER: { icon: ArrowUpDown, blurb: "Two contenders, one number. Pick the bigger (or smaller).", accent: "from-sky-500 to-blue-600" },
  MULTIPLE_CHOICE: { icon: ListChecks, blurb: "Four options, one right answer.", accent: "from-violet-500 to-purple-600" },
  TRUE_FALSE: { icon: CheckCircle2, blurb: "Fact or fiction? Decide fast.", accent: "from-emerald-500 to-teal-600" },
  RANKING: { icon: ListOrdered, blurb: "Put four in the right order. Partial credit counts.", accent: "from-orange-500 to-amber-600" },
  ESTIMATION: { icon: Target, blurb: "Guess the number. The closer, the more points.", accent: "from-pink-500 to-rose-600" },
};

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
};

// "Daily Brain Challenge #3", "… #2 · practice", or the mode name.
export const sessionTitle = (s) =>
  s.dailyNumber ? `BrainRush #${s.dailyNumber}${s.practiceDate ? " · practice" : ""}` : s.modeName;

// Spoiler-free share text: one square per answer.
export function shareText(r, origin) {
  const squares = r.review.map((a) => (a.correct ? "🟩" : a.accuracy > 0 ? "🟨" : "🟥")).join("");
  return `${sessionTitle(r)} 🧠\n${r.score.toLocaleString("en-US")} pts · ${r.correct}/${r.review.length}\n${squares}\n${origin}`;
}

export const UNIT_LABEL = { km2: "km²", m: "m", km: "km", d: "days", count: "people", number: "" };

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
