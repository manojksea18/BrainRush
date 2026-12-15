// Sky for a given local time, blended between key moments of the day. Pure, so it is easy to check.
// hour: 0–24 with fractions (14.5 = 2:30 pm).
const KEYS = [
  { h: 0, phase: "night", top: "#070515", bottom: "#24103e", light: 1, stars: 1 },
  { h: 4.5, phase: "night", top: "#070515", bottom: "#24103e", light: 1, stars: 1 },
  { h: 6, phase: "dawn", top: "#2b2a6b", bottom: "#ff9a6b", light: 1.25, stars: 0.25 },
  { h: 8, phase: "day", top: "#2f8fdc", bottom: "#a9dcff", light: 1.7, stars: 0 },
  { h: 16.5, phase: "day", top: "#2f8fdc", bottom: "#a9dcff", light: 1.7, stars: 0 },
  { h: 18.3, phase: "dusk", top: "#35205f", bottom: "#ff7a4d", light: 1.2, stars: 0.3 },
  { h: 20, phase: "night", top: "#070515", bottom: "#24103e", light: 1, stars: 1 },
  { h: 24, phase: "night", top: "#070515", bottom: "#24103e", light: 1, stars: 1 },
];
export const SUNRISE = 6, SUNSET = 18.5;

const mixHex = (a, b, t) => {
  const p = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
};

export function skyAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  const i = KEYS.findIndex((k, j) => h >= k.h && h < KEYS[j + 1].h);
  const [a, b] = [KEYS[i], KEYS[i + 1]];
  const t = (h - a.h) / (b.h - a.h);
  const lerp = (x, y) => x + (y - x) * t;
  // Sun arcs left to right between sunrise and sunset; the moon takes the rest of the day.
  const day = (h - SUNRISE) / (SUNSET - SUNRISE);
  const night = (((h - SUNSET + 24) % 24) / (24 - (SUNSET - SUNRISE)));
  const arc = (f) => ({ x: 8 + f * 84, y: 62 - Math.sin(f * Math.PI) * 52 }); // percent of the viewport
  return {
    phase: t < 0.5 ? a.phase : b.phase,
    top: mixHex(a.top, b.top, t),
    bottom: mixHex(a.bottom, b.bottom, t),
    light: lerp(a.light, b.light),
    stars: lerp(a.stars, b.stars),
    sun: day >= 0 && day <= 1 ? arc(day) : null,
    moon: day >= 0 && day <= 1 ? null : arc(night),
  };
}
