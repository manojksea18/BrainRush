import { Flame, ShieldCheck, Zap } from "lucide-react";
import { PixelBrain } from "@/components/pixel-brain";
import { FORMAT_NAME } from "@/lib/game";
import { cn } from "@/lib/utils";

// Pixel yeti: o outline, w fur, s shaded fur, f face, e eye, t tooth, h horn.
const YETI = [
  "..h........h..",
  ".hh.oooooo.hh.",
  ".hoowwwwwwooh.",
  "..owwwwwwwwo..",
  ".owwffffffwwo.",
  ".owffeffeffwo.",
  ".owffffffffwo.",
  ".owwftfftfwwo.",
  "oowwwffffwwwoo",
  "owswwwwwwwwswo",
  "owsowwwwwwoswo",
  "oo.owwsswwo.oo",
  "...owwoowwo...",
  "...oooooooo...",
];
const YETI_COLOR = { o: "oklch(0.3 0.09 265)", w: "oklch(0.95 0.03 220)", s: "oklch(0.78 0.08 230)", f: "oklch(0.62 0.13 250)", e: "var(--brand-orange)", t: "white", h: "var(--accent)" };

const PixelYeti = ({ className }) => (
  <svg viewBox="0 0 14 14" className={className} shapeRendering="crispEdges" aria-hidden>
    {YETI.flatMap((row, y) => [...row].map((c, x) => c !== "." && <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={YETI_COLOR[c]} />))}
  </svg>
);

const YETI_MAX = 6; // same as the server's YETI_MAX

/** Yeti Chase: how close it is behind the brain. */
export function YetiTrack({ gap }) {
  const close = gap <= 2;
  return (
    <div className={cn("flex flex-col gap-2 bg-card/90 p-3", close ? "neon-box-accent" : "neon-box")}>
      <div className="relative h-12 border-b-2 border-dashed border-primary/50" aria-hidden>
        <div className="absolute bottom-0 transition-[left] duration-700 ease-out" style={{ left: `calc((100% - 6.75rem) * ${1 - gap / YETI_MAX})` }}><PixelYeti className="bob size-11" /></div>
        <div className="absolute right-0 bottom-0"><PixelBrain size={52} className="bob" /></div>
      </div>
      <p className={cn("pixel text-[9px]", close ? "text-accent" : "text-primary")} role="status">{gap ? `Yeti ${gap} ${gap === 1 ? "step" : "steps"} behind` : "The yeti got you!"}</p>
    </div>
  );
}

const LOSS = 75; // same as the server's DARE_LOSS
const STAKES = [
  { stake: 1, name: "Safe", icon: ShieldCheck, lose: "Nothing to lose", color: "text-emerald-400" },
  { stake: 2, name: "Bold", icon: Zap, lose: `Lose ${LOSS} if wrong`, color: "text-[var(--brand-orange)]" },
  { stake: 3, name: "All in", icon: Flame, lose: `Lose ${LOSS * 2} if wrong`, color: "text-accent" },
];

/** Triple Dare: what's coming, and how much to bet on it. */
export function Dare({ upNext, disabled, onPick }) {
  return (
    <section className="neon-box flex flex-col gap-6 bg-card p-6">
      <div className="flex flex-col gap-2">
        <p className="pixel text-[10px] text-primary">Next question</p>
        <h1 className="text-lg sm:text-2xl">{upNext.categoryName}</h1>
        <p className="text-muted-foreground"><span className="capitalize">{upNext.difficulty}</span> · {FORMAT_NAME[upNext.type]}</p>
      </div>
      <p className="font-semibold">Place your bet before you see it.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {STAKES.map(({ stake, name, icon: Icon, lose, color }) => (
          <button key={stake} type="button" disabled={disabled} onClick={() => onPick(stake)}
            className="flex items-center gap-4 border-2 border-border bg-background/60 p-4 text-left transition-colors hover:border-primary hover:bg-primary/10 disabled:opacity-50 sm:flex-col sm:text-center">
            <span className={cn("pixel text-2xl", color)}>×{stake}</span>
            <span className="flex flex-col gap-1">
              <span className="flex items-center gap-2 font-bold sm:justify-center"><Icon className={cn("size-4", color)} aria-hidden /> {name}</span>
              <span className="text-sm text-muted-foreground">{lose}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
