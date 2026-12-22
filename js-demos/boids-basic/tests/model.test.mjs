// The flock inside index.html, run on its own. Run: node --test js-demos/boids-basic/tests/model.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 5000, "the model markers are missing");
const {createFlock, STEP, WATCHED, ALARM} = new Function(model + "; return {createFlock, STEP, WATCHED, ALARM};")();

const FLOCKS = [[1200, "dusk"], [1200, "a"], [3000, "b"]];   // the sizes a phone and a wide window get
const run = (f, seconds, each = () => {}) => { for (let k = 0; k < Math.round(seconds / STEP); k++) { f.step(); each(k * STEP); } return f; };
/** A flock that has had twenty seconds to settle. */
const settled = (count, seed) => run(createFlock({count, seed}), 20);
/** Runs until something is true and gives the second it happened, or null. */
function when(f, seconds, is) { for (let k = 0; k < seconds / STEP; k++) { f.step(); if (is()) return k * STEP; } return null; }
const everyFlock = check => { for (const [count, seed] of FLOCKS) check(settled(count, seed), `${count} birds, seed ${seed}`); };

test("the same seed gives the same evening, and another seed another", () => {
  const a = run(createFlock({count: 400, seed: "x"}), 5), b = run(createFlock({count: 400, seed: "x"}), 5), c = run(createFlock({count: 400, seed: "y"}), 5);
  assert.deepEqual([...a.x, ...a.vy], [...b.x, ...b.vy]); assert.notDeepEqual([...a.x], [...c.x]);
});

test("the birds a bird watches are its nearest", () => {
  const f = settled(1200, "dusk"); let right = 0, all = 0, full = 0, birds = 0;
  // Only birds that looked round at this very step: the others looked up to three steps ago.
  const before = {x: f.x.slice(), y: f.y.slice(), z: f.z.slice()}; f.step();
  for (let i = f.tick & 3; i < f.n; i += 4) {
    const d = []; for (let j = 0; j < f.n; j++) if (j !== i) d.push([Math.hypot(before.x[j] - before.x[i], before.y[j] - before.y[i], before.z[j] - before.z[i]), j]);
    const near = new Set(d.sort((p, q) => p[0] - q[0]).slice(0, WATCHED).map(p => p[1])); birds++; if (f.seen[i] === WATCHED) full++;
    for (let q = 0; q < f.seen[i]; q++) { all++; if (near.has(f.watch[i * WATCHED + q])) right++; }
  }
  assert.ok(right / all > .96, `${right} of ${all}`); assert.ok(full / birds > .95, `${full} of ${birds} see seven`);
});

test("with all three rules a flock holds together and flies together", () => {
  everyFlock((f, who) => { let order = 0, n = 0, widest = 0; run(f, 40, () => { order += f.order; n++; widest = Math.max(widest, f.spread); }); assert.ok(order / n > .7, `${who}: order ${order / n}`); assert.ok(widest < 16, `${who}: spread ${widest}`); });
});

test("without 'keep apart' they crowd into a knot", () => {
  everyFlock((f, who) => { const was = f.spread; f.rules.apart = false; const t = when(f, 12, () => f.spread < was * .55); assert.ok(t !== null, who); run(f, 5); assert.ok(f.gap < .55, `${who}: gap ${f.gap}`); });
});

test("without 'match' they stop agreeing on a way, and the cloud goes nowhere much", () => {
  everyFlock((f, who) => {
    f.rules.match = false; const t = when(f, 20, () => f.order < .35); assert.ok(t !== null, who); run(f, 5); let order = 0, n = 0, x = f.cx, z = f.cz, went = 0; run(f, 10, () => { order += f.order; n++; went += Math.hypot(f.cx - x, f.cz - z); x = f.cx; z = f.cz; });
    assert.ok(order / n < .4, `${who}: order ${order / n}`); assert.ok(went / 10 < 4, `${who}: the middle moved ${went / 10} metres a second`);
  });
});

test("without 'stay close' the flock comes loose", () => {
  everyFlock((f, who) => { const gap = f.gap, was = f.spread; f.rules.close = false; let widest = 0, t = null; run(f, 20, now => { widest = Math.max(widest, f.spread); if (t === null && f.gap > gap * 1.3) t = now; }); assert.ok(t !== null && t < 10, `${who}: ${t}`); assert.ok(f.gap > gap * 1.3, `${who}: gap ${gap} to ${f.gap}`); assert.ok(widest > was * 1.3, `${who}: spread ${was} to ${widest}`); });
});

test("give the rules back and the flock comes back", () => {
  for (const gone of [["apart"], ["match"], ["close"], ["apart", "match", "close"]]) for (const [count, seed] of FLOCKS.slice(1)) {
    const f = settled(count, seed), who = `${count} birds, seed ${seed}`, gap = f.gap; for (const k of gone) f.rules[k] = false; run(f, 12); for (const k of gone) f.rules[k] = true;
    const t = when(f, 25, () => f.time > 33 && f.order > .6 && f.gap < gap * 1.25 && f.gap > gap * .8); assert.ok(t !== null, `${who}, without ${gone}: order ${f.order}, gap ${gap} to ${f.gap}`);
  }
});

test("fright starts with a few, passes to most of the flock and dies out", () => {
  everyFlock((f, who) => {
    const hit = f.startle(f.cx - 60, f.cy, f.cz, 1, 0, 0, 2), was = f.alarm.slice(), touched = new Set(); assert.ok(hit > 5 && hit < f.n * .4, `${who}: ${hit} at first`);
    run(f, 6, () => { for (let i = 0; i < f.n; i++) if (f.alarm[i] > 0) touched.add(i); }); assert.equal(was.filter(a => a > 0).length, hit);
    assert.ok(touched.size > f.n * .6, `${who}: reached ${touched.size} of ${f.n}`); run(f, 6); assert.ok(f.frightened() < f.n * .02, `${who}: ${f.frightened()} still jinking`);
  });
});

test("a clap at empty sky frightens nobody", () => { const f = settled(1200, "a"); assert.equal(f.startle(0, 2, 44, 0, 0, 1), 0); assert.equal(f.frightened(), 0); });

test("birds stay over the lake, in the air, and at a starling's pace, whatever is switched off", () => {
  for (let mask = 0; mask < 8; mask++) {
    const f = createFlock({count: 1200, seed: "m" + mask}); f.rules.apart = !(mask & 1); f.rules.match = !(mask & 2); f.rules.close = !(mask & 4);
    run(f, 30, t => { if (Math.abs(t % 2) < STEP) for (let i = 0; i < f.n; i++) { const v = Math.hypot(f.vx[i], f.vy[i], f.vz[i]); assert.ok(v > 5.4 && v < 14.1, `speed ${v}`); assert.ok(f.y[i] >= .59 && f.y[i] < 60, `height ${f.y[i]}`); assert.ok(Math.hypot(f.x[i], f.z[i] + 8) < 100, `mask ${mask}: ${f.x[i]}, ${f.z[i]}`); } });
  }
});

test("a bird is frightened once, then rests", () => { assert.ok(ALARM.rests > ALARM.lasts * 2); const f = settled(1200, "b"); f.startle(f.cx - 60, f.cy, f.cz, 1, 0, 0); const i = f.alarm.findIndex(a => a > 0); let starts = 0, last = f.alarm[i]; run(f, 4, () => { if (f.alarm[i] > last) starts++; last = f.alarm[i]; }); assert.equal(starts, 0); });
