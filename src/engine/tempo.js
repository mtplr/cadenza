// Tempo: the printed scale, names, weight position and tap tempo. Pure.
export const BPM_MIN = 40;
export const BPM_MAX = 208;

export const SCALE_LEFT = [40, 44, 48, 52, 56, 60, 66, 72, 80, 88, 96, 104, 112, 120, 132, 144, 160, 176, 192, 208];
export const SCALE_RIGHT = [42, 46, 50, 54, 58, 63, 69, 76, 84, 92, 100, 108, 116, 126, 138, 152, 168, 184, 200];

// [name, first BPM of the range, BPM where the name is printed on the plate]
export const TEMPI = [
  ["Grave", 40, 42], ["Largo", 44, 46], ["Lento", 50, 52], ["Adagio", 55, 56], ["Larghetto", 60, 61],
  ["Adagietto", 65, 66], ["Andante", 69, 72], ["Andantino", 76, 80], ["Maestoso", 84, 88], ["Moderato", 92, 96],
  ["Allegretto", 104, 108], ["Animato", 116, 120], ["Allegro", 126, 132], ["Assai", 138, 144],
  ["Vivace", 152, 160], ["Presto", 176, 184], ["Prestissimo", 200, 208],
];

export function clampBpm(value, fallback = 96) {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.min(BPM_MAX, Math.max(BPM_MIN, number)) : fallback;
}

export const tempoName = (bpm) => TEMPI.findLast(([, from]) => bpm >= from)?.[0] ?? TEMPI[0][0];

// every printed mark, left and right: on a real plate they are evenly spaced
const MARKS = [...SCALE_LEFT, ...SCALE_RIGHT].sort((a, b) => a - b);
const LAST = MARKS.length - 1;

/** 0 = weight at the top (slowest), 1 = at the bottom (fastest). Linear between two marks. */
export function weightPosition(bpm) {
  let i = 0;
  while (i < LAST - 1 && bpm > MARKS[i + 1]) i += 1;
  return (i + (bpm - MARKS[i]) / (MARKS[i + 1] - MARKS[i])) / LAST;
}
export function bpmFromPosition(position) {
  const at = Math.min(1, Math.max(0, position)) * LAST;
  const i = Math.min(LAST - 1, Math.floor(at));
  return clampBpm(MARKS[i] + (at - i) * (MARKS[i + 1] - MARKS[i]));
}

/** Returns a function: call it with the time (s) of each tap, get the BPM or null. */
export function createTap({ pause = 2, keep = 5 } = {}) {
  let taps = [];
  return (time) => {
    if (taps.length && time - taps.at(-1) > pause) taps = [];
    taps.push(time);
    taps = taps.slice(-keep);
    if (taps.length < 2) return null;
    return clampBpm((60 * (taps.length - 1)) / (taps.at(-1) - taps[0]));
  };
}
