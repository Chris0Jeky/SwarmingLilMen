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

test("near 1 person per square metre people make about half the speed they want, at 0.45 nearly all of it, as the page says", () => {
  // The page's own crowd, on the floors it makes for a small and a large laptop window, over half a minute.
  const share = (w, h, density) => { const c = run(createCrowd({...floorFor(w, h), density}), 40); let sum = 0; for (let n = 0; n < 900; n++) { c.step(); sum += c.flow(); } return sum / 900; };
  for (const [w, h] of [[700, 480], [1000, 700]]) {
    const easy = share(w, h, .45), packed = share(w, h, .95);
    assert.ok(easy > .9, `0.45: ${(easy * 100).toFixed(0)}%`); assert.ok(packed > .38 && packed < .62, `0.95: ${(packed * 100).toFixed(0)}%`);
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

test("twice the door lets more than twice as many through, as the page says", () => {
  const through = door => ["a", "b", "c"].reduce((sum, seed) => sum + run(createCrowd({scene: "doorway", seed, door}), 45).passes.length, 0);
  const narrow = through(1.6), broad = through(3.2);
  assert.ok(broad > 2 * narrow, `1.6 m: ${narrow}, 3.2 m: ${broad}`);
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
