import { Suspense } from "react";
import { Profile } from "@/components/profile";

export const metadata = { title: "Player profile · BrainRush" };

export default function ProfilePage() {
  return <Suspense fallback={<main className="flex flex-1 items-center justify-center text-muted-foreground">Loading…</main>}><Profile /></Suspense>;
}
