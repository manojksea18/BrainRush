"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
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
  useEffect(() => { expire.current = onExpire; });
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
  const repeats = Number(useSearchParams().get("repeats")) || 0;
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
  // Called by the auto-advance timer and by the button, so only the first call counts.
  const advancing = useRef(null);
  async function next() {
    if (advancing.current === feedback) return;
    advancing.current = feedback;
    if (feedback.next.status === "finished") { sfx.win(); return router.push(`/results/${id}`); }
    try {
      const d = await api(`/games/${id}`);
      setSession(d.session);
      setFeedback(null);
    } catch (e) {
      advancing.current = null; // let the button retry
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
      <BouncingBrain reaction={feedback && {
        key: feedback.question.id,
        name: feedback.result.correct ? (feedback.next.streak >= 3 ? "loop" : "jet") : feedback.result.timedOut ? "droop" : "shake",
      }} />
      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 pb-12">
        {repeats > 0 && shown.index === 0 && (
          <p role="status" className="rounded-xl border border-[var(--brand-orange)]/40 bg-card/80 px-4 py-2 text-sm text-muted-foreground">
            You&apos;ve played every new question here, so {repeats} of these are repeats. <Link href="/play" className="underline">Try another category</Link> for fresh ones.
          </p>
        )}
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
          {/* Each question springs up from below (slight overshoot); the finished one floats away upwards, shrinking and blurring. */}
          <motion.section key={shown.id}
            initial={{ opacity: 0, y: 46, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)", transition: { duration: 0.7, ease: [0.2, 1.5, 0.4, 1] } }}
            exit={{ opacity: 0, y: -28, scale: 0.9, filter: "blur(2px)", transition: { duration: 0.5, ease: "easeIn" } }}
            className="flex flex-col gap-6">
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

// Right answers move on quickly; wrong ones wait long enough to read the explanation.
const readingMs = (result) => result.correct ? 2500 : Math.min(8000, 3000 + ((result.explanation?.length ?? 0) + (result.funFact?.length ?? 0)) * 25);

function Feedback({ result, question, next, onNext }) {
  const partial = !result.correct && result.accuracy > 0;
  const ms = readingMs(result);
  const onNextRef = useRef(onNext);
  useEffect(() => { onNextRef.current = onNext; });
  const [secsLeft, setSecsLeft] = useState(Math.ceil(ms / 1000));
  useEffect(() => {
    const t = setTimeout(() => onNextRef.current(), ms);
    const tick = setInterval(() => setSecsLeft((s) => Math.max(1, s - 1)), 1000);
    return () => { clearTimeout(t); clearInterval(tick); };
  }, [ms]);
  return (
    <motion.div initial={{ opacity: 0, y: 30, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.6, ease: [0.34, 1.56, 0.64, 1] }} className={cn("flex flex-col gap-4 bg-card p-6", result.correct ? "neon-box" : "neon-box-accent")} aria-live="polite">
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
      <Button size="lg" autoFocus onClick={onNext} className="relative overflow-hidden bg-primary/25 text-foreground hover:bg-primary/35">
        {/* Bright fill sweeps across until the next question loads by itself. */}
        <motion.span aria-hidden className="absolute inset-y-0 left-0 bg-primary" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: ms / 1000, ease: "linear" }} />
        <span className="relative font-semibold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.7)]">
          {next.status === "finished" ? "See results" : "Next question"} · {secsLeft}s
        </span>
      </Button>
    </motion.div>
  );
}

// The brain mascot roams the whole screen, bouncing off every edge (squashing against the wall it hits).
// It passes behind the question and answers (main is z-10) so it never hides what the player must read.
// Three layers, each with its own transform so they stack: position (moved here every frame),
// squash (on a wall hit), and the image's swim loop or answer reaction.
// reaction: { key, name } for the answer just given; it plays once, then the brain swims again.
const BRAIN_SPEED = 150; // px per second
function BouncingBrain({ reaction }) {
  const [played, setPlayed] = useState(null); // key of the last reaction that finished
  const current = reaction && reaction.key !== played ? reaction : null;
  const box = useRef(null);
  const squash = useRef(null);
  const bubbles = useRef(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; // stays put at its start spot
    const el = box.current;
    const size = el.offsetWidth;
    let x = window.innerWidth * 0.08, y = window.innerHeight * 0.3;
    let vx = BRAIN_SPEED, vy = BRAIN_SPEED * 0.75;
    let last = performance.now(), frame = 0;
    // A wall hit squashes the brain and puffs bubbles from the contact point (cx, cy), away from the wall (nx, ny).
    const hit = (scale, cx, cy, nx, ny) => {
      squash.current?.animate([{ transform: scale }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" });
      for (let i = 0; i < 6; i++) {
        const b = document.createElement("span");
        const r = 5 + Math.random() * 9;
        b.className = "absolute rounded-full border-2 border-[#a07a4f] bg-[#5e4126]/55 shadow-[0_0_6px_rgb(120_85_50/0.7)]"; // muddy brown
        Object.assign(b.style, { left: `${cx - r}px`, top: `${cy - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
        bubbles.current?.append(b);
        const dx = nx * (20 + Math.random() * 50) + (Math.random() - 0.5) * 40;
        const dy = ny * (20 + Math.random() * 50) - 30 - Math.random() * 60; // bubbles drift upwards
        b.animate([{ transform: "translate(0, 0) scale(0.4)", opacity: 0.9 }, { transform: `translate(${dx}px, ${dy}px) scale(1.1)`, opacity: 0 }],
          { duration: 700 + Math.random() * 500, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }).onfinish = () => b.remove();
      }
    };
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); // a background tab resumes without a jump
      last = now;
      const maxX = window.innerWidth - size, maxY = window.innerHeight - size;
      x += vx * dt; y += vy * dt;
      if (x <= 0 || x >= maxX) {
        const left = x <= 0;
        x = Math.max(0, Math.min(maxX, x)); vx = -vx;
        hit("scale(0.7, 1.2)", left ? 0 : maxX + size, y + size / 2, left ? 1 : -1, 0);
      }
      if (y <= 0 || y >= maxY) {
        const top = y <= 0;
        y = Math.max(0, Math.min(maxY, y)); vy = -vy;
        hit("scale(1.2, 0.7)", x + size / 2, top ? 0 : maxY + size, 0, top ? 1 : -1);
      }
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <>
    <div ref={bubbles} aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden" />
    <div ref={box} aria-hidden className="pointer-events-none fixed left-0 top-0 z-0 will-change-transform" style={{ transform: "translate3d(8vw, 30vh, 0)" }}>
      <div ref={squash}>
        {/* Remounted per reaction so its animation restarts; the swim loop never ends, so only reactions call setPlayed. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={current?.key ?? "swim"} src="/brain.svg" alt="" onAnimationEnd={() => reaction && setPlayed(reaction.key)}
          className={cn(current ? `brain-${current.name}` : "swim", "size-9 drop-shadow-[0_0_12px_rgb(255_93_160/0.55)] sm:size-16")}
          style={{ imageRendering: "pixelated" }} />
      </div>
    </div>
    </>
  );
}

const Centered = ({ children }) => <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">{children}</main>;
