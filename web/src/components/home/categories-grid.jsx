"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

// Category tiles with live question counts; empty ones show as "coming soon".
export function CategoriesGrid() {
  const [meta, setMeta] = useState(null);
  useEffect(() => { api("/games/modes").then(setMeta).catch(() => setMeta({ categories: [], pool: [] })); }, []);
  if (!meta) return <p className="text-sm text-muted-foreground">Loading categories…</p>;
  const count = (slug) => meta.pool.filter((p) => p.category === slug).reduce((n, p) => n + p.count, 0);
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {meta.categories.map((c) => {
        const n = count(c.slug);
        return (
          <li key={c.slug}>
            <Link href={`/play?category=${c.slug}`} aria-disabled={!n} className={cn("flex h-full flex-col gap-1 neon-box bg-card p-4 transition-colors", n ? "hover:border-primary" : "pointer-events-none opacity-50")}>
              <span className="font-medium">{c.name}</span>
              <span className="text-xs text-muted-foreground">{n ? `${n.toLocaleString()} questions` : "Coming soon"}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
