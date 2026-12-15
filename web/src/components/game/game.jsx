"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Flame, Heart, Lightbulb, Timer, XCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";
import { AnswerInput } from "@/components/game/answer-input";
import { api } from "@/lib/api";
import { answerText } from "@/lib/game";
import { cn } from "@/lib/utils";
import { sfx } from "@/lib/sound";
import { sessionTitle } from "@/lib/game";

function useCountdown(question, servedAt, serverNow, active, onExpire) {
  const [left, setLeft] = useState(question?.timeLimitSec ?? 0);
  const expire = useRef(onExpire);
  expire.current = onExpire;
  useEffect(() => {
    if (!question || !active) return;
    // Server clock decides; translate its remaining time onto the local clock.
    const remaining = question.timeLimitSec * 1000 - (new Date(serverNow) - new Date(servedAt));
    const deadline = Date.now() + remaining;
    let fired = false;
    const tick = () => {
      const ms = deadline - Date.now();
      setLeft(Math.max(0, ms / 1000));
      if (ms <= 0 && !fired) { fired = true; expire.current(); }
    };
    tick();
    const t = setInterval(tick, 100);
    return () => clearInterval(t);
  }, [question, servedAt, serverNow, active]);
  return left;
}

export function Game() {
  const { id } = useParams();
  const router = useRouter();
  const [session, setSession] = useState(null);
  const [feedback, setFeedback] = useState(null); // { result, question, next }
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => { api(`/games/${id}`).then((d) => setSession(d.session)).catch((e) => setError(e.message)); }, [id]);

  const submit = useCallback(async (answer) => {
    if (!session?.question || sending || feedback) return;
    setSending(true);
    try {
      const d = await api(`/games/${id}/answers`, { method: "POST", body: { index: session.index, answer } });
      (d.result.correct ? sfx.correct : sfx.wrong)();
      setFeedback({ result: d.result, question: session.question, next: d.session });
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  }, [id, session, sending, feedback]);

  const q = session?.question;
  const left = useCountdown(q, session?.servedAt, session?.serverNow, !feedback && session?.status === "active", () => submit(null));
  // Tick for each of the last five seconds.
  const secs = Math.ceil(left);
  useEffect(() => { if (q && !feedback && secs > 0 && secs <= 5) sfx.tick(); }, [secs, q, feedback]);

  // Asking for the next question is what starts its timer on the server.
  async function next() {
    if (feedback.next.status === "finished") { sfx.win(); return router.push(`/results/${id}`); }
    try {
      const d = await api(`/games/${id}`);
      setSession(d.session);
      setFeedback(null);
    } catch (e) {
      setError(e.message);
    }
  }

  if (error && !session) return <Centered><p role="alert" className="text-destructive">{error}</p><Link className={buttonVariants()} href="/play">Back to modes</Link></Centered>;
  if (!session) return <Centered><p className="text-muted-foreground">Loading game…</p></Centered>;
  if (session.status !== "active" && !feedback) {
    return (
      <Centered>
        <p>This game is {session.status}.</p>
        {session.status === "finished" ? <Link className={buttonVariants()} href={`/results/${id}`}>See results</Link> : <Link className={buttonVariants()} href="/play">New game</Link>}
      </Centered>
    );
  }

  const shown = feedback?.question ?? q;
  const pct = shown ? (left / shown.timeLimitSec) * 100 : 0;
  const score = feedback?.next.score ?? session.score;
  const streak = feedback?.next.streak ?? session.streak;
  const lives = feedback?.next.lives ?? session.lives;

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader>
        <span className="pixel text-[10px] text-primary">{sessionTitle(session)}</span>
      </SiteHeader>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 pb-12">
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-3 text-muted-foreground">
            Question {shown.index + 1}{lives === null && ` of ${session.total}`}
            {lives !== null && (
              <span className="flex gap-1" aria-label={`${lives} lives left`}>
                {[0, 1, 2].map((i) => <Heart key={i} className={cn("size-4", i < lives ? "fill-accent text-accent" : "text-muted-foreground/40")} aria-hidden />)}
              </span>
            )}
          </span>
          <div className="flex items-center gap-4">
            {streak > 1 && <span className="flex items-center gap-1 text-[var(--brand-orange)]"><Flame className="size-4" aria-hidden /> {streak}</span>}
            <span className="font-semibold tabular-nums">{score.toLocaleString()} pts</span>
          </div>
        </div>
        <div className={cn("h-1.5 overflow-hidden rounded-full bg-muted", lives !== null && "hidden")} aria-hidden>
          <div className="h-full bg-gradient-to-r from-primary to-accent transition-all" style={{ width: `${((shown.index + (feedback ? 1 : 0)) / session.total) * 100}%` }} />
        </div>

        <AnimatePresence mode="wait">
          <motion.section key={shown.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.25 }} className="flex flex-col gap-6">
            <div className="flex items-center gap-3">
              <Timer className={cn("size-4", left < 5 && !feedback ? "text-destructive" : "text-muted-foreground")} aria-hidden />
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
                <div className={cn("h-full rounded-full transition-[width] duration-100 ease-linear", pct < 25 ? "bg-destructive" : "bg-primary")} style={{ width: `${feedback ? 0 : pct}%` }} />
              </div>
              <span className="w-8 text-right text-sm tabular-nums text-muted-foreground">{feedback ? "–" : Math.ceil(left)}</span>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-secondary px-2 py-0.5 capitalize">{shown.difficulty}</span>
            </div>
            <h1 className="text-balance font-sans text-2xl font-bold normal-case tracking-normal sm:text-3xl">{shown.prompt}</h1>

            {!feedback && <AnswerInput question={shown} disabled={sending} onAnswer={submit} />}
            {feedback && <Feedback {...feedback} onNext={next} />}
          </motion.section>
        </AnimatePresence>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </main>
    </div>
  );
}

