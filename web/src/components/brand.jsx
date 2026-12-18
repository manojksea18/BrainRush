import Image from "next/image";
import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3" aria-label="BrainRush home">
      {/* Logo mark: a pixel brain split by a lightning bolt. SVG, so no resizing pipeline needed. */}
      <Image src="/logo.svg" alt="" width={36} height={36} unoptimized priority className="rounded-md" style={{ imageRendering: "pixelated" }} />
      <span className="pixel glitch hidden text-sm text-foreground sm:inline">BrainRush</span>
    </Link>
  );
}
