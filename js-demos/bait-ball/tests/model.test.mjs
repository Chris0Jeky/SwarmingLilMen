// The shoal inside index.html, run on its own. Run: node --test js-demos/bait-ball/tests/
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, writeFileSync, mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 5000, "the model markers are missing");
// Loaded as a module rather than through vm, whose slower lookup of globals would make these runs take minutes.
const box = mkdtempSync(join(tmpdir(), "bait-ball-"));
async function load(text) { const file = join(box, "m" + Math.random().toString(36).slice(2) + ".mjs"); writeFileSync(file, text + "\nexport {createShoal, STEP};"); return import(pathToFileURL(file)); }
const {createShoal, STEP} = await load(model);
test.after(() => rmSync(box, {recursive: true}));

const run = (s, seconds, each = () => {}) => { for (let n = 0; n < Math.round(seconds / STEP); n++) { each(n * STEP); s.step(); } return s; };
/** A dolphin going round the shoal the way a visitor's finger does, at 7 metres a second. */
function circle(s, seconds, until = () => false, also = () => {}) {
  const h = s.hunter; let a = 0, took = null; h.on = true;
  run(s, seconds, t => {
    const r = Math.max(3, s.spread * 1.35 + 1.4); a += 7 / r * STEP; const x = s.cx + Math.cos(a) * r, y = s.cy + Math.sin(a) * r * .6, z = s.cz + Math.sin(a) * r * .8;
    h.vx = (x - h.x) / STEP; h.vy = (y - h.y) / STEP; h.vz = (z - h.z) / STEP; h.x = x; h.y = y; h.z = z; also(); if (took === null && until()) took = t;
  });
  h.on = false; return took;
}
/** The whale's path up through the middle. The page also slows the fish while it passes, so its catches are larger than these. */
function lunge(s) {
  const w = s.whale, before = s.living; w.on = true; w.x = s.cx; w.z = s.cz; w.y = s.cy - 7; w.gape = 1.8 * Math.cbrt(s.count / 4000);
  run(s, 14 / 9, () => { w.y += 9 * STEP; }); w.on = false; w.gape = 0; let left = 0; for (let i = 0; i < s.count; i++) left += s.alive[i]; return {took: s.taken, left, before};
}

test("the same seed repeats exactly, and another seed differs", () => {
  const [a, b, c] = [4, 4, 5].map(seed => { const s = run(createShoal({count: 500, seed}), 3); circle(s, 3); return s; });
  assert.deepEqual(a.x, b.x); assert.deepEqual(a.fright, b.fright); assert.notDeepEqual(a.x, c.x);
});

test("a shoal left alone stays together, stays loose, and does not run off the numbers", () => {
  for (const count of [600, 2200]) {
    const s = run(createShoal({count, seed: 2}), 60);
    assert.equal(s.living, count); assert.equal(s.body, count, "someone was lost"); assert.ok(s.tight < .3, `tight ${s.tight}`); assert.ok(s.x.every(Number.isFinite));
  }
});

test("circling presses a loose shoal into a ball less than half as wide, within twelve seconds, at every count the page uses", () => {
  for (const count of [1300, 2200, 4000]) {
    const s = run(createShoal({count, seed: 11}), 14), loose = s.spread, took = circle(s, 14, () => s.tight > .93);
    assert.ok(took !== null && took < 12, `${count}: ${took}`); assert.ok(s.spread < loose * .5, `${count}: ${loose.toFixed(1)} to ${s.spread.toFixed(1)}`);
  }
});

test("without the fright rule no ball forms: it is the closing up that makes it, not the push", async () => {
  const calm = await load(model.replace("fright[i] = max(shock,", "fright[i] = 0 * max(shock,")); assert.ok(model.includes("fright[i] = max(shock,"));
  const s = run(calm.createShoal({count: 1300, seed: 11}), 14); circle(s, 14); assert.ok(s.tight < .6, `tight ${s.tight}`);
});

test("fright passes from fish to fish: far more are startled than the dolphin came near", () => {
  const s = run(createShoal({count: 2200, seed: 3}), 10), h = s.hunter, near = new Set(); let startled = 0;
  h.on = true; h.x = s.cx + s.spread * 1.2; h.y = s.cy; h.z = s.cz; h.vx = -1; h.vy = h.vz = 0;
  run(s, 3, () => { for (let i = 0; i < s.count; i++) if (Math.hypot(s.x[i] - h.x, s.y[i] - h.y, s.z[i] - h.z) < 5) near.add(i); });
  for (let i = 0; i < s.count; i++) if (s.fright[i] > .1 && !near.has(i)) startled++;
  assert.ok(startled > 100, `${startled} startled at second hand`);
});

