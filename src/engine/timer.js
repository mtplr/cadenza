// Countdown that runs only while the metronome plays. Pure.
export function createTimer(minutes) {
  let left = minutes * 60;
  let started = null;
  const remaining = (now) => Math.max(0, started === null ? left : left - (now - started));
  return {
    remaining,
    start(now) { started ??= now; },
    pause(now) {
      left = remaining(now);
      started = null;
    },
  };
}

export function formatTime(seconds) {
  const total = Math.ceil(seconds - 1e-6);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
