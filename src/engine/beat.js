// Beat times and pendulum phase on a single clock. Pure.
// phase = beat number: integer values are the instants in which a tick is heard.

export const SWING = 0.42; // full amplitude, radians
// A real escapement strikes past the center, with the arm going outwards:
// 14 degrees out of a 45 degree swing (measured: arXiv 2201.06161).
const ESCAPE = 14 / 45;
export const ESCAPE_ANGLE = SWING * ESCAPE;
/** How far (in beats) the tick falls after the center crossing. */
const lead = (swing) => Math.asin(Math.min(1, ESCAPE / swing)) / Math.PI;
/** At the start the arm is released from one side. */
export const START_PHASE = -0.5 - lead(1);

/** Angle of the rod for a phase; swing 0..1 is the amplitude left by the spring. */
export function armAngle(phase, swing) {
  if (phase === null || swing <= 0) return 0;
  return -SWING * swing * Math.sin(Math.PI * (phase + lead(swing)));
}

/**
 * Audio time at a given performance time. currentTime advances in steps and is jittery:
 * only its distance from the performance clock is kept, and smoothed.
 */
export function createAudioClock() {
  let offset = null;
  return {
    at(currentTime, now, target) {
      const sample = currentTime - now;
      if (offset === null || Math.abs(sample - offset) > 0.05) offset = sample;
      else offset += (sample - offset) * 0.05;
      return target + offset;
    },
  };
}

export function createConductor(startTime, startBpm) {
  let anchor = { time: startTime, phase: 0, bpm: startBpm };
  let next = 0;
  const knots = []; // recent {time, phase} points, to read the phase slightly in the past

  const timeOf = (index) => anchor.time + ((index - anchor.phase) * 60) / anchor.bpm;
  const remember = (time, phase) => {
    knots.push({ time, phase });
    if (knots.length > 64) knots.shift();
  };

  return {
    get bpm() { return anchor.bpm; },
    nextTime: () => timeOf(next),
    /** Schedules the next beat. */
    take() {
      const beat = { index: next, time: timeOf(next) };
      anchor = { time: beat.time, phase: beat.index, bpm: anchor.bpm };
      remember(beat.time, beat.index);
      next += 1;
      return beat;
    },
    /** New tempo from `now`; a beat already scheduled after `now` stays where it is. */
    setBpm(bpm, now) {
      if (bpm === anchor.bpm) return;
      if (now > anchor.time && next > 0) {
        const phase = anchor.phase + ((now - anchor.time) * anchor.bpm) / 60;
        anchor = { time: now, phase, bpm };
        remember(now, phase);
      } else {
        anchor = { ...anchor, bpm };
      }
    },
    phase(time) {
      const last = knots.at(-1);
      if (!last || time >= last.time) {
        const phase = anchor.phase + ((time - anchor.time) * anchor.bpm) / 60;
        return Math.max(START_PHASE, Math.min(next, phase));
      }
      for (let i = knots.length - 1; i > 0; i -= 1) {
        const a = knots[i - 1];
        if (time >= a.time) {
          const b = knots[i];
          return a.phase + ((time - a.time) / (b.time - a.time)) * (b.phase - a.phase);
        }
      }
      return Math.max(START_PHASE, knots[0].phase + ((time - knots[0].time) * anchor.bpm) / 60);
    },
  };
}
