"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, Flame, Share2, Target, Trophy, XCircle, Zap } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SiteHeader } from "@/components/site-header";
import { api } from "@/lib/api";
import { answerText, formatDuration, sessionTitle, shareText, signedPoints } from "@/lib/game";
import { cn } from "@/lib/utils";
import { AchievementIcon } from "@/components/achievement-icon";

export function Results() {
  const { id } = useParams();
  const router = useRouter();
  const [r, setR] = useState(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const [shared, setShared] = useState("");

  async function share() {
    const text = shareText(r, window.location.origin);
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setShared("Copied to clipboard!"); }
    } catch {
      setShared(""); // share sheet dismissed
    }
  }

  useEffect(() => { api(`/games/${id}/results`).then((d) => setR(d.results)).catch((e) => setError(e.message)); }, [id]);

  async function playAgain() {
    setStarting(true);
    try {
      const { session } = await api("/games", { method: "POST", body: { mode: r.mode } });
      router.push(`/play/${session.id}`);
    } catch (e) {
      setError(e.message);
      setStarting(false);
    }
  }

  if (error && !r) return <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6"><p role="alert" className="text-destructive">{error}</p><Link className={buttonVariants()} href="/play">Back to modes</Link></main>;
  if (!r) return <main className="flex flex-1 items-center justify-center text-muted-foreground">Loading results…</main>;

  const stats = [
    { label: "Correct", value: r.correct, icon: CheckCircle2, color: "text-emerald-400" },
    { label: "Incorrect", value: r.incorrect, icon: XCircle, color: "text-destructive" },
    { label: "Accuracy", value: `${Math.round(r.accuracy * 100)}%`, icon: Target, color: "text-primary" },
    { label: "Time", value: formatDuration(r.timeTakenMs), icon: Clock, color: "text-muted-foreground" },
    { label: "Best streak", value: r.bestStreak, icon: Flame, color: "text-[var(--brand-orange)]" },
    { label: "XP earned", value: r.guest ? "–" : `+${r.xpEarned}`, icon: Zap, color: "text-accent" },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 pb-12">
        <motion.section initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="neon-box flex flex-col items-center gap-3 bg-card p-8 text-center">
          <p className="pixel text-[10px] text-primary">{sessionTitle(r)}</p>
          <p className="pixel glitch text-4xl tabular-nums sm:text-5xl">{r.score.toLocaleString()}</p>
          <p className="font-mono text-lg tracking-[0.3em]" aria-label={`${r.correct} of ${r.review.length} correct`}>{r.review.map((a) => (a.correct ? "🟩" : a.accuracy > 0 ? "🟨" : "🟥")).join("")}</p>
          <p className="text-muted-foreground">points</p>
          {r.personalBest && <p className="mt-2 flex items-center gap-1 rounded-full bg-[var(--brand-orange)]/15 px-3 py-1 text-sm text-[var(--brand-orange)]"><Trophy className="size-4" aria-hidden /> New personal best!</p>}
        </motion.section>

        {r.newAchievements?.length > 0 && (
          <section className="flex flex-col gap-2" aria-label="Achievements unlocked">
            {r.newAchievements.map((a, i) => (
              <motion.div key={a.code} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.1 }}
                className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 p-3">
                <span className="grid size-9 place-items-center rounded-lg bg-gradient-to-br from-primary to-accent text-white"><AchievementIcon name={a.icon} className="size-4" /></span>
                <div className="flex-1 text-sm"><p className="font-medium">Achievement unlocked: {a.name}</p><p className="text-muted-foreground">{a.description}</p></div>
                {a.xpReward > 0 && <span className="text-sm font-medium text-accent">+{a.xpReward} XP</span>}
              </motion.div>
            ))}
          </section>
        )}

        {r.guest && (
          <p className="rounded-xl border border-border bg-card p-4 text-sm">
            Playing as a guest, so this score isn't saved. <Link href="/register" className="text-primary underline-offset-4 hover:underline">Create an account</Link> to earn XP and keep your streak.
          </p>
        )}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {stats.map(({ label, value, icon: Icon, color }) => (
            <Card key={label} size="sm">
              <CardContent className="flex items-center gap-3">
                <Icon className={cn("size-5", color)} aria-hidden />
                <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-lg font-semibold tabular-nums">{value}</p></div>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xs">By difficulty</h2>
          {["easy", "medium", "hard", "expert"].filter((d) => r.byDifficulty[d]).map((d) => {
            const b = r.byDifficulty[d];
            return (
              <div key={d} className="flex items-center gap-3 text-sm">
                <span className="w-16 capitalize text-muted-foreground">{d}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(b.correct / b.answered) * 100}%` }} /></div>
                <span className="w-12 text-right tabular-nums">{b.correct}/{b.answered}</span>
              </div>
            );
          })}
        </section>

        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={share}><Share2 aria-hidden /> Share</Button>
          {r.practiceDate ? (
            <Link className={buttonVariants({ size: "lg", variant: "outline" })} href="/archive">Back to archive</Link>
          ) : r.mode === "DAILY" ? (
            <Link className={buttonVariants({ size: "lg", variant: "outline" })} href="/leaderboard?scope=daily">Today&apos;s ranking</Link>
          ) : (
            <Button size="lg" variant="outline" onClick={playAgain} disabled={starting}>{starting ? "Starting…" : "Play again"}</Button>
          )}
          <Link className={buttonVariants({ size: "lg", variant: "ghost" })} href="/play">Other modes</Link>
        </div>
        <p role="status" className="-mt-5 text-sm text-primary">{shared}</p>
        {r.practiceDate && <p className="-mt-5 text-sm text-muted-foreground">Practice run: no XP, stats or ranking.</p>}

        <section className="flex flex-col gap-3">
          <h2 className="text-xs">Answer review</h2>
          <ol className="flex flex-col gap-3">
            {r.review.map((item, i) => (
              <li key={i} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 text-sm">
                <div className="flex items-start gap-2">
                  {item.correct ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-label="Correct" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Incorrect" />}
                  <p className="font-medium">{item.prompt}</p>
                  <span className="ml-auto tabular-nums text-muted-foreground">{signedPoints(item.points)}</span>
                </div>
                <p className="text-muted-foreground">
                  You: {item.timedOut ? "Time ran out" : answerText(item, item.yourAnswer)} · Answer: <span className="text-foreground">{answerText(item, item.correctAnswer)}</span>
                </p>
                <p className="text-muted-foreground">{item.explanation}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
