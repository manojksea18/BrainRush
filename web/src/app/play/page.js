"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Heart, Infinity as InfinityIcon, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";
import { api } from "@/lib/api";
import { MODE_META, NEW_MODES } from "@/lib/game";
import { cn } from "@/lib/utils";
import { sfx } from "@/lib/sound";

const Chip = ({ active, disabled, onClick, children }) => (
  <button
    type="button" onClick={onClick} disabled={disabled} aria-pressed={active}
    className={cn(
      "rounded-full border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40",
      active ? "border-primary bg-primary/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground"
    )}
  >
    {children}
  </button>
);

// Which question formats a mode draws from; undefined = all of them.
const typeOf = (id) => (["MIXED", "YETI", "DARE"].includes(id) ? undefined : MODE_META[id].types ?? id);

export default function PlayPage() {
  const router = useRouter();
  const [meta, setMeta] = useState(null);
  const [category, setCategory] = useState(null);
  const [difficulty, setDifficulty] = useState(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(null); // id of the mode being started

  useEffect(() => {
    api("/games/modes").then((m) => {
      setMeta(m);
      const c = new URLSearchParams(window.location.search).get("category"); // from a pack card
      if (c && m.categories.some((x) => x.slug === c)) setCategory(c);
    }).catch((e) => setError(e.message));
  }, []);

  // Next keeps this page mounted but hidden after leaving it, so unlock the cards for the way back.
  useEffect(() => () => setStarting(null), []);

  // How many approved questions match each choice, so empty options can be disabled.
  const count = useMemo(() => (filter) =>
    (meta?.pool ?? []).filter((p) => Object.entries(filter).every(([k, v]) => !v || [v].flat().includes(p[k]))).reduce((n, p) => n + p.count, 0), [meta]);

  const min = meta?.questionsPerGame ?? 10; // a game always has this many questions

  async function start(mode) {
    setStarting(mode);
    setError("");
    try {
      sfx.start();
      const { session, repeats } = await api("/games", { method: "POST", body: { mode, ...(category && { category }), ...(difficulty && { difficulty }) } });
      router.push(`/play/${session.id}${repeats ? `?repeats=${repeats}` : ""}`);
    } catch (e) {
      setError(e.message);
      setStarting(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 pb-12">
        <div>
          <h1 className="text-xl sm:text-2xl">Choose your challenge</h1>
          <p className="text-muted-foreground">Click a game to start playing.</p>
        </div>

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!meta && !error && <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading" />}

        {meta && (
          <>
            <details className="neon-box bg-card">
              <summary className="pixel cursor-pointer p-4 text-[10px] text-primary">
                Questions: {meta.categories.find((c) => c.slug === category)?.name ?? "All categories"} · {difficulty ?? "Mixed difficulty"}
              </summary>
              <div className="flex flex-col gap-6 px-4 pb-4">
                <section className="flex flex-col gap-3">
                  <h2 className="text-sm font-medium text-muted-foreground">Category</h2>
                  <div className="flex flex-wrap gap-2">
                    <Chip active={!category} onClick={() => setCategory(null)}>All</Chip>
                    {meta.categories.map((c) => (
                      <Chip key={c.slug} active={category === c.slug} disabled={count({ category: c.slug, difficulty }) < min} onClick={() => setCategory(c.slug)}>{c.name}</Chip>
                    ))}
                  </div>
                </section>

                <section className="flex flex-col gap-3">
                  <h2 className="text-sm font-medium text-muted-foreground">Difficulty</h2>
                  <div className="flex flex-wrap gap-2">
                    <Chip active={!difficulty} onClick={() => setDifficulty(null)}>Mixed</Chip>
                    {meta.difficulties.map((d) => (
                      <Chip key={d} active={difficulty === d} disabled={count({ category, difficulty: d }) < min} onClick={() => setDifficulty(d)}>
                        <span className="capitalize">{d}</span>
                      </Chip>
                    ))}
                  </div>
                </section>
              </div>
            </details>

            <section aria-label="Game mode" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[...NEW_MODES, ...meta.modes].map((m, i) => {
                const { icon: Icon, blurb, accent } = MODE_META[m.id];
                const n = count({ type: typeOf(m.id), category, difficulty });
                return (
                  <motion.button
                    key={m.id} type="button" onClick={() => start(m.id)} disabled={Boolean(starting) || n < min}
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                    className={cn(
                      "group flex flex-col gap-3 rounded-2xl border bg-card p-5 text-left transition-all disabled:opacity-40",
                      starting === m.id ? "border-primary ring-2 ring-primary/40 disabled:opacity-100" : "border-border hover:border-primary hover:bg-primary/10"
                    )}
                  >
                    <span className={cn("grid size-10 place-items-center rounded-xl bg-gradient-to-br text-white", accent)}><Icon className="size-5" aria-hidden /></span>
                    <span className="flex items-center gap-2 font-semibold">{m.name}{m.pace && <span className="pixel bg-accent px-1.5 text-[8px] text-accent-foreground">New</span>}</span>
                    <span className="text-sm text-muted-foreground">{blurb}</span>
                    <span className="text-xs text-muted-foreground">{starting === m.id ? "Starting…" : <>{n} questions · {m.pace ?? (m.timeLimitSec ? `${m.timeLimitSec}s each` : "timer per format")}</>}</span>
                  </motion.button>
                );
              })}
            </section>
          </>
        )}

        {meta && (
          <div className="neon-box-accent flex items-center gap-4 bg-card p-4">
            <InfinityIcon className="size-8 shrink-0 text-accent" aria-hidden />
            <div className="flex-1 text-sm">
              <p className="pixel text-[10px] text-accent">Unlimited</p>
              <p className="text-muted-foreground">Every format mixed, no question limit. The run ends after 3 wrong answers <Heart className="inline size-3.5 fill-accent text-accent" aria-hidden /><Heart className="inline size-3.5 fill-accent text-accent" aria-hidden /><Heart className="inline size-3.5 fill-accent text-accent" aria-hidden />. Uses your category and difficulty picks.</p>
            </div>
            <Button variant="outline" onClick={() => start("UNLIMITED")} disabled={Boolean(starting) || count({ category, difficulty }) < min}>{starting === "UNLIMITED" ? "Starting…" : "Play"}</Button>
          </div>
        )}
      </main>
    </div>
  );
}