test("the shoal opens round a hunter: nobody is left beside it", () => {
  const s = run(createShoal({count: 1300, seed: 8}), 10), h = s.hunter; h.on = true; h.x = s.cx; h.y = s.cy; h.z = s.cz; h.vx = 1; h.vy = h.vz = 0; run(s, 3);
  let close = 0; for (let i = 0; i < s.count; i++) close += Math.hypot(s.x[i] - h.x, s.y[i] - h.y, s.z[i] - h.z) < 1.5; assert.ok(close < 5, `${close} fish within 1.5 m`);
});

test("after a fright the same rules lead to a ring in some runs and a stream in others, as the page says", () => {
  let ring = 0, stream = 0;
  for (let seed = 1; seed <= 10; seed++) { const s = run(createShoal({count: 1300, seed}), 8); circle(s, 12); run(s, 45); if (s.mill > .5) ring++; else if (s.polar > .7) stream++; }
  assert.ok(ring >= 1 && stream >= 1 && ring + stream >= 8, `${ring} rings, ${stream} streams of 10`);
});

test("one lunge takes several times more from a ball than from a loose shoal, and every fish is accounted for", () => {
  const took = [true, false].map(ball => { const s = run(createShoal({count: 2200, seed: 11}), 14); if (ball) circle(s, 14); const r = lunge(s); assert.equal(r.took + r.left, r.before); return r.took; });
  assert.ok(took[0] > took[1] * 3 && took[0] > 220, `ball ${took[0]}, loose ${took[1]}`);
});

test("the gap is filled: fish that arrive from the open sea join the shoal", () => {
  const s = run(createShoal({count: 1300, seed: 11}), 10); for (let i = 0; i < 400; i++) s.alive[i] = 0;
  let came = 0; run(s, 60, () => { came += s.arrive(6, [s.cx + 24, s.cy, s.cz]); }); assert.equal(came, 400); assert.equal(s.living, 1300); assert.ok(s.body > 1290, `${s.body} in the main body`);
});

test("a shoal that has lost too many is made up even while a visitor keeps circling, so the whale can always come again", () => {
  const sea = s => s.refill(STEP, [s.cx + 24, s.cy - 1, s.cz]), ripe = s => s.ripen(STEP, true);
  const s = run(createShoal({count: 2200, most: 4000, seed: 11}), 14); s.resize(4000); assert.ok(!s.enough());
  const took = circle(s, 40, () => ripe(s), () => sea(s)); assert.ok(took !== null && took < 25, `the whale came at ${took}`); assert.ok(s.living < 4000, "with enough fish, the rest wait for calm");
  run(s, 60, () => sea(s)); assert.equal(s.living, 4000);
});

test("the smallest shoals the page can fall back to still press into a ball the whale will come for", () => {
  for (const count of [548, 731, 975]) { const s = run(createShoal({count, seed: 11}), 14), took = circle(s, 15, () => s.ripen(STEP, true)); assert.ok(took !== null, `${count}: no whale`); }
});

test("the whale does not come for a calm shoal, for a dolphin that keeps away, or before the ball has held", () => {
  const s = run(createShoal({count: 1300, seed: 11}), 14); let came = 0; run(s, 20, () => { came += s.ripen(STEP, true); }); assert.equal(came, 0, "calm");
  circle(s, 20, () => s.ripen(STEP, false) && ++came && false); assert.equal(came, 0, "far away"); assert.ok(s.press > .93);
  assert.equal(circle(s, 4.5, () => s.ripen(STEP, true)), null, "too soon"); assert.notEqual(circle(s, 3, () => s.ripen(STEP, true)), null);
});

test("nobody circles in vain: a ball that stays a little loose, with fish only half afraid, fills the bar in the end", () => {
  const s = run(createShoal({count: 1300, seed: 11}), 5); let took = 0; s.press = .7;
  for (const [tight, alarm] of [[.8, .31], [.72, .45]]) { s.tight = tight; s.alarm = alarm; for (took = 0; took < 60 && !s.ripen(STEP, true); took += STEP); assert.ok(took > 5 && took < 35, `tight ${tight}, alarm ${alarm}: ${took.toFixed(1)} s`); }
  s.tight = 1; s.alarm = .2; for (took = 0; took < 60 && !s.ripen(STEP, true); took += STEP); assert.ok(took >= 60, "a calm shoal is left alone, and refilled instead");
});

test("fewer fish on a slow device is still a shoal", () => {
  const s = run(createShoal({count: 2200, seed: 11}), 8); s.resize(900); run(s, 10); assert.equal(s.living, 900); circle(s, 12); assert.ok(s.tight > .9);
});
