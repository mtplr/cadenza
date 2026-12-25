// Wind-up spring: energy from 0 to 1, drained by each beat. Pure.
export const BEATS_PER_WIND = 2400; // about 20 minutes at 120 BPM
const WEAK = 0.08;

export function createSpring(initial = 0) {
  let energy = initial;
  return {
    get energy() { return energy; },
    wind(amount) { energy = Math.min(1, Math.max(0, energy + amount)); },
    beat() { energy = Math.max(0, energy - 1 / BEATS_PER_WIND); },
    /** Swing amplitude, 0..1: it shrinks when the spring is almost empty. */
    swing() {
      if (energy <= 0) return 0;
      return energy >= WEAK ? 1 : 0.35 + (0.65 * energy) / WEAK;
    },
  };
}
