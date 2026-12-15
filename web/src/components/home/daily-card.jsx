"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api";
import { sfx } from "@/lib/sound";

export function DailyCard() {
  const router = useRouter();
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  useEffect(() => { api("/games/daily/today").then(setD).catch((e) => setError(e.message)); }, []);

  async function start() {
    setStarting(true);
    try {
      sfx.start();
      const { session } = await api("/games/daily", { method: "POST" });
      router.push(`/play/${session.id}`);
    } catch (e) {
      setError(e.message);
      setStarting(false);
    }
  }

  const mine = d?.mySession;
  return (
    <section className="neon-box-accent flex flex-col gap-4 bg-card p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-[var(--brand-orange)] text-white"><CalendarDays className="size-5" aria-hidden /></span>
        <div>
          <h2 className="text-xs">BrainRush {d?.number ? `#${d.number}` : "Daily"}</h2>
          <p className="text-sm text-muted-foreground">{d ? `${d.date} · ${d.playingToday.toLocaleString()} playing today` : "Same 10 questions for everyone, every day."}</p>
        </div>
      </div>
      <p className="text-sm">One attempt per day across all five formats. How do you stack up?</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {d && !d.available && <p className="text-sm text-muted-foreground">Today&apos;s challenge isn&apos;t ready yet.</p>}
      {d?.available && (
        mine?.status === "finished" ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm">Done today: <strong className="tabular-nums">{mine.score.toLocaleString()} pts</strong></span>
            <Link className={buttonVariants({ variant: "outline" })} href={`/results/${mine.id}`}>Your result</Link>
            <Link className={buttonVariants({ variant: "ghost" })} href="/leaderboard?scope=daily">Today&apos;s ranking</Link>
          </div>
        ) : (
          <Button size="lg" className="self-start" onClick={start} disabled={starting}>{starting ? "Starting…" : mine ? "▶ Resume" : "▶ Press start"}</Button>
        )
      )}
    </section>
  );
}
