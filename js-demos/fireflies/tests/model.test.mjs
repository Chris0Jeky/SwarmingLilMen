// The fireflies inside index.html, run on their own. Run: node --test js-demos/fireflies/tests/model.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 3000, "the model markers are missing");
const {createBank, STEP, FIREFLY} = new Function(model + "; return {createBank, STEP, FIREFLY};")();

const SEEDS = ["river", "river1", "river2", "a", "b", "c"], SIZES = [[5.2, 343], [13.2, 869], [16, 1056]];
const run = (b, seconds, each = () => {}) => { for (let k = 0; k < Math.round(seconds / STEP); k++) { b.step(); each(k * STEP); } return b; };
const median = a => [...a].sort((p, q) => p - q)[a.length >> 1];

test("the sight index preserves the seeded, ordered watch graph", () => {
  // From the exhaustive ascending-id scan before indexing. These cover both compact
  // and long banks, including across x=0 and adjacent strips. Order matters to later flashes.
  for (const [half, count, seed, expected] of [
    [5.2, 343, "river", "4d8e2f16c4123ac8f5a1b2e20a09beab91d68b45cd42513fad5102df0322dd20"],
    [13.2, 869, "a", "a44a6a387bdb55c1c7d857cc778598dcedefb4f000a227b5204c614117340a76"],
    [16, 1056, "river2", "a902b4e02262a1c8dafbbc5eb0a063e6107e2f61f25398f32dd93b58161b90b9"]
  ]) {
    const b = createBank({half, count, seed});
    const graph = JSON.stringify([Array.from(b.links), Array.from(b.start), b.watch]);
    assert.equal(createHash("sha256").update(graph).digest("hex"), expected);
  }
});
/** How well each firefly agrees with those it watches, whatever the rest do. */
function patches(b) { let s = 0, n = 0; for (let i = 0; i < b.n; i++) for (let k = b.start[i]; k < b.start[i + 1]; k++) { s += Math.cos((b.clock[i] - b.clock[b.watch[k]]) * 2 * Math.PI); n++; } return s / n; }
/** Shows the lamp once a beat for a while, a little unevenly as a hand would, in one tree after another. */
function lead(b, shows) { let next = 0, n = 0, k = 0; while (n < shows) { if (b.time >= next) { const t = b.trees[(n * 2) % b.trees.length]; b.lamp(t.x, t.tall * .62); next = b.time + FIREFLY.beat + (((n * .618) % 1) - .5) * .16; n++; } b.step(); if (++k > 1e5) throw new Error("stuck"); } return b; }

test("the same seed gives the same night, and another seed another", () => {
  const night = seed => [...run(createBank({half: 5.2, count: 300, seed}), 5).clock]; assert.deepEqual(night("x"), night("x")); assert.notDeepEqual(night("x"), night("y"));
});

test("left alone they agree in patches, and the patches disagree", () => {
  for (const [half, count] of SIZES) { const whole = [], near = []; for (const seed of SEEDS) { const b = run(createBank({half, count, seed}), 40); whole.push(b.together); near.push(patches(b)); } const all = `${half} m: whole ${whole.map(v => v.toFixed(2))}, near ${near.map(v => v.toFixed(2))}`; assert.ok(median(whole) < .65, all); assert.ok(median(near) > .7, all); assert.ok(median(near) > median(whole) + .2, all); }
});

test("a lamp shown on one beat brings all of them to it, and most of them hold it", () => {
  for (const [half, count] of SIZES) for (const seed of SEEDS) { const b = run(createBank({half, count, seed}), 3); lead(b, 14); const who = `${half} m, ${seed}`; assert.ok(b.together > .9, `${who}: ${b.together}`); let share = 0, n = 0; run(b, 30); run(b, 10, () => { share += b.share; n++; }); assert.ok(share / n > .5, `${who}: ${share / n} hold it`); }
});

test("without the nudges they lose the beat they were shown", () => {
  const {pull} = FIREFLY; FIREFLY.pull = 0; try { const b = run(createBank({half: 13.2, count: 869, seed: "river"}), 3); lead(b, 14); run(b, 40); assert.ok(b.share < .35, String(b.share)); } finally { FIREFLY.pull = pull; }
});

test("the lamp moves clocks toward a flash, close by most of the way and far off a little", () => {
  const b = createBank({half: 13.2, count: 869, seed: "a"}), was = b.clock.slice(), t = b.trees[1], gap = c => Math.min(c, 1 - c); b.lamp(t.x, t.y ?? t.tall * .62); let close = 0, far = 0;
  for (let i = 0; i < b.n; i++) { const d = Math.hypot(b.x[i] - t.x, b.y[i] - t.tall * .62), left = gap(b.clock[i]) / Math.max(gap(was[i]), 1e-6); assert.ok(left < 1 + 1e-3); if (gap(was[i]) < .02) continue; if (d < 1) { close++; assert.ok(left < .2, `${left} at ${d} m`); } if (d > 9) { far++; assert.ok(left > .85, `${left} at ${d} m`); } }
  assert.ok(close > 5 && far > 100);
});

test("just before its own flash a firefly hurries, just after it waits", () => {
  const b = createBank({half: 5.2, count: 343, seed: "b"}); let i = 0; while (b.start[i + 1] === b.start[i]) i++; const j = b.watch[b.start[i]];
  const moved = at => { b.clock.fill(.5); b.clock[i] = .99999; b.clock[j] = at; const alone = at + STEP / b.beat[j]; b.step(); return b.clock[j] - alone; }; const early = moved(.85), late = moved(.15); assert.ok(early > .001, String(early)); assert.ok(late < -.001, String(late));
});

test("nobody watches more than fourteen, nobody further than it can see, and all sit in a tree", () => {
  const b = createBank({half: 13.2, count: 869, seed: "c"}); for (let i = 0; i < b.n; i++) { assert.ok(b.links[i] <= 14); assert.ok(b.trees[b.tree[i]].clumps.some(c => Math.hypot(b.x[i] - c.x, b.y[i] - c.y) < c.r * 1.05), `firefly ${i}`); for (let k = b.start[i]; k < b.start[i + 1]; k++) { const j = b.watch[k]; assert.notEqual(i, j); assert.ok(Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j]) <= FIREFLY.sees + 1e-5); } }
  assert.ok(FIREFLY.most === 14 && Math.abs(FIREFLY.sees - .9) < 1e-9);
});

test("no firefly flashes much more than once a second, however the lamp is used", () => {
  for (const every of [.6, .8, 1.05, 1.6]) { const b = createBank({half: 5.2, count: 343, seed: "d"}), flashes = new Float32Array(b.n); let next = 0; run(b, 30, () => { if (b.time >= next) { next = b.time + every; b.lamp(0, 4); } for (const i of b.lit) flashes[i]++; }); const most = Math.max(...flashes) / 30; assert.ok(most < 1.8, `${most} a second with a lamp every ${every}`); }
});

test("clocks stay between one flash and the next, and starting over scatters them", () => { const b = lead(createBank({half: 5.2, count: 343, seed: "e"}), 14); for (const c of b.clock) assert.ok(c >= 0 && c < 1); assert.ok(b.together > .9); b.scatter(); assert.ok(b.together < .2); });
