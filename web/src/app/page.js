import Link from "next/link";
import { Database, Gamepad2, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { ArcadeHero } from "@/components/home/arcade-hero";
import { LeaderboardPreview } from "@/components/home/leaderboard-preview";
import { ModeCards } from "@/components/home/mode-cards";
import { CategoriesGrid } from "@/components/home/categories-grid";

const STEPS = [
  { icon: Database, title: "Real data in", text: "Facts are collected automatically from open sources like Wikidata and the World Bank." },
  { icon: ShieldCheck, title: "Code checks it", text: "Values are cross-checked between sources. Anything conflicting, ambiguous or outdated is left out." },
  { icon: Gamepad2, title: "You play", text: "Fresh questions every day, each with an explanation and its source." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-20 px-6 pb-16">
        <ArcadeHero />

        <section className="flex flex-col gap-4">
          <h2 className="text-sm">Game modes</h2>
          <ModeCards />
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <LeaderboardPreview />
          <section className="neon-box flex flex-col gap-4 bg-card p-6">
            <h2 className="text-xs">How it works</h2>
            <ol className="flex flex-col gap-4">
              {STEPS.map(({ icon: Icon, title, text }, i) => (
                <li key={title} className="flex gap-3">
                  <span className="pixel grid size-8 shrink-0 place-items-center bg-primary text-[10px] text-primary-foreground">{i + 1}</span>
                  <div>
                    <p className="flex items-center gap-2 font-bold"><Icon className="size-4 text-primary" aria-hidden />{title}</p>
                    <p className="text-sm text-muted-foreground">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <section className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm">Categories</h2>
            <Link href="/packs" className="text-sm text-primary underline-offset-4 hover:underline">All packs</Link>
          </div>
          <CategoriesGrid />
        </section>
      </main>
      <footer className="border-t-2 border-primary/30">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-6 py-8 text-xs text-muted-foreground sm:flex-row sm:justify-between">
          <p className="pixel text-[9px]">BrainRush · insert brain to continue</p>
          <p>Data from Wikidata (CC0) and the World Bank (CC BY 4.0). Scores are for fun, not a scientific IQ measure.</p>
        </div>
      </footer>
    </div>
  );
}
