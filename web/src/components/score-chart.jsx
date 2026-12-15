"use client";

import { useState } from "react";

// Daily score, last 30 days. Single series: one hue, no legend; hover tooltip per bar; table for screen readers.
export function ScoreChart({ data }) {
  const [hover, setHover] = useState(null);
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.now() - (29 - i) * 864e5).toISOString().slice(0, 10);
    return data.find((x) => x.date === d) ?? { date: d, score: 0, games: 0, accuracy: 0 };
  });
  const max = Math.max(1, ...days.map((d) => d.score));
  const H = 120;
  const slot = 100 / days.length;
  const label = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

  return (
    <figure className="flex flex-col gap-2">
      <div className="relative" style={{ height: H + 20 }} onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="h-[120px] w-full" aria-hidden>
          <line x1="0" x2="100" y1={H - 0.5} y2={H - 0.5} stroke="currentColor" className="text-border" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {days.map((d, i) => {
            const h = d.score ? Math.max(3, (d.score / max) * (H - 8)) : 0;
            return (
              <g key={d.date}>
                {/* Hit target spans the whole slot, larger than the bar. */}
                <rect x={i * slot} y="0" width={slot} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
                {h > 0 && (
                  <path
                    d={roundedTop(i * slot + slot * 0.15, H - h, slot * 0.7, h, Math.min(1.2, slot * 0.3))}
                    fill="#00b3bb" opacity={hover === null || hover === i ? 1 : 0.45} pointerEvents="none"
                  />
                )}
              </g>
            );
          })}
        </svg>
        <div className="flex justify-between text-[11px] text-muted-foreground">
          <span>{label(days[0].date)}</span><span>Today</span>
        </div>
        {hover !== null && (
          <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg"
            style={{ left: `${Math.min(85, Math.max(15, (hover + 0.5) * slot))}%` }}>
            <p className="font-medium">{label(days[hover].date)}</p>
            <p className="tabular-nums">{days[hover].score.toLocaleString()} pts · {days[hover].games} {days[hover].games === 1 ? "game" : "games"}</p>
            {days[hover].games > 0 && <p className="tabular-nums text-muted-foreground">{Math.round(days[hover].accuracy * 100)}% accuracy</p>}
          </div>
        )}
      </div>
      <figcaption className="sr-only">Daily score for the last 30 days</figcaption>
      <table className="sr-only">
        <thead><tr><th>Date</th><th>Score</th><th>Games</th><th>Accuracy</th></tr></thead>
        <tbody>{days.filter((d) => d.games).map((d) => <tr key={d.date}><td>{d.date}</td><td>{d.score}</td><td>{d.games}</td><td>{Math.round(d.accuracy * 100)}%</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

// Bar with rounded top corners, square at the baseline.
function roundedTop(x, y, w, h, r) {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}
