"use client";

import { useEffect, useState } from "react";
import { skyAt } from "@/lib/sky";

const PHASE = { night: "☾ Night", dawn: "◐ Dawn", day: "☀ Day", dusk: "◑ Dusk" };

/** Live local clock and date; the backdrop's sky follows the same time. */
export function SkyClock() {
  const [now, setNow] = useState(null); // set after mount: server and browser clocks differ

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!now) return null;
  const phase = skyAt(now.getHours() + now.getMinutes() / 60).phase;
  return (
    <div className="neon-box pointer-events-none fixed right-3 bottom-3 z-40 bg-background/85 px-3 py-2 text-right backdrop-blur-sm">
      <time dateTime={now.toISOString()} className="block">
        <span className="pixel block text-xs text-primary tabular-nums">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
        <span className="mt-1 block text-[11px] uppercase tracking-widest text-foreground/90">
          {now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
        </span>
      </time>
      <span className="mt-0.5 block text-[10px] uppercase tracking-widest text-accent">{PHASE[phase]}</span>
    </div>
  );
}
