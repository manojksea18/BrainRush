"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Flame, Lock, Target, Trophy, Zap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SiteHeader } from "@/components/site-header";
import { AchievementIcon } from "@/components/achievement-icon";
import { ScoreChart } from "@/components/score-chart";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const DOMAINS = [
  ["geography", "Geography"], ["generalKnowledge", "General knowledge"], ["mathematics", "Mathematics"], ["logic", "Logical reasoning"], ["visual", "Visual intelligence"],
];
const pct = (x) => (x === null || x === undefined ? "–" : `${Math.round(x * 100)}%`);

export function XpBar({ player }) {
  const span = player.nextLevelXp - player.levelFloorXp;
  const into = player.xp - player.levelFloorXp;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Level {player.level}</span><span className="tabular-nums">{into.toLocaleString()} / {span.toLocaleString()} XP to level {player.level + 1}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={span} aria-valuenow={into} aria-label="Progress to next level">
        <div className="h-full rounded-full bg-gradient-to-r from-primary to-accent" style={{ width: `${(into / span) * 100}%` }} />
      </div>
    </div>
  );
}

export function Profile() {
  const { username } = useParams();
  const [p, setP] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api(`/players/${encodeURIComponent(username)}`).then(setP).catch((e) => setError(e.message)); }, [username]);

  if (error) return <div className="flex flex-1 flex-col"><SiteHeader /><main className="flex flex-1 items-center justify-center text-destructive">{error}</main></div>;
  if (!p) return <div className="flex flex-1 flex-col"><SiteHeader /><main className="flex flex-1 items-center justify-center text-muted-foreground">Loading…</main></div>;

  const { player, stats } = p;
  const unlocked = p.achievements.filter((a) => a.unlockedAt).length;
  const tiles = [
    { label: "Games", value: stats.overall.games, icon: Trophy, color: "text-primary" },
    { label: "Accuracy", value: pct(stats.overall.accuracy), icon: Target, color: "text-emerald-400" },
    { label: "Total XP", value: player.xp.toLocaleString(), icon: Zap, color: "text-accent" },
    { label: "Day streak", value: `${player.streak.current} (best ${player.streak.best})`, icon: Flame, color: "text-[var(--brand-orange)]" },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 pb-12">
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-gradient-to-br from-primary/15 via-accent/10 to-transparent p-6">
          <div className="flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-primary to-accent text-2xl font-bold text-white">{player.username[0].toUpperCase()}</span>
            <div>
              <h1 className="text-base sm:text-lg">{player.username}{player.isMe && <span className="ml-2 text-sm font-normal text-muted-foreground">(you)</span>}</h1>
              <p className="text-sm text-muted-foreground">Level {player.level} · playing since {new Date(player.memberSince).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</p>
            </div>
          </div>
          <XpBar player={player} />
        </section>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map(({ label, value, icon: Icon, color }) => (
            <Card key={label} size="sm"><CardContent className="flex items-center gap-3">
              <Icon className={cn("size-5", color)} aria-hidden />
              <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{value}</p></div>
            </CardContent></Card>
          ))}
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Score, last 30 days</CardTitle></CardHeader>
            <CardContent>{p.progress.length ? <ScoreChart data={p.progress} /> : <p className="text-sm text-muted-foreground">No games in the last 30 days.</p>}</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Skill areas</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-3">
              {DOMAINS.map(([key, name]) => {
                const d = stats.domains[key];
                return (
                  <div key={key} className="flex items-center gap-3 text-sm">
                    <span className="w-36 shrink-0">{name}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={d?.accuracy ? Math.round(d.accuracy * 100) : 0} aria-label={`${name} accuracy`}>
                      <div className="h-full rounded-full bg-primary" style={{ width: `${(d?.accuracy ?? 0) * 100}%` }} />
                    </div>
                    <span className="w-24 text-right tabular-nums text-muted-foreground">{d ? `${pct(d.accuracy)} · ${d.score.toLocaleString()}` : "not played"}</span>
                  </div>
                );
              })}
              <p className="text-xs text-muted-foreground">Accuracy · total points. Game scores, not an IQ measurement.</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Personal records</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              {p.personalRecords.map((r) => (
                <div key={r.mode} className="flex justify-between"><span>{r.name}</span><span className="font-medium tabular-nums">{r.bestScore.toLocaleString()}</span></div>
              ))}
              <div className="flex justify-between"><span>Best answer streak</span><span className="font-medium tabular-nums">{stats.bestAnswerStreak}</span></div>
              {!p.personalRecords.length && <p className="text-muted-foreground">No records yet.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Favorite categories</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              {p.favoriteCategories.map((c) => (
                <div key={c.slug} className="flex justify-between"><span>{c.name}</span><span className="tabular-nums text-muted-foreground">{c.answered} answered · {pct(c.accuracy)}</span></div>
              ))}
              {!p.favoriteCategories.length && <p className="text-muted-foreground">No games yet.</p>}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>Achievements · {unlocked}/{p.achievements.length}</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {p.achievements.map((a) => (
                <li key={a.code} className={cn("flex items-center gap-3 rounded-xl border p-3", a.unlockedAt ? "border-primary/40 bg-primary/10" : "border-border opacity-60")}>
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", a.unlockedAt ? "bg-gradient-to-br from-primary to-accent text-white" : "bg-muted text-muted-foreground")}>
                    {a.unlockedAt ? <AchievementIcon name={a.icon} className="size-4" /> : <Lock className="size-4" aria-hidden />}
                  </span>
                  <div className="text-sm">
                    <p className="font-medium">{a.name}</p>
                    <p className="text-xs text-muted-foreground">{a.description}{a.unlockedAt ? ` · ${new Date(a.unlockedAt).toLocaleDateString()}` : a.xpReward ? ` · +${a.xpReward} XP` : ""}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent games</CardTitle></CardHeader>
          <CardContent>
            {p.history.length ? (
              <ul className="flex flex-col text-sm">
                {p.history.map((g) => (
                  <li key={g.id} className="flex items-center gap-3 border-b border-border/60 py-2 last:border-0">
                    <span className="flex-1">{player.isMe ? <Link href={`/results/${g.id}`} className="hover:underline">{g.modeName}</Link> : g.modeName}</span>
                    <span className="text-muted-foreground tabular-nums">{g.correct}/{g.answered}</span>
                    <span className="w-24 text-right text-xs text-muted-foreground">{new Date(g.finishedAt).toLocaleDateString()}</span>
                    <span className="w-20 text-right font-medium tabular-nums">{g.score.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No games yet.</p>}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
