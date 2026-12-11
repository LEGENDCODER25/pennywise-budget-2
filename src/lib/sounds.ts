import type { ReminderSound } from "./finance";

export const SOUNDS: { value: ReminderSound; label: string }[] = [
  { value: "chime", label: "Chime" },
  { value: "bell", label: "Bell" },
  { value: "beep", label: "Beep" },
  { value: "none", label: "No sound" },
];

const NOTES: Record<ReminderSound, [number, number][]> = {
  chime: [[880, 0], [1320, 0.18]],
  bell: [[660, 0], [660, 0.5]],
  beep: [[1000, 0], [1000, 0.15], [1000, 0.3]],
  none: [],
};

/** Plays a short tone in the browser (call from a tap so iPhone allows audio). */
export function playSound(sound: ReminderSound = "chime") {
  const notes = NOTES[sound];
  if (!notes.length || typeof window === "undefined") return;
  try {
    const ctx = new AudioContext();
    for (const [freq, at] of notes) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = sound === "beep" ? "square" : "sine";
      o.frequency.value = freq;
      const t = ctx.currentTime + at;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (sound === "bell" ? 0.45 : 0.14));
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.5);
    }
    setTimeout(() => void ctx.close(), 1500);
  } catch {
    // Audio unavailable: reminders still show on screen.
  }
}

export function downloadFile(name: string, body: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
