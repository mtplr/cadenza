import test from "node:test";
import assert from "node:assert/strict";
import { BPM_MIN, BPM_MAX, SCALE_LEFT, SCALE_RIGHT, clampBpm, tempoName, weightPosition, bpmFromPosition, createTap } from "../src/engine/tempo.js";
import { createConductor, createAudioClock, armAngle, ESCAPE_ANGLE, START_PHASE } from "../src/engine/beat.js";
import { createPractice, normalizeExercise } from "../src/engine/practice.js";
import { createTimer, formatTime } from "../src/engine/timer.js";
import { createSpring, BEATS_PER_WIND } from "../src/engine/spring.js";
import { normalizeSettings } from "../src/engine/settings.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("BPM range and tempo names", () => {
  assert.equal(clampBpm(10), BPM_MIN);
  assert.equal(clampBpm(999), BPM_MAX);
  assert.equal(clampBpm("abc"), 96);
  assert.equal(tempoName(40), "Grave");
  assert.equal(tempoName(72), "Andante");
  assert.equal(tempoName(208), "Prestissimo");
});

test("weight: slow at the top, fast at the bottom, reversible", () => {
  assert.equal(weightPosition(40), 0);
  assert.equal(weightPosition(208), 1);
  for (let bpm = 40; bpm <= 208; bpm += 1) assert.equal(bpmFromPosition(weightPosition(bpm)), bpm);
  assert.equal(bpmFromPosition(-1), 40);
  assert.equal(bpmFromPosition(2), 208);
});

test("tap tempo: average of the taps, restarts after a pause", () => {
  const tap = createTap();
  assert.equal(tap(0), null);
  assert.equal(tap(0.5), 120);
  assert.equal(tap(1), 120);
  assert.equal(tap(10), null);
  assert.equal(tap(11), 60);
});

test("conductor: exact spacing, no drift", () => {
  const conductor = createConductor(1, 208);
  let last;
  for (let i = 0; i <= 2080; i += 1) last = conductor.take();
  assert.equal(last.index, 2080);
  near(last.time, 1 + 600, 1e-6);
});

test("conductor: the arm crosses the center on every beat and stays continuous on tempo change", () => {
  const conductor = createConductor(1, 60);
  conductor.take(); // beat 0 at t=1
  near(conductor.phase(1), 0);
  near(conductor.phase(1.5), 0.5);
  conductor.setBpm(120, 1.5);
  near(conductor.phase(1.5), 0.5); // no jump
  near(conductor.nextTime(), 1.75);
  const beat = conductor.take();
  near(beat.time, 1.75);
  near(conductor.phase(1.75), 1);
});

test("conductor: an already scheduled beat does not move", () => {
  const conductor = createConductor(1, 60);
  conductor.take();
  conductor.take(); // beat 1 scheduled at t=2
  conductor.setBpm(120, 1.9);
  near(conductor.nextTime(), 2.5);
  near(conductor.phase(1.9), 0.9);
});

test("conductor: before the first beat the arm comes from one side", () => {
  const conductor = createConductor(1, 60);
  near(conductor.phase(0.3), START_PHASE);
  near(conductor.phase(0), START_PHASE);
});

test("practice by bars: raises at the start of a bar, then holds", () => {
  const practice = createPractice({ from: 60, to: 66, step: 4, every: 2, unit: "bars", end: "hold" });
  assert.equal(practice.bpm, 60);
  const seen = [];
  for (let bar = 0; bar < 8; bar += 1) seen.push(practice.bar(bar).bpm);
  assert.deepEqual(seen, [60, 60, 64, 64, 66, 66, 66, 66]);
});

test("practice by seconds, stop and restart at the target", () => {
  const stop = createPractice({ from: 100, to: 110, step: 10, every: 10, unit: "seconds", end: "stop" });
  stop.bar(0);
  assert.equal(stop.bar(9).bpm, 100);
  assert.equal(stop.bar(10).bpm, 110);
  assert.equal(stop.bar(19).stop, false);
  assert.equal(stop.bar(20).stop, true);
  const again = createPractice({ from: 100, to: 110, step: 10, every: 1, unit: "bars", end: "restart" });
  assert.deepEqual([0, 1, 2, 3].map((t) => again.bar(t).bpm), [100, 110, 100, 110]);
});

