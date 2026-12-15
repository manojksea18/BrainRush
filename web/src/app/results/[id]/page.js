import { Suspense } from "react";
import { Results } from "@/components/game/results";

export const metadata = { title: "Results · BrainRush" };

export default function ResultsPage() {
  return (
    <Suspense fallback={<main className="flex flex-1 items-center justify-center text-muted-foreground">Loading results…</main>}>
      <Results />
    </Suspense>
  );
}
