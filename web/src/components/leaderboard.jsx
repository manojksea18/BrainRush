"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const SCOPES = [
  { id: "daily", label: "Today" }, { id: "weekly", label: "This week" }, { id: "all-time", label: "All time" },
  { id: "geography", label: "Geography" }, { id: "generalKnowledge", label: "General knowledge" },
  { id: "mathematics", label: "Mathematics" }, { id: "logic", label: "Logic" }, { id: "visual", label: "Visual" },
];

export function Leaderboard() {
  const params = useSearchParams();
  const router = useRouter();
  const scope = SCOPES.some((s) => s.id === params.get("scope")) ? params.get("scope") : "weekly";
  const [b, setB] = useState(null);
  useEffect(() => { setB(null); api(`/leaderboards?scope=${scope}&limit=50`).then(setB).catch(() => setB({ entries: [] })); }, [scope]);

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 pb-12">
        <h1 className="text-xl sm:text-2xl">Leaderboard</h1>
        <div role="tablist" aria-label="Leaderboard" className="flex flex-wrap gap-2">
          {SCOPES.map((s) => (
            <button key={s.id} role="tab" aria-selected={scope === s.id} onClick={() => router.replace(`/leaderboard?scope=${s.id}`)}
              className={cn("rounded-full border px-3 py-1.5 text-sm", scope === s.id ? "border-primary bg-primary/15" : "border-border text-muted-foreground hover:text-foreground")}>
              {s.label}
            </button>
          ))}
        </div>
        {b?.me && <p className="rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm">You&apos;re <strong>#{b.me.rank}</strong> of {b.totalPlayers} with <strong className="tabular-nums">{b.me.score.toLocaleString()}</strong> pts.</p>}
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b border-border"><th className="p-3 font-medium">#</th><th className="p-3 font-medium">Player</th><th className="p-3 font-medium">Level</th><th className="p-3 text-right font-medium">Games</th><th className="p-3 text-right font-medium">Score</th></tr>
            </thead>
            <tbody>
              {!b && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Loading…</td></tr>}
              {b?.entries.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No scores here yet.</td></tr>}
              {b?.entries.map((e) => (
                <tr key={e.username} className={cn("border-b border-border/60 last:border-0", b.me?.username === e.username && "bg-primary/10")}>
                  <td className="p-3 tabular-nums text-muted-foreground">{e.rank}</td>
                  <td className="p-3"><Link href={`/profile/${e.username}`} className="hover:underline">{e.username}</Link></td>
                  <td className="p-3">{e.level}</td>
                  <td className="p-3 text-right tabular-nums">{e.games}</td>
                  <td className="p-3 text-right font-medium tabular-nums">{e.score.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">Rankings refresh every minute. Scores are for fun, not a scientific IQ measure.</p>
      </main>
    </div>
  );
}
