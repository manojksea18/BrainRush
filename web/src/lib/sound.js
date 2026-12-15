"use client";

import { useSyncExternalStore } from "react";

// Retro sound effects synthesized with Web Audio (no audio files). Preference kept in localStorage.
let ctx = null;
let muted = typeof window !== "undefined" && localStorage.getItem("br_sound") === "off";
const listeners = new Set();

export function setMuted(value) {
  muted = value;
  localStorage.setItem("br_sound", value ? "off" : "on");
  listeners.forEach((l) => l());
}

export function useMuted() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => muted, () => false);
}

function play(notes, { dur = 0.08, type = "square", volume = 0.05 } = {}) {
  if (muted || typeof window === "undefined") return;
  try {
    ctx ??= new AudioContext();
    let t = ctx.currentTime;
    for (const freq of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
      t += dur;
    }
  } catch {
    // Audio unavailable: the game works silently.
  }
}

export const sfx = {
  start: () => play([392, 523, 659, 784]),
  correct: () => play([659, 988, 1319], { dur: 0.07 }),
  wrong: () => play([196, 147], { dur: 0.16, type: "sawtooth", volume: 0.04 }),
  tick: () => play([1200], { dur: 0.03, volume: 0.03 }),
  win: () => play([523, 659, 784, 1047, 1319], { dur: 0.09 }),
};
