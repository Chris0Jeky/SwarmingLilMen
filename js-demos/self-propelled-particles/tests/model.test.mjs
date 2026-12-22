// The locusts inside index.html, run on their own. Run: node --test js-demos/self-propelled-particles/tests/model.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 3000, "the model markers are missing");
const {createBand, STEP, MOST, TRACK, LOCUST} = new Function(model + "; return {createBand, STEP, MOST, TRACK, LOCUST};")();

const SEEDS = ["dune", "a", "b", "c", "d", "e"];
const run = (b, seconds, each = () => {}) => { for (let k = 0; k < Math.round(seconds / STEP); k++) { b.step(); each(); } return b; };
/** The mean strength of the march and the turns a minute, over several bands of one size. */
function watched(count, seconds = 90) {
  let sum = 0, n = 0, flips = 0; for (const seed of SEEDS) { const b = run(createBand({count, seed}), 20), was = b.flips; run(b, seconds, () => { sum += Math.abs(b.march); n++; }); flips += b.flips - was; }
  return {march: sum / n, flips: flips / (SEEDS.length * seconds / 60)};
}
const away = (b, i) => { const u = b.tall ? b.x[i] : b.x[i] - Math.max(-TRACK.half, Math.min(TRACK.half, b.x[i])), v = b.tall ? b.y[i] - Math.max(-TRACK.half, Math.min(TRACK.half, b.y[i])) : b.y[i]; return Math.hypot(u, v); };

test("the same seed gives the same day, and another seed another", () => {
  const day = seed => [...run(createBand({count: 40, seed}), 5).x]; assert.deepEqual(day("x"), day("x")); assert.notDeepEqual(day("x"), day("y"));
});

test("few do not agree, many march one way, and in between they turn round", () => {
  const few = watched(8), some = watched(20), more = watched(40), many = watched(120), all = [few, some, more, many].map(q => `${q.march.toFixed(2)} (${q.flips.toFixed(1)})`).join(", ");
  assert.ok(few.march < .45, all); assert.ok(some.march > few.march && some.march < more.march, all); assert.ok(more.march > .7, all); assert.ok(many.march > .85, all);
  assert.ok(few.flips > some.flips && some.flips > .3, all); assert.ok(many.flips < .1, all);
});

test("no way round is favoured", () => {
  let one = 0; const N = 40; for (let k = 0; k < N; k++) if (run(createBand({count: 60, seed: "way" + k}), 25).march > 0) one++; assert.ok(one > N * .25 && one < N * .75, `${one} of ${N} one way`);
});

test("half sent off a marching band leaves the other half, and a handful loses the march", () => {
  const b = run(createBand({count: 80, seed: "a"}), 30); assert.ok(Math.abs(b.march) > .7, String(b.march)); assert.equal(b.thin(.5), 40); assert.equal(b.staying(), 40); run(b, 3); assert.equal(b.n, 40);
  b.thin(.5); run(b, 3); b.thin(.5); run(b, 3); assert.equal(b.n, 10); let lost = false; run(b, 60, () => { if (Math.abs(b.march) < .3) lost = true; }); assert.ok(lost);
});

test("locusts stay on the track, whichever way it lies and however many there are", () => {
  for (const tall of [false, true]) for (const count of [8, MOST]) { const b = createBand({count, seed: "t", tall}); run(b, 20, () => { for (let i = 0; i < b.n; i++) { const d = away(b, i); assert.ok(d > TRACK.inner && d < TRACK.outer, `${d}`); } }); }
});

test("a locust put down off the track lands on it, and there is room for no more than the most", () => {
  const b = createBand({count: 0, seed: "p"}); assert.equal(b.add(0, 0), 0); assert.equal(b.add(400, -300), 1); for (const i of [0, 1]) assert.ok(away(b, i) > TRACK.inner && away(b, i) < TRACK.outer);
  while (b.n < MOST) b.add(); assert.equal(b.add(), -1); assert.equal(b.n, MOST);
});

test("the order the locusts are kept in makes no difference", () => {
  const {sure, unsure} = LOCUST, keys = ["x", "y", "a", "goal", "wait", "walk", "crowd", "pace", "age"], b = run(createBand({count: 60, seed: "o"}), 20), c = createBand({count: 60, seed: "p"}); LOCUST.sure = LOCUST.unsure = 0;
  for (const k of keys) for (let i = 0; i < 60; i++) c[k][i] = b[k][59 - i];
  try { for (let q = 0; q < 30; q++) { b.step(); c.step(); } } finally { LOCUST.sure = sure; LOCUST.unsure = unsure; }
  for (let i = 0; i < 60; i++) for (const k of ["x", "y"]) assert.ok(Math.abs(b[k][i] - c[k][59 - i]) < 1e-3, `${k} of ${i}: ${b[k][i]} and ${c[k][59 - i]}`);
});

test("an empty band is no trouble", () => { const b = createBand({count: 0}); run(b, 1); assert.equal(b.march, 0); assert.equal(b.thin(.5), 0); });

test("turning the window lays the track along the other side and keeps every place on it", () => {
  const b = run(createBand({count: 60, seed: "b"}), 25), was = b.march, x = b.x.slice(0, 60), flips = b.flips; b.turn(true); assert.ok(Math.abs(b.march + was) < 1e-5); assert.deepEqual([...b.y.slice(0, 60)], [...x]);
  for (let i = 0; i < b.n; i++) assert.ok(away(b, i) > TRACK.inner && away(b, i) < TRACK.outer); run(b, 1); assert.equal(b.flips, flips); b.turn(true); assert.ok(b.tall); b.turn(false); assert.ok(!b.tall);
});

test("a locust looks as far and as often as the page says", () => { assert.equal(LOCUST.sees, 12); assert.ok(1 / LOCUST.beat > 2.8 && 1 / LOCUST.beat < 3.5); });