test("practice can also slow down", () => {
  const down = createPractice({ from: 100, to: 90, step: 5, every: 1, unit: "bars", end: "hold" });
  assert.deepEqual([0, 1, 2, 3].map((t) => down.bar(t).bpm), [100, 95, 90, 90]);
});

test("exercise values are kept in range", () => {
  const value = normalizeExercise({ from: 1, to: 999, step: 0, every: -3, unit: "x", end: "y", name: "  Scale  " });
  assert.deepEqual(value, { name: "Scale", from: 40, to: 208, step: 1, every: 1, unit: "bars", end: "hold" });
});

test("timer counts only while running", () => {
  const timer = createTimer(1);
  assert.equal(timer.remaining(0), 60);
  timer.start(10);
  assert.equal(timer.remaining(40), 30);
  timer.pause(40);
  assert.equal(timer.remaining(100), 30);
  timer.start(100);
  assert.equal(timer.remaining(130), 0);
  assert.equal(formatTime(90), "1:30");
  assert.equal(formatTime(0.2), "0:01");
});

test("spring runs down, loses swing at the end, can be wound again", () => {
  const spring = createSpring(0);
  assert.equal(spring.swing(), 0);
  spring.wind(1);
  assert.equal(spring.energy, 1);
  for (let i = 0; i < BEATS_PER_WIND * 0.5; i += 1) spring.beat();
  assert.equal(spring.swing(), 1);
  for (let i = 0; i < BEATS_PER_WIND * 0.47; i += 1) spring.beat();
  assert.ok(spring.swing() > 0 && spring.swing() < 1);
  for (let i = 0; i < BEATS_PER_WIND; i += 1) spring.beat();
  assert.equal(spring.energy, 0);
});

test("saved settings are sanitized", () => {
  const settings = normalizeSettings({ bpm: 500, volume: 7, accent: 5, finish: "oro", exercises: [null, { name: "A" }, {}] });
  assert.equal(settings.bpm, 208);
  assert.equal(settings.volume, 1);
  assert.equal(settings.accent, 0);
  assert.equal(settings.finish, "nero");
  assert.deepEqual(settings.exercises.map((e) => e.name), ["A"]);
});

test("escapement: the tick falls past the center, with the arm moving outwards", () => {
  const full = 0.42;
  for (const swing of [1, 0.6, 0.35]) {
    for (let beat = 0; beat < 4; beat += 1) {
      const at = armAngle(beat, swing);
      near(Math.abs(at), ESCAPE_ANGLE);
      assert.equal(Math.sign(at), beat % 2 ? 1 : -1, "sides alternate");
      assert.ok(Math.abs(armAngle(beat + 0.01, swing)) > Math.abs(at), "outwards");
    }
  }
  near(ESCAPE_ANGLE, (full * 14) / 45);
  near(Math.abs(armAngle(START_PHASE, 1)), full); // starts from the extreme
  assert.equal(armAngle(null, 1), 0);
});

test("audio clock: smooths the staircase of currentTime and follows jumps", () => {
  const clock = createAudioClock();
  let worst = 0;
  for (let ms = 0; ms < 4000; ms += 16.7) {
    const real = 10 + ms / 1000;
    const stepped = Math.floor(real / 0.016) * 0.016;
    const got = clock.at(stepped, ms / 1000, ms / 1000);
    if (ms > 1000) worst = Math.max(worst, Math.abs(got - (real - 0.008)));
  }
  assert.ok(worst < 0.003, String(worst));
  near(clock.at(50, 5, 5.02), 50.02, 1e-6); // resumed after a pause: no slow drift
});

test("scale plate: the printed marks are evenly spaced, as on a real metronome", () => {
  const marks = [...SCALE_LEFT, ...SCALE_RIGHT].sort((a, b) => a - b);
  marks.forEach((bpm, i) => near(weightPosition(bpm), i / (marks.length - 1)));
  for (let bpm = 41; bpm <= 208; bpm += 1) assert.ok(weightPosition(bpm) > weightPosition(bpm - 1), String(bpm));
});
