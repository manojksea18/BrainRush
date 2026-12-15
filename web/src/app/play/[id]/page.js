import { Suspense } from "react";
import { Game } from "@/components/game/game";

export const metadata = { title: "Playing · BrainRush" };

export default function GamePage() {
  return (
    <Suspense fallback={<main className="flex flex-1 items-center justify-center text-muted-foreground">Loading game…</main>}>
      <Game />
    </Suspense>
  );
}
