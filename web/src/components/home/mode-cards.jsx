"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { MODE_META, NEW_MODES } from "@/lib/game";
import { sfx } from "@/lib/sound";
import { cn } from "@/lib/utils";

const FEATURED = [
  ...NEW_MODES.map((m) => [m.id, m.name]),
  ["MIXED", "Mixed Challenge"], ["HIGHER_LOWER", "Higher or Lower"], ["MULTIPLE_CHOICE", "Multiple Choice"], ["TRUE_FALSE", "True or False"],
  ["RANKING", "Ranking"], ["ESTIMATION", "Closest Wins"],
];

/** Home page game modes: one click starts the game. */
export function ModeCards() {
  const router = useRouter();
  const [starting, setStarting] = useState(null);
  const [error, setError] = useState("");
  // Next keeps this page mounted but hidden after leaving it, so unlock the cards for the way back.
  useEffect(() => () => setStarting(null), []);

  async function start(mode) {
    setStarting(mode);
    setError("");
    try {
      sfx.start();
      const { session } = await api("/games", { method: "POST", body: { mode } });
      router.push(`/play/${session.id}`);
    } catch (e) {
      setError(e.message);
      setStarting(null);
    }
  }

  return (
    <>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURED.map(([id, name]) => {
          const { icon: Icon, blurb, accent } = MODE_META[id];
          return (
            <li key={id}>
              <button type="button" onClick={() => start(id)} disabled={Boolean(starting)}
                className={cn("neon-box flex h-full w-full flex-col gap-3 bg-card p-5 text-left transition-colors hover:bg-primary/10", starting && starting !== id && "opacity-50")}>
                <span className={cn("grid size-10 place-items-center bg-gradient-to-br text-white", accent)}><Icon className="size-5" aria-hidden /></span>
                <span className="pixel text-[9px]">{starting === id ? "Starting…" : name}</span>
                <span className="text-sm text-muted-foreground">{blurb}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