function Feedback({ result, question, next, onNext }) {
  const partial = !result.correct && result.accuracy > 0;
  return (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className={cn("flex flex-col gap-4 bg-card p-6", result.correct ? "neon-box" : "neon-box-accent")} aria-live="polite">
      <div className="flex items-center gap-3">
        {result.correct ? <CheckCircle2 className="size-7 text-emerald-400" aria-hidden /> : <XCircle className={cn("size-7", partial ? "text-[var(--brand-orange)]" : "text-destructive")} aria-hidden />}
        <p className="text-xl font-semibold">
          {result.correct ? "Correct!" : result.timedOut ? "Time's up!" : partial ? "Close!" : "Not quite."}
        </p>
        <span className="ml-auto text-lg font-bold tabular-nums">+{result.points.total}</span>
      </div>
      {result.points.total > 0 && (
        <p className="text-xs text-muted-foreground">
          {result.points.base} base · {result.points.speed} speed · {result.points.streakBonus} streak
        </p>
      )}
      <dl className="grid gap-1 text-sm">
        {!result.timedOut && <div className="flex gap-2"><dt className="text-muted-foreground">Your answer:</dt><dd>{answerText({ ...question, unit: result.unit }, result.yourAnswer)}</dd></div>}
        <div className="flex gap-2"><dt className="text-muted-foreground">Answer:</dt><dd className="font-medium">{answerText({ ...question, unit: result.unit }, result.correctAnswer)}</dd></div>
      </dl>
      <p>{result.explanation}</p>
      {result.funFact && (
        <p className="flex gap-2 rounded-xl bg-secondary/60 p-3 text-sm"><Lightbulb className="mt-0.5 size-4 shrink-0 text-[var(--brand-orange)]" aria-hidden />{result.funFact}</p>
      )}
      {result.attribution?.length > 0 && <p className="text-xs text-muted-foreground">Source: {result.attribution.join(" · ")}</p>}
      <Button size="lg" autoFocus onClick={onNext}>{next.status === "finished" ? "See results" : "Next question"}</Button>
    </motion.div>
  );
}

const Centered = ({ children }) => <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">{children}</main>;
