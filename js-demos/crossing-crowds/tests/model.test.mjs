// The crowd model inside index.html, run on its own. Run: node --test js-demos/crossing-crowds/tests/
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 2000, "the model markers are missing");
const box = {}; vm.runInNewContext(model + "\nthis.createCrowd = createCrowd; this.floorFor = floorFor; this.crowding = crowding;", box);
const {createCrowd, floorFor, crowding} = box;
const run = (c, seconds) => { for (let n = 0; n < seconds * 30; n++) c.step(); return c; };
const closest = c => { let least = Infinity; for (let i = 0; i < c.count; i++) for (let j = i + 1; j < c.count; j++) { let dx = Math.abs(c.x[i] - c.x[j]), dy = Math.abs(c.y[i] - c.y[j]); if (c.kind.loopX) dx = Math.min(dx, c.wide - dx); if (c.kind.loopY) dy = Math.min(dy, c.tall - dy); least = Math.min(least, Math.hypot(dx, dy)); } return least; };

test("the same settings repeat exactly, another seed differs", () => {
  const [a, b, c] = ["one", "one", "two"].map(seed => run(createCrowd({seed}), 4));
  assert.deepEqual([...a.x], [...b.x]); assert.deepEqual([...a.y], [...b.y]);
  assert.notDeepEqual([...a.x], [...c.x]);
  a.restart(); assert.equal(a.time, 0); run(a, 4); assert.deepEqual([...a.x], [...b.x], "starting again returns to the same crowd");
});

test("in a corridor a mixed crowd forms lanes, and keeps moving", () => {
  const c = createCrowd({seed: "lanes"}), before = c.order(); run(c, 45);
  assert.ok(before < .15, `starts at ${before.toFixed(2)}`);
  assert.ok(c.order() > .4, `lane order ${c.order().toFixed(2)} after 45 s`);
  assert.ok(c.flow() > .75, `only ${(c.flow() * 100).toFixed(0)}% of the wanted speed`);
});

test("near 1 person per square metre people often make half the speed they want or less, at 0.45 nearly all of it, as the page says", () => {
  // The page's own crowd, on the floors it makes for a phone and for small and large windows, over half a minute.
  const share = (w, h, density) => { const c = run(createCrowd({...floorFor(w, h), density}), 40); let sum = 0; for (let n = 0; n < 900; n++) { c.step(); sum += c.flow(); } return sum / 900; };
  for (const [w, h] of [[350, 420], [566, 384], [700, 480], [880, 535], [1000, 700]]) {
    const easy = share(w, h, .45), packed = share(w, h, .95);
    assert.ok(easy > .9, `0.45: ${(easy * 100).toFixed(0)}%`); assert.ok(packed > .15 && packed < .6, `0.95: ${(packed * 100).toFixed(0)}%`);
  }
});

test("the crowding the page names is the crowding on the floor, up to a very large window", () => {
  for (const scene of ["corridor", "doorway"]) for (const density of [.1, .45, 1.1]) for (const [w, h] of [[360, 420], [1000, 700], [1900, 1300], [3600, 2000]]) {
    const c = createCrowd({scene, density, ...floorFor(w, h)}), real = c.count / c.wide / c.tall, named = crowding(scene, density);
    assert.ok(Math.abs(real / named - 1) < .06, `${scene} ${w} by ${h}: ${real.toFixed(2)}, named ${named.toFixed(2)}`);
  }
});

test("streams that cross form stripes", () => {
  const c = createCrowd({scene: "crossroads", seed: "cross"}), before = c.order(); run(c, 45);
  assert.ok(c.order() > before + .15, `stripe order from ${before.toFixed(2)} to ${c.order().toFixed(2)}`);
});

test("people go through the door both ways, and never through the wall", () => {
  const c = createCrowd({scene: "doorway", seed: "door"}), gapTop = (c.tall - c.door) / 2;
  for (let n = 0; n < 60 * 30; n++) {
    c.step();
    for (let i = 0; i < c.count; i++) if (Math.abs(c.x[i] - c.wide / 2) < .05) assert.ok(c.y[i] > gapTop - .2 && c.y[i] < gapTop + c.door + .2, `inside the wall at y = ${c.y[i].toFixed(2)}`);
  }
  const right = c.passes.filter(p => p[1] > 0).length, left = c.passes.length - right;
  assert.ok(right > 5 && left > 5, `${right} went right and ${left} went left in a minute`);
});

test("a door 4.8 m wide lets many more through than one 1.6 m wide, as the page says", () => {
  // The page's own crowd. What it shows is the last 30 seconds, so every reading with the wide door must beat every reading with the narrow one.
  for (const [w, h] of [[350, 420], [566, 384], [740, 900], [880, 535]]) {
    const through = door => { const c = createCrowd({scene: "doorway", ...floorFor(w, h), door}); return [1, 2, 3].map(() => { run(c, 30); return c.passes.filter(p => p[0] >= c.time - 30).length; }); };
    const narrow = through(1.6), broad = through(4.8), sum = a => a.reduce((x, y) => x + y, 0);
    assert.ok(sum(broad) > 2 * sum(narrow) && Math.min(...broad) > Math.max(...narrow), `${w} by ${h}: 1.6 m ${narrow}, 4.8 m ${broad}`);
  }
});

test("lane order is 1 when every lane is pure", () => {
  const c = createCrowd({density: .2}); for (let i = 0; i < c.count; i++) c.y[i] = c.group[i] ? 3 : 9;
  assert.ok(Math.abs(c.order() - 1) < 1e-9, `${c.order()}`);
});

test("nobody walks through anybody, nor into the pillar", () => {
  for (const scene of ["corridor", "crossroads", "pillar"]) {
    const c = run(createCrowd({scene, seed: "room", density: .9}), 30);
    assert.ok(closest(c) > .3, `${scene}: two people ${closest(c).toFixed(2)} m apart`);
    if (c.pillar) for (let i = 0; i < c.count; i++) assert.ok(Math.hypot(c.x[i] - c.pillar.x, c.y[i] - c.pillar.y) > c.pillar.r, "inside the pillar");
  }
});

test("everyone stays on the floor, and someone standing still is walked round", () => {
  const c = createCrowd({seed: "stand"}); c.stander = {x: c.wide / 2, y: c.tall / 2}; run(c, 20);
  for (let i = 0; i < c.count; i++) {
    assert.ok(c.x[i] >= 0 && c.x[i] < c.wide && c.y[i] > 0 && c.y[i] < c.tall);
    assert.ok(Math.hypot(c.x[i] - c.wide / 2, c.y[i] - c.tall / 2) > .4, "walked through the person standing");
  }
});
