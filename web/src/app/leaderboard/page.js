import { Suspense } from "react";
import { Leaderboard } from "@/components/leaderboard";

export const metadata = { title: "Leaderboard · BrainRush" };

export default function LeaderboardPage() {
  return <Suspense fallback={<main className="flex flex-1 items-center justify-center text-muted-foreground">Loading…</main>}><Leaderboard /></Suspense>;
}
