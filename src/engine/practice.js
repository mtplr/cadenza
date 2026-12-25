// Speed exercise: from one tempo to another, one step every N bars or seconds. Pure.
import { clampBpm } from "./tempo.js";

export const UNITS = ["bars", "seconds"];
export const ENDS = ["hold", "stop", "restart"];

const clampInt = (value, min, max, fallback) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

export function normalizeExercise(value = {}) {
  return {
    name: String(value.name ?? "").trim().slice(0, 40),
    from: clampBpm(value.from, 60),
    to: clampBpm(value.to, 120),
    step: clampInt(value.step, 1, 40, 4),
    every: clampInt(value.every, 1, 600, 4),
    unit: UNITS.includes(value.unit) ? value.unit : "bars",
    end: ENDS.includes(value.end) ? value.end : "hold",
  };
}

/** `bar(time)` must be called at the start of every bar, the first one included. */
export function createPractice(config) {
  const { from, to, step, every, unit, end } = config;
  let bpm = from;
  let bars = -1;
  let since = null;
  return {
    get bpm() { return bpm; },
    bar(time) {
      bars += 1;
      since ??= time;
      const due = unit === "bars" ? bars >= every : time - since >= every - 1e-6;
      let stop = false;
      if (due) {
        bars = 0;
        since = time;
        if (bpm !== to) bpm = to > from ? Math.min(to, bpm + step) : Math.max(to, bpm - step);
        else if (end === "stop") stop = true;
        else if (end === "restart") bpm = from;
      }
      return { bpm, stop };
    },
  };
}
