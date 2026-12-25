// Saved settings: defaults and sanitizing. Pure.
import { clampBpm } from "./tempo.js";
import { normalizeExercise } from "./practice.js";

export const ACCENTS = [0, 2, 3, 4, 6];
export const FINISHES = { nero: "Nero lucido", mogano: "Mogano", noce: "Noce", avorio: "Avorio" };
export const A4_RANGE = [415, 466];

const clamp = (value, min, max, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

export function normalizeSettings(value) {
  const v = value && typeof value === "object" ? value : {};
  return {
    bpm: clampBpm(v.bpm),
    volume: clamp(v.volume, 0, 1, 0.8),
    accent: ACCENTS.includes(v.accent) ? v.accent : 0,
    finish: Object.hasOwn(FINISHES, v.finish) ? v.finish : "nero",
    windUp: v.windUp === true,
    spring: clamp(v.spring, 0, 1, 0),
    instrument: typeof v.instrument === "string" ? v.instrument : "chromatic",
    a4: Math.round(clamp(v.a4, ...A4_RANGE, 440)),
    exercises: (Array.isArray(v.exercises) ? v.exercises : [])
      .filter((item) => item && typeof item === "object")
      .map(normalizeExercise)
      .filter((item) => item.name),
  };
}
