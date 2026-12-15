"use client";

import { Volume2, VolumeX } from "lucide-react";
import { setMuted, useMuted } from "@/lib/sound";

export function SoundToggle() {
  const muted = useMuted();
  return (
    <button type="button" onClick={() => setMuted(!muted)} aria-pressed={!muted} aria-label={muted ? "Turn sound on" : "Turn sound off"}
      className="grid size-9 place-items-center border-2 border-primary/50 text-primary hover:bg-primary/10">
      {muted ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
    </button>
  );
}
