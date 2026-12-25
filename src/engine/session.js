// Study session stopwatch and what the flip clock shows. Pure: the time is passed in (ms).

export function createSession(saved = 0) {
  let total = Number.isFinite(saved) && saved > 0 ? saved : 0;
  let since = null;
  return {
    get running() { return since !== null; },
    elapsed: (now) => total + (since === null ? 0 : Math.max(0, now - since)),
    /** Start, pause or resume. */
    toggle(now) {
      if (since !== null) {
        total += Math.max(0, now - since);
        since = null;
        return "paused";
      }
      since = now;
      return total ? "resumed" : "started";
    },
    reset() {
      total = 0;
      since = null;
    },
  };
}

const two = (n) => String(n).padStart(2, "0");

/** Four digits for the small window: minutes and seconds, after an hour hours and minutes. */
export function sessionDigits(ms) {
  const seconds = Math.min(99 * 3600 + 59 * 60, Math.floor(ms / 1000));
  const hours = seconds >= 3600;
  const [a, b] = hours ? [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60] : [Math.floor(seconds / 60), seconds % 60];
  return { digits: two(a) + two(b), hours, text: hours ? `${a}:${two(b)}` : `${two(a)}:${two(b)}` };
}

const DAYS = ["DOM", "LUN", "MAR", "MER", "GIO", "VEN", "SAB"];
const MONTHS = ["GEN", "FEB", "MAR", "APR", "MAG", "GIU", "LUG", "AGO", "SET", "OTT", "NOV", "DIC"];

export function clockParts(date, twelve) {
  const hour = date.getHours();
  return {
    hours: two(twelve ? hour % 12 || 12 : hour),
    minutes: two(date.getMinutes()),
    period: twelve ? (hour < 12 ? "AM" : "PM") : "",
    date: `${DAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`,
  };
}
