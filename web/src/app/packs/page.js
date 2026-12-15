"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "@/components/site-header";
import { api } from "@/lib/api";
import { CATEGORY_META } from "@/lib/game";
import { sfx } from "@/lib/sound";
import { cn } from "@/lib/utils";

// Each category as a themed pack: pick a format, or dive into an Unlimited run of just that pack.
export default function PacksPage() {
  const router = useRouter();
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(null);
  useEffect(() => { api("/games/modes").then(setMeta).catch((e) => setError(e.message)); }, []);

  async function unlimited(category) {
    setStarting(category);
    try {
      sfx.start();
      const { session } = await api("/games", { method: "POST", body: { mode: "UNLIMITED", category } });
      router.push(`/play/${session.id}`);
    } catch (e) {
      setError(e.message);
      setStarting(null);
    }
  }

  const count = (slug) => meta.pool.filter((p) => p.category === slug).reduce((n, p) => n + p.count, 0);
  const packs = meta?.categories.map((c) => ({ ...c, n: count(c.slug) })).sort((a, b) => (b.n > 0) - (a.n > 0));

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 pb-12">
        <div>
          <h1 className="text-xl sm:text-2xl">Themed packs</h1>
          <p className="text-muted-foreground">Beyond the daily: pick a topic and play it your way.</p>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!meta && !error && <p className="text-muted-foreground">Loading…</p>}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packs?.map((c) => {
            const { icon: Icon, accent } = CATEGORY_META[c.slug];
            const live = c.n > 0;
            return (
              <li key={c.slug} className={cn("neon-box flex flex-col bg-card", !live && "opacity-50")}>
                <div className={cn("relative grid h-28 place-items-center bg-gradient-to-br", accent)}>
                  <Icon className="size-12 text-white drop-shadow-[3px_3px_0_rgba(0,0,0,0.45)]" aria-hidden />
                  <span className="pixel absolute top-2 right-2 bg-background/80 px-2 py-1 text-[8px] text-primary">{live ? `${c.n} Qs` : "Coming soon"}</span>
                </div>
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <h2 className="text-[11px]">{c.name}</h2>
                  {live && (
                    <div className="mt-auto flex gap-2">
                      <Link className={buttonVariants({ size: "sm" })} href={`/play?category=${c.slug}`}>Play</Link>
                      <Button size="sm" variant="outline" onClick={() => unlimited(c.slug)} disabled={Boolean(starting) || c.n < 3}>{starting === c.slug ? "…" : "∞ Unlimited"}</Button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
