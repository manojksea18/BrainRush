"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";
import { api } from "@/lib/api";
import { sfx } from "@/lib/sound";

export default function ArchivePage() {
  const router = useRouter();
  const [days, setDays] = useState(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(null);
  useEffect(() => { api("/games/daily/archive").then((d) => setDays(d.days)).catch((e) => setError(e.message)); }, []);

  async function practice(date) {
    setStarting(date);
    try {
      sfx.start();
      const { session } = await api(`/games/daily/${date}/practice`, { method: "POST" });
      router.push(`/play/${session.id}`);
    } catch (e) {
      setError(e.message);
      setStarting(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 pb-12">
        <div>
          <h1 className="text-xl sm:text-2xl">Archive</h1>
          <p className="text-muted-foreground">Missed a day? Replay any past BrainRush for practice. Practice runs earn no XP and don&apos;t count on the leaderboard.</p>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!days && !error && <p className="text-muted-foreground">Loading…</p>}
        {days?.length === 0 && (
          <p className="neon-box flex items-center gap-3 bg-card p-6 text-muted-foreground"><History className="size-5 text-primary" aria-hidden /> No past challenges yet. Come back tomorrow.</p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {days?.map((d) => (
            <li key={d.date} className="neon-box flex items-center gap-4 bg-card p-4">
              <span className="pixel text-sm text-primary">#{d.number}</span>
              <div className="flex-1 text-sm">
                <p>{new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}</p>
                <p className="text-muted-foreground">{d.myScore === null ? "Not played" : `Your score: ${d.myScore.toLocaleString()}`}</p>
              </div>
              <Button variant="outline" onClick={() => practice(d.date)} disabled={Boolean(starting)}>{starting === d.date ? "…" : "Practice"}</Button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
