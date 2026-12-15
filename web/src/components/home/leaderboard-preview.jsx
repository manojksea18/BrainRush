"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { api } from "@/lib/api";

export function LeaderboardPreview({ limit = 5 }) {
  const [b, setB] = useState(null);
  useEffect(() => { api(`/leaderboards?scope=weekly&limit=${limit}`).then(setB).catch(() => setB({ entries: [] })); }, [limit]);
  return (
    <section className="neon-box flex flex-col gap-3 bg-card p-6">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xs"><Trophy className="size-4 text-[var(--brand-orange)]" aria-hidden /> This week&apos;s top players</h2>
        <Link href="/leaderboard" className="text-sm text-primary underline-offset-4 hover:underline">Full leaderboard</Link>
      </div>
      {!b && <p className="text-sm text-muted-foreground">Loading…</p>}
      {b?.entries.length === 0 && <p className="text-sm text-muted-foreground">No games this week yet. Be the first!</p>}
      <ol className="flex flex-col">
        {b?.entries.map((e) => (
          <li key={e.username} className="flex items-center gap-3 border-b border-border/60 py-2 text-sm last:border-0">
            <span className="w-6 tabular-nums text-muted-foreground">{e.rank}</span>
            <Link href={`/profile/${e.username}`} className="flex-1 hover:underline">{e.username}</Link>
            <span className="text-xs text-muted-foreground">Lv {e.level}</span>
            <span className="w-20 text-right font-medium tabular-nums">{e.score.toLocaleString()}</span>
          </li>
        ))}
      </ol>
      {b?.me && b.me.rank > limit && <p className="text-sm text-muted-foreground">You&apos;re #{b.me.rank} with {b.me.score.toLocaleString()} pts.</p>}
    </section>
  );
}
