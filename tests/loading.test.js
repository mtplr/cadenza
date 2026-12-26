import test from "node:test";
import assert from "node:assert/strict";
import { createProgress } from "../src/ui/loading.js";

test("loading: from the code to the first picture, never backwards", () => {
  const seen = [];
  const progress = createProgress((value) => seen.push(value));
  progress.room(0.5);
  progress.file("a.jpg", 1, 11);
  progress.room(0.25); // a late, smaller report
  for (let i = 2; i <= 11; i += 1) progress.file(i === 6 ? "x/room.hdr" : `${i}.jpg`, i, 11);
  progress.done();
  assert.equal(seen[0], 20);
  assert.equal(seen.at(-2), 95);
  assert.equal(seen.at(-1), 100);
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b));
});
