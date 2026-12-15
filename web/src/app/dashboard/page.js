"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Flame, LogOut } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SiteHeader } from "@/components/site-header";
import { DailyCard } from "@/components/home/daily-card";
import { LeaderboardPreview } from "@/components/home/leaderboard-preview";
import { CategoriesGrid } from "@/components/home/categories-grid";
import { AchievementIcon } from "@/components/achievement-icon";
import { XpBar } from "@/components/profile";
import { api } from "@/lib/api";
import { MODE_META } from "@/lib/game";
import { cn } from "@/lib/utils";

// Unplayed modes first, then the ones with the lowest accuracy.
function recommend(profile, meta) {
  return meta.modes
    .filter((m) => meta.pool.some((p) => p.type === m.id))
    .map((m) => ({ ...m, stats: profile.stats.modes[m.id] }))
    .sort((a, b) => (a.stats ? 1 : 0) - (b.stats ? 1 : 0) || (a.stats?.accuracy ?? 0) - (b.stats?.accuracy ?? 0))
    .slice(0, 3);
}

export default function DashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [meta, setMeta] = useState(null);
  const [starting, setStarting] = useState(null);

  useEffect(() => {
    api("/auth/me")
      .then(({ user }) => Promise.all([api(`/players/${user.username}`), api("/games/modes")]))
      .then(([p, m]) => { setProfile(p); setMeta(m); })
      .catch(() => router.replace("/login"));
  }, [router]);

  async function start(mode) {
    setStarting(mode);
    const { session } = await api("/games", { method: "POST", body: { mode } }).catch(() => ({}));
    if (session) router.push(`/play/${session.id}`);
    else setStarting(null);
  }
  async function logout() {
    await api("/auth/logout", { method: "POST" });
    router.push("/");
  }

  if (!profile || !meta) return <main className="flex flex-1 items-center justify-center text-muted-foreground">Loading…</main>;
  const { player, stats } = profile;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const recent = profile.achievements.filter((a) => a.unlockedAt).sort((a, b) => b.unlockedAt.localeCompare(a.unlockedAt)).slice(0, 3);

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 pb-12">
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-gradient-to-br from-primary/15 via-accent/10 to-transparent p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl">{greeting}, <span className="text-primary">{player.username}</span></h1>
              <p className="text-muted-foreground">{player.streak.playedToday ? "You've played today. Nice!" : player.streak.current ? `Play today to keep your ${player.streak.current}-day streak.` : "Start a streak today."}</p>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-[var(--brand-orange)]/15 px-4 py-2 text-[var(--brand-orange)]">
              <Flame className="size-5" aria-hidden /><span className="text-lg font-bold tabular-nums">{player.streak.current}</span><span className="text-sm">day streak</span>
            </div>
          </div>
          <XpBar player={player} />
          <div className="flex flex-wrap gap-2">
            <Link className={buttonVariants({ size: "lg" })} href="/play">Play now <ArrowRight aria-hidden /></Link>
            <Link className={buttonVariants({ size: "lg", variant: "outline" })} href={`/profile/${player.username}`}>My profile</Link>
            <Button size="lg" variant="ghost" onClick={logout}><LogOut aria-hidden /> Log out</Button>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <DailyCard />
          <Card>
            <CardHeader><CardTitle>Recommended for you</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2">
              {recommend(profile, meta).map((m) => {
                const { icon: Icon, accent } = MODE_META[m.id];
                return (
                  <button key={m.id} type="button" onClick={() => start(m.id)} disabled={Boolean(starting)}
                    className="flex items-center gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:border-primary disabled:opacity-60">
                    <span className={cn("grid size-9 place-items-center rounded-lg bg-gradient-to-br text-white", accent)}><Icon className="size-4" aria-hidden /></span>
                    <span className="flex-1">
                      <span className="block font-medium">{m.name}</span>
                      <span className="text-xs text-muted-foreground">{m.stats ? `${Math.round((m.stats.accuracy ?? 0) * 100)}% accuracy so far: room to grow` : "You haven't tried this yet"}</span>
                    </span>
                    <span className="text-sm text-primary">{starting === m.id ? "Starting…" : "Play"}</span>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Recent performance</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <p className="text-muted-foreground">{stats.overall.games} games · {stats.overall.accuracy === null ? "–" : `${Math.round(stats.overall.accuracy * 100)}%`} accuracy · best {stats.overall.bestScore.toLocaleString()} pts</p>
              <ul className="flex flex-col">
                {profile.history.slice(0, 5).map((g) => (
                  <li key={g.id} className="flex items-center gap-3 border-b border-border/60 py-2 last:border-0">
                    <Link href={`/results/${g.id}`} className="flex-1 hover:underline">{g.modeName}</Link>
                    <span className="tabular-nums text-muted-foreground">{g.correct}/{g.answered}</span>
                    <span className="w-20 text-right font-medium tabular-nums">{g.score.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
              {!profile.history.length && <p className="text-muted-foreground">Your games will show up here.</p>}
              {recent.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {recent.map((a) => (
                    <span key={a.code} className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs"><AchievementIcon name={a.icon} className="size-3.5" />{a.name}</span>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          <LeaderboardPreview />
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm">Categories</h2>
          <CategoriesGrid />
        </section>
      </main>
    </div>
  );
}
