// The running metronome: schedules beats on the audio clock and applies accent, exercise, timer and spring.
import { createAudioClock, createConductor, START_PHASE } from "../engine/beat.js";
import { createPractice } from "../engine/practice.js";
import { createTimer } from "../engine/timer.js";
import { setAudioSession } from "./mic.js";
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
  let drill = null; // the exercise behind `practice`
  let broken = false; // the sound was found blocked: replace the context at the next gesture

  const level = () => settings.volume ** 2 * 1.6;
  const latency = () => context.outputLatency || context.baseLatency || 0;

  function create() {
    const Context = window.AudioContext || window.webkitAudioContext;
    setAudioSession("playback");
    context = new Context({ latencyHint: "interactive" });
    master = context.createGain();
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    master.gain.value = level();
    master.connect(limiter).connect(context.destination);
    broken = false;
  }

  /** Must be called from a user gesture (iOS). */
  function unlock() {
    if (!context || context.state === "closed") create();
    // refused outside a gesture: the next one tries again
    if (context.state !== "running") context.resume().catch(() => {});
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

  /**
   * Replaces the audio context. Synchronous, so it stays inside the user gesture
   * and a metronome that was playing is still playing when the click reaches it.
   */
  function rebuild() {
    const resume = interval !== null && buffer !== null;
    stop(); // the timer is paused on the old clock
    context?.close().catch(() => {});
    create();
    context.resume().catch(() => {});
    if (drill) { // its bars were counted on the old clock: it starts again
      practice = createPractice(drill);
      on.bpm(drill.from);
    }
    if (resume) run();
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
    run();
  }

  function run() {
    if (interval) return;
    setAudioSession("playback");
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
    rebuild,
    /** To call on a click or key: replaces a context found blocked or closed. */
    revive() {
      if (!context || !(broken || context.state === "closed")) return false;
      rebuild();
      return true;
    },
    /** Closes the audio for good (before the app is wiped). */
    async shutdown() {
      stop();
      await context?.close().catch(() => {});
    },
    /** After a start: null if the sound can be heard, otherwise why not. */
    async silence() {
      if (!context) return null;
      const checked = context;
      const before = checked.currentTime;
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (checked !== context) return null; // replaced meanwhile
      if (context.state !== "running" || context.currentTime === before) {
        broken = true;
        return "blocked";
      }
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
      drill = exercise;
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
