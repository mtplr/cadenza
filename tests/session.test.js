import test from "node:test";
import assert from "node:assert/strict";
import { clockParts, createSession, sessionDigits } from "../src/engine/session.js";

test("session: start, pause, resume, reset", () => {
  const s = createSession();
  assert.equal(s.running, false);
  assert.equal(s.elapsed(0), 0);
  assert.equal(s.toggle(1000), "started");
  assert.equal(s.elapsed(4000), 3000);
  assert.equal(s.toggle(5000), "paused");
  assert.equal(s.elapsed(60000), 4000);
  assert.equal(s.toggle(10000), "resumed");
  assert.equal(s.elapsed(11000), 5000);
  s.reset();
  assert.equal(s.running, false);
  assert.equal(s.elapsed(20000), 0);
});

test("session: a saved time comes back paused; rubbish is ignored", () => {
  const s = createSession(90000);
  assert.equal(s.running, false);
  assert.equal(s.elapsed(5), 90000);
  assert.equal(s.toggle(0), "resumed");
  for (const bad of [-4, NaN, "x", null, undefined]) assert.equal(createSession(bad).elapsed(0), 0);
});

test("session window: minutes and seconds, then hours and minutes", () => {
  assert.deepEqual(sessionDigits(0), { digits: "0000", hours: false, text: "00:00" });
  assert.deepEqual(sessionDigits(754000), { digits: "1234", hours: false, text: "12:34" });
  assert.deepEqual(sessionDigits(3599999).text, "59:59");
  assert.deepEqual(sessionDigits(3600000), { digits: "0100", hours: true, text: "1:00" });
  assert.equal(sessionDigits(100 * 3600000).digits, "9959");
});

test("clock: follows the system 24 or 12 hour format", () => {
  const at = new Date(2026, 11, 25, 23, 5);
  assert.deepEqual(clockParts(at, false), { hours: "23", minutes: "05", period: "", date: "VEN 25 DIC 2026" });
  assert.deepEqual(clockParts(at, true), { hours: "11", minutes: "05", period: "PM", date: "VEN 25 DIC 2026" });
  assert.equal(clockParts(new Date(2027, 0, 1, 0, 0), true).hours, "12");
  assert.equal(clockParts(new Date(2027, 0, 1, 0, 0), true).period, "AM");
});
