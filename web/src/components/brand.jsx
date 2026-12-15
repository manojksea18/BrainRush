import Link from "next/link";
import { PixelBrain } from "@/components/pixel-brain";

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3" aria-label="BrainRush home">
      <PixelBrain size={36} />
      <span className="pixel glitch hidden text-sm text-foreground sm:inline">BrainRush</span>
    </Link>
  );
}
