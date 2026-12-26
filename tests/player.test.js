import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer } from "../src/audio/player.js";

const contexts = [];
const node = () => {
  const param = { value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const self = { gain: param, frequency: param, threshold: param, ratio: param, attack: param, playbackRate: param, Q: param, start() {}, stop() {}, disconnect() {} };
  self.connect = (next) => next;
  return self;
};
class FakeContext {
  state = "running";
  currentTime = 0;
  destination = node();
  constructor() { contexts.push(this); }
  createGain() { return node(); }
  createDynamicsCompressor() { return node(); }
  createBufferSource() { return node(); }
  createBiquadFilter() { return node(); }
  createOscillator() { return node(); }
  async resume() {}
  async close() { this.state = "closed"; }
  async decodeAudioData() { return {}; }
}
globalThis.window = { AudioContext: FakeContext };
globalThis.document = { hidden: false, addEventListener() {} };
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });

function setup(t) {
  contexts.length = 0;
  const settings = { bpm: 120, volume: 0.8, accent: 0, finish: "nero", windUp: false };
  const bpms = [];
  const player = createPlayer({ settings, spring: { energy: 1, beat() {} }, on: { stop() {}, bpm: (bpm) => { settings.bpm = bpm; bpms.push(bpm); } } });
  t.after(() => player.stop()); // a failed assertion must not leave the interval running
  return { player, settings, bpms };
}

test("player: a frozen audio clock is rebuilt once, at the next gesture", async (t) => {
  const { player } = setup(t);
  await player.start();
  assert.equal(await player.silence(), "blocked"); // running, but currentTime never moves
  assert.equal(player.revive(), true);
  assert.equal(contexts.length, 2);
  assert.equal(contexts[0].state, "closed");
  assert.equal(player.running, true); // synchronous: the click that follows must still find it playing
  assert.equal(player.revive(), false);
  assert.equal(contexts.length, 2);
  player.stop();
});

test("player: a healthy context is not rebuilt", async (t) => {
  const { player } = setup(t);
  await player.start();
  assert.equal(player.revive(), false);
  assert.equal(contexts.length, 1);
  player.stop();
});

test("player: a closed context is replaced at the next start", async (t) => {
  const { player } = setup(t);
  await player.start();
  player.stop();
  await contexts[0].close();
  await player.start();
  assert.equal(contexts.length, 2);
  player.stop();
});

test("player: rebuilding keeps the time left on the timer", async (t) => {
  const { player } = setup(t);
  player.setTimer(1);
  await player.start();
  contexts[0].currentTime = 10;
  player.rebuild();
  assert.equal(player.timeLeft(), 50);
  player.stop();
});

test("player: after a rebuild the exercise starts again from its first tempo", async (t) => {
  const { player, bpms } = setup(t);
  player.setExercise({ from: 80, to: 100, step: 4, every: 4, unit: "bars", end: "hold" });
  await player.start();
  player.rebuild();
  assert.equal(bpms.at(-1), 80);
  player.stop();
});

test("player: shutdown closes the context and stays silent", async (t) => {
  const { player } = setup(t);
  await player.start();
  await player.shutdown();
  assert.equal(player.running, false);
  assert.equal(contexts[0].state, "closed");
});

test("player: iOS plays with the silent switch on", async (t) => {
  navigator.audioSession = { type: "auto" };
  const { player } = setup(t);
  await player.start();
  assert.equal(navigator.audioSession.type, "playback");
  player.stop();
  delete navigator.audioSession;
});
