// The running metronome: schedules beats on the audio clock and applies accent, exercise, timer and spring.
import { createAudioClock, createConductor, START_PHASE } from "../engine/beat.js";
import { createPractice } from "../engine/practice.js";
import { createTimer } from "../engine/timer.js";
import { playBell, playRatchet, playTick, TICKS_URL } from "./sounds.js";

const TICK_MS = 25;
const LIMITER_DELAY = 0.006; // look-ahead of the DynamicsCompressor
const DISPLAY_DELAY = 0.025; // a frame reaches the screen about one and a half frames after it starts

/**
 * @param settings live settings object (bpm, volume, accent, finish, windUp)
 * @param spring see engine/spring.js
 * @param on {stop(reason), bpm(bpm)}
 */
export function createPlayer({ settings, spring, on }) {
  let context = null;
  let master = null;
  let buffer = null;
  let loading = null;
  let output = null; // per run: disconnecting it silences the beats already scheduled
  let conductor = null;
  let clock = null;
  let interval = null;
  let ending = null;
  let barStart = 0;
  let accent = 0;
  let practice = null;
  let timer = null;
  let pendingBpm = [];
  let count = 0; // beats scheduled in this run

  const level = () => settings.volume ** 2 * 1.6;
  const latency = () => context.outputLatency || context.baseLatency || 0;

  /** Must be called from a user gesture (iOS). */
  function unlock() {
    if (!context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      context = new Context({ latencyHint: "interactive" });
      master = context.createGain();
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -3;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      master.gain.value = level();
      master.connect(limiter).connect(context.destination);
    }
    if (context.state !== "running") void context.resume();
    loading ??= fetch(TICKS_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data))
      .then((decoded) => { buffer = decoded; })
      .catch((error) => {
        loading = null;
        throw new Error(`Suono non caricato: ${error.message}`);
      });
    return loading;
  }

  function schedule() {
    const now = context.currentTime;
    while (pendingBpm.length && pendingBpm[0].time <= now) on.bpm(pendingBpm.shift().bpm);
    if (ending) return;
    // in the background timers slow down to one per second: schedule further ahead
    const horizon = now + (document.hidden ? 1.6 : 0.12);
    while (conductor.nextTime() < horizon) {
      const time = conductor.nextTime();
      if (timer && timer.remaining(time) <= 0) return finish("timer", time);
      if (settings.windUp && spring.energy <= 0) return finish("spring", time);

      const index = count;
      const inBar = (index - barStart) % (accent || 4);
      let step = null;
      if (practice && inBar === 0) {
        step = practice.bar(time);
        if (step.stop) return finish("practice", time);
      }
      conductor.take();
      count += 1;
      if (step && step.bpm !== conductor.bpm) {
        conductor.setBpm(step.bpm, time);
        pendingBpm.push({ time, bpm: step.bpm });
      }
      if (settings.windUp) spring.beat();
      playTick(context, output, buffer, time, index, settings.finish);
      if (accent && (index - barStart) % accent === 0) playBell(context, output, time);
    }
  }
  function finish(reason, time) {
    ending = setTimeout(() => {
      stop();
      if (reason === "timer") [0, 0.35, 0.7].forEach((delay) => playBell(context, master, context.currentTime + delay));
      on.stop(reason);
    }, Math.max(0, (time - context.currentTime) * 1000));
  }

  async function start() {
    await unlock();
    if (interval) return;
    output = context.createGain();
    output.connect(master);
    accent = settings.accent;
    barStart = 0;
    count = 0;
    // the first swing: from one side to the first tick
    conductor = createConductor(context.currentTime + Math.max(0.12, (-START_PHASE * 60) / settings.bpm), settings.bpm);
    clock = createAudioClock();
    timer?.start(context.currentTime);
    interval = setInterval(schedule, TICK_MS);
    schedule();
  }

  function stop() {
    clearInterval(interval);
    clearTimeout(ending);
    interval = null;
    ending = null;
    pendingBpm = [];
    output?.disconnect();
    output = null;
    if (context) timer?.pause(context.currentTime);
    conductor = null;
  }

  document.addEventListener("visibilitychange", () => {
    if (interval) schedule();
  });

  return {
    unlock,
    start,
    /** After a start: null if the sound can be heard, otherwise why not. */
    async silence() {
      if (!context) return null;
      const before = context.currentTime;
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (context.state !== "running" || context.currentTime === before) return "blocked";
      return settings.volume < 0.05 ? "muted" : null;
    },
    stop,
    get running() { return interval !== null; },
    /**
     * Phase for the frame started at `frameTime` (ms, from requestAnimationFrame):
     * an integer exactly when a beat is heard while that frame is on screen.
     */
    phase(frameTime) {
      if (!conductor) return null;
      const shown = clock.at(context.currentTime, performance.now() / 1000, frameTime / 1000 + DISPLAY_DELAY);
      return conductor.phase(shown - latency() - LIMITER_DELAY);
    },
    setBpm(bpm) {
      conductor?.setBpm(bpm, context.currentTime);
      if (interval) schedule(); // a faster tempo may put the next beat before the next timer tick
    },
    setVolume() {
      master?.gain.setTargetAtTime(level(), context.currentTime, 0.02);
    },
    /** A new accent starts a new bar. */
    setAccent() {
      accent = settings.accent;
      barStart = count;
    },
    setExercise(exercise) {
      practice = exercise ? createPractice(exercise) : null;
      barStart = count;
    },
    setTimer(minutes) {
      timer = minutes ? createTimer(minutes) : null;
      if (interval) timer?.start(context.currentTime);
    },
    /** Seconds left, or null without a timer. */
    timeLeft() {
      return timer ? timer.remaining(context?.currentTime ?? 0) : null;
    },
    /** Winding sound: `teeth` clicks. */
    async ratchet(teeth = 1) {
      await unlock();
      for (let i = 0; i < teeth; i += 1) playRatchet(context, master, context.currentTime + i * 0.045);
    },
    async bell() {
      await unlock();
      playBell(context, master, context.currentTime);
    },
  };
}
