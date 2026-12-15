"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "@/components/brand";
import { SoundToggle } from "@/components/sound-toggle";
import { buttonVariants } from "@/components/ui/button";
import { useMe } from "@/lib/use-me";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/play", label: "Play" },
  { href: "/packs", label: "Packs" },
  { href: "/archive", label: "Archive" },
  { href: "/leaderboard", label: "Ranks" },
];

export function SiteHeader({ children }) {
  const me = useMe();
  const path = usePathname();
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 p-6">
      <Brand />
      <nav className="flex flex-wrap items-center justify-end gap-1" aria-label="Main">
        {children}
        {!children && LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}
            className={cn(buttonVariants({ variant: "ghost" }), path === l.href && "text-primary underline decoration-2 underline-offset-8")}>{l.label}</Link>
        ))}
        {!children && me && <Link className={buttonVariants({ variant: "ghost" })} href="/dashboard">Me</Link>}
        {!children && me === null && <Link className={buttonVariants({ variant: "outline" })} href="/login">Log in</Link>}
        <SoundToggle />
      </nav>
    </header>
  );
}
