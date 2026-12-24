"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PixelBrain } from "@/components/pixel-brain";
import { api } from "@/lib/api";
import { sfx } from "@/lib/sound";

const RULES = [
  "Press start for random questions from every category, as long as you last.",
  "You have 3 lives: each wrong answer costs one.",
  "Five formats: higher or lower, choice, true or false, ranking, estimation.",
  "New in all modes: outrun the yeti, bet on Triple Dare, or race a 60-second avalanche.",
  "Faster answers and streaks score more.",
  "The daily challenge: 10 questions, same for everyone, one ranked try a day.",
];

export function ArcadeHero() {
  const router = useRouter();
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(null);
  const done = d?.mySession?.status === "finished";
  useEffect(() => { api("/games/daily/today").then(setD).catch(() => setD({ available: false })); }, []);

  // Press start: an endless run of random questions from every category. kind "daily" opens today's challenge.
  async function start(kind) {
    setStarting(kind);
    try {
      sfx.start();
      if (kind === "daily" && done) return router.push(`/results/${d.mySession.id}`);
      const { session } = kind === "daily"
        ? await api("/games/daily", { method: "POST" })
        : await api("/games", { method: "POST", body: { mode: "UNLIMITED" } });
      router.push(`/play/${session.id}`);
    } catch (e) {
      setError(e.message);
      setStarting(null);
    }
  }

  return (
    <section className="flex flex-col items-center gap-6 pt-6 text-center">
      <PixelBrain size={112} className="bob drop-shadow-[0_0_24px_color-mix(in_oklch,var(--accent)_45%,transparent)]" />
      <h1 className="glitch text-3xl sm:text-5xl">BrainRush</h1>
      <p className="pixel text-[10px] text-primary sm:text-xs">Think · Guess · Learn · Repeat</p>
      <p className="max-w-md bg-background/70 px-3 py-1 text-sm text-foreground/90">Random questions · 12 categories · 3 lives · speed and streaks score big</p>

      <details className="neon-box w-full max-w-md bg-card text-left text-sm">
        <summary className="pixel cursor-pointer p-4 text-[10px] text-primary">How to play</summary>
        <ul className="flex flex-col gap-2 px-6 pb-4">
          {RULES.map((r) => <li key={r} className="before:mr-2 before:text-accent before:content-['▸']">{r}</li>)}
        </ul>
      </details>

      <button type="button" onClick={() => start("random")} disabled={Boolean(starting)}
        className="neon-box pixel group w-full max-w-md bg-card px-6 py-6 text-sm text-foreground transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50 sm:text-base">
        {starting === "random" ? "Loading…" : <>▶ Press start<span className="blink">_</span></>}
      </button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <button type="button" onClick={() => start("daily")} disabled={Boolean(starting) || (d && !d.available)}
        className="pixel border-2 border-accent/70 bg-background/90 px-4 py-3 text-[9px] text-accent hover:bg-accent/15 disabled:opacity-50">
        {starting === "daily" ? "Loading…" : `${done ? "See today's score" : "Daily challenge"}${d?.number ? ` #${d.number}` : ""}`}
        {d?.playingToday ? ` · ${d.playingToday.toLocaleString()} playing today` : ""}
      </button>
      <nav className="flex flex-wrap justify-center gap-3" aria-label="More ways to play">
        {[["/archive", "Archive ⟲"], ["/packs", "Themed packs"], ["/play", "All modes"], ["/leaderboard", "Rankings"]].map(([href, label]) => (
          <Link key={href} href={href} className="pixel border-2 border-primary/60 bg-background/90 px-4 py-3 text-[9px] text-primary hover:bg-primary/15">{label}</Link>
        ))}
      </nav>
    </section>
  );
}
