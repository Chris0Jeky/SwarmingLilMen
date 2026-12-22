// The ant colony inside index.html, run on its own. Run: node --test js-demos/ant-colony-optimization/tests/
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 5000, "the model markers are missing");
const names = "createColony, layout, ANT, FRUIT, FADE, LONG, SHORT, radiusOf, TICK";
// A plain function, not node:vm: looking up Math through a vm context makes every tick about ten times slower.
const {createColony, layout, ANT, FRUIT, FADE, LONG, SHORT, radiusOf, TICK} = new Function(`${model}\nreturn {${names}};`)();

// A plain floor to test on: 100 by 60 cells, the nest on the left and an endless fig on the right, on the same line.
const NEST = {x: 14, y: 30}, FIG = {x: 62, y: 30};
const plain = (seed, extra = {}) => createColony({seed, w: 100, h: 60, count: 700, layout: {nest: {...NEST}, foods: [{kind: "fig", ...FIG, amount: 1e6, endless: true}], stones: []}, ...extra});
const run = (c, seconds, each) => { for (let n = 0; n < seconds * 30; n++) { c.step(); if (each) each(c); } return c; };
const wall = (c, x, y0, y1) => { const id = c.begin(x, y0); for (let y = y0 + 1; y <= y1; y++) c.extend(id, x, y); return id; };
const inWall = c => { let n = 0; for (let i = 0; i < c.active; i++) if (c.wall[(c.y[i] | 0) * c.w + (c.x[i] | 0)] || c.x[i] < 0 || c.y[i] < 0 || c.x[i] >= c.w || c.y[i] >= c.h) n++; return n; };
const median = a => { a = [...a].sort((p, q) => p - q); return a[a.length >> 1]; };

test("the same seed repeats the same run exactly, another seed does not", () => {
  const [a, b, c] = ["one", "one", "two"].map(seed => run(plain(seed, {count: 300}), 30));
  assert.deepEqual([...a.x], [...b.x]); assert.deepEqual([...a.y], [...b.y]); assert.deepEqual([...a.fieldF], [...b.fieldF]);
  assert.equal(a.delivered, b.delivered);
  assert.notDeepEqual([...a.x], [...c.x]);
});

test("a trail forms between the nest and the fruit, and the ants walk it almost straight", () => {
  const c = run(plain("trail"), 90), cells = [];
  let columns = 0; const offsets = [];
  for (let j = 1; j < 59; j++) for (let i = 20; i < 56; i++) cells.push(c.fieldF[j * c.w + i]);
  for (let i = 24; i < 52; i++) { let s = 0, m = 0; for (let j = 1; j < 59; j++) { const v = c.fieldF[j * c.w + i]; if (v > 3) { s += v * j; m += v; } } if (m) { columns++; offsets.push(Math.abs(s / m - 30)); } }
  cells.sort((p, q) => p - q);
  const typical = cells[cells.length >> 1], busiest = cells[Math.floor(cells.length * .99)], offset = median(offsets);
  const trips = c.trips(30), ratio = median(trips);
  console.log(`# trail: the busiest 1% of cells hold ${busiest.toFixed(1)} of scent, the typical cell ${typical.toFixed(2)}; a trail in ${columns} of 28 columns, ${offset.toFixed(1)} cells off the straight line; ${trips.length} trips in 30 s; median trip ${ratio.toFixed(2)} times the shortest way`);
  assert.ok(busiest > 30 * typical, `busiest ${busiest}, typical ${typical}`);
  assert.equal(columns, 28, "a trail all the way across");
  assert.ok(offset < 3, `${offset.toFixed(1)} cells off the line`);
  assert.ok(trips.length >= 150, `only ${trips.length} trips in 30 s`);
  assert.ok(ratio < 1.15, `median trip ${ratio.toFixed(2)} times the shortest way`);
});

test("after a long wall is drawn across the trail, food keeps arriving in most runs: never ten seconds without a delivery from 40 s on, and two a second by 90 s", () => {
  const bad = [], runs = 16;
  for (let s = 0; s < runs; s++) {
    const c = run(plain("block" + s), 70); wall(c, 36, 10, 50); const t0 = c.time; let last = c.delivered, quiet = 0, worst = 0;
    run(c, 90, k => { if (k.delivered !== last) { last = k.delivered; quiet = 0; } else quiet += TICK; if (k.time - t0 > 40) worst = Math.max(worst, quiet); });
    const late = c.rate(30);
    if (worst > 10 || late < 2) bad.push(`seed ${s}: longest gap ${worst.toFixed(1)} s, ${late.toFixed(1)} a second`);
  }
  console.log(`# a wall two thirds of the floor's height: ${runs - bad.length} of ${runs} runs recovered${bad.length ? "; not " + bad.join(", ") : ""}`);
  assert.ok(bad.length <= 3, bad.join(", "));
});

test("with a short and a long gap in a wall, most trips use the short one, in most runs", () => {
  // Two gaps through a wall at x=36: y 18..24 (about 51 cells nest to fig) and y 48..54 (about 64), and a thin one at the bottom edge.
  const runs = 8; let wins = 0; const shares = [];
  for (let s = 0; s < runs; s++) {
    const c = plain("bridge" + s, {count: 400});
    wall(c, 36, 2, 17); wall(c, 36, 25, 47); wall(c, 36, 55, 58);
    let shortN = 0, longN = 0;
    run(c, 180, k => { if (k.time > 120) for (let i = 0; i < k.active; i++) if (k.laden[i] && k.lastX[i] >= 36 && k.x[i] < 36) (k.y[i] < 24 ? shortN++ : longN++); });
    const share = shortN / Math.max(1, shortN + longN); shares.push(share); if (share > .5) wins++;
  }
  console.log(`# two gaps: the short way carried most of the trips in ${wins} of ${runs} runs; mean share ${(shares.reduce((p, q) => p + q, 0) / runs * 100).toFixed(0)}%, lowest ${(Math.min(...shares) * 100).toFixed(0)}%`);
  assert.ok(wins >= 7, `the short way won ${wins} of ${runs}`);
});

test("lift a wall after a long detour and the ants mostly keep to the long way; the page measures it, and 'Let the scent fade' ends it", () => {
  const runs = 5; let locked = 0, found = 0;
  for (let s = 0; s < runs; s++) {
    const c = run(plain("lock" + s, {count: 500}), 50); const id = wall(c, 36, 10, 50);
    run(c, 100); const detour = c.detour(30).median;
    c.lift(id); assert.equal(c.afterLift(), null, "nothing to say the moment a wall goes");
    run(c, 60);
    const after = c.afterLift(); if (after && after.long) locked++;
    c.fade(FADE); run(c, FADE + 60);
    const later = c.afterLift(); if (later && later.short) found++;
    console.log(`# lock seed ${s}: trips ${detour.toFixed(2)} times the shortest way round the wall; 60 s after the lift ${after && after.median.toFixed(2)} (${after && after.long ? "still the long way" : "found it"}); ${FADE + 60} s after the fade ${later && later.median.toFixed(2)}`);
  }
  console.log(`# kept to the long way in ${locked} of ${runs} runs, short way again after the fade in ${found} of ${runs}`);
  assert.ok(locked >= runs - 1, `locked in in ${locked} of ${runs}`);
  assert.ok(found >= runs - 1, `found the short way after the fade in ${found} of ${runs}`);
});

test("a brief fade is a real change: 60 times faster evaporation for 30 s, as the page says", () => {
  assert.equal(ANT.fadeBy, 60); assert.equal(FADE, 30);
  assert.ok(html.includes(`<span id="fade-times">${ANT.fadeBy}</span>`) && html.includes(`<span id="fade-secs">${FADE}</span>`), "the sheet has its numbers even before the script fills them");
  const c = run(plain("fade", {count: 200}), 40), before = c.fieldF.reduce((p, q) => p + q, 0);
  c.fade(); assert.equal(c.fadeLeft, FADE, "the button's fade lasts as long as the page says");
  c.fade(10); assert.ok(c.fading); run(c, 10.2); assert.ok(!c.fading);
  const quick = c.fieldF.reduce((p, q) => p + q, 0);
  assert.ok(quick < before * .2, `${(quick / before * 100).toFixed(0)}% of the scent left after ten seconds of fading`);
});

test("no ant is ever inside a wall: strokes drawn, scribbled, lifted and the floor resized, all while the colony runs", () => {
  const c = plain("walls", {count: 500}); let bad = 0, ticks = 0;
  const check = k => { ticks++; bad += inWall(k); };
  run(c, 40, check);
  const ids = [];
  for (let n = 0; n < 6; n++) {
    const id = c.begin(20 + n * 10, 8); ids.push(id);
    for (let t = 1; t < 40; t++) c.extend(id, 20 + n * 10 + Math.sin(t * .7 + n) * 6, 8 + t);   // a scribble across ants
    run(c, 6, check);
  }
  c.crumb(50, 50); c.crumb(36, 30); run(c, 10, check);
  for (const id of ids.slice(0, 3)) { c.lift(id); run(c, 4, check); }
  c.stone(62, 30, 3); run(c, 8, check);      // a stone landing on the fruit and on ants
  c.resample(130, 80); run(c, 10, check); assert.equal(inWall(c), 0);
  c.resample(60, 100); run(c, 10, check);
  console.log(`# ${ticks} ticks checked, ${bad} ant-ticks inside a wall or off the floor`);
  assert.equal(bad, 0);
});

test("ants do not pile up for good: against a long wall, few are near it and few are standing still", () => {
  let worstNear = 0, worstStill = 0;
  for (const seed of ["pile0", "pile1", "pile2"]) {
    const c = run(plain(seed, {count: 600}), 60); wall(c, 36, 6, 54); run(c, 90);
    const before = [...c.x].map((v, i) => [v, c.y[i]]); run(c, 5);
    let near = 0, still = 0; for (let i = 0; i < c.active; i++) {
      const wx = Math.abs(c.x[i] - 36); if (wx < 3 && c.y[i] > 5 && c.y[i] < 55) near++;
      if (Math.hypot(c.x[i] - before[i][0], c.y[i] - before[i][1]) < .5) still++;
    }
    worstNear = Math.max(worstNear, near / c.active); worstStill = Math.max(worstStill, still / c.active);
  }
  console.log(`# at most ${(worstNear * 100).toFixed(0)}% of ants within 3 cells of the wall, at most ${(worstStill * 100).toFixed(1)}% moved under half a cell in 5 s`);
  assert.ok(worstNear < .25, `${(worstNear * 100).toFixed(0)}% beside the wall`);
  assert.ok(worstStill < .05, `${(worstStill * 100).toFixed(1)}% standing still`);
});

test("the one cheat, a weak lean towards home on a crumb, matters: without it, much less food arrives after a wall", () => {
  const delivered = lean => { let sum = 0; for (let s = 0; s < 8; s++) { const c = run(plain("lean" + s, {count: 500, params: {home: lean}}), 50); wall(c, 36, 10, 50); const d0 = c.delivered; run(c, 100); sum += c.delivered - d0; } return sum / 8; };
  const without = delivered(0), withLean = delivered(ANT.home);
  console.log(`# deliveries in the 100 s after a wall: ${withLean.toFixed(0)} with the lean (${ANT.home}), ${without.toFixed(0)} without, ${(without / withLean * 100).toFixed(0)}%`);
  const share = without / withLean;
  assert.ok(html.includes("about an eighth as much food") && share > .06 && share < .19, `the page says about an eighth; measured ${share.toFixed(3)}`);
});

test("on the page's own floors, at phone and desktop size, a trail forms, a wall is met by a detour and no ant goes into a wall", () => {
  for (const [w, h, count] of [[135, 84, 570], [41, 89, 320]]) {
    const lay = layout(w, h, "market"), c = createColony({seed: "page", w, h, count: 900, active: count, layout: lay, refill: true});
    let bad = 0; c.warm(76); assert.equal(c.params.k, ANT.k); assert.equal(c.params.vanish, ANT.vanish); run(c, 4, k => { bad += inWall(k); });
    const rate = c.rate(20), ratio = median(c.trips(30));
    const id = wall(c, lay.nest.x + (lay.foods[0].x - lay.nest.x) * .5, 3, h - 4);
    run(c, 60, k => { bad += inWall(k); });
    console.log(`# floor ${w}x${h} with ${count} ants: busy trail ${rate.toFixed(1)} a second, ${ratio.toFixed(2)} times the shortest way; ${c.rate(30).toFixed(1)} a second 60 s after a wall across it`);
    assert.equal(bad, 0); assert.ok(rate > 3, `rate ${rate}`); assert.ok(ratio < 1.3, `trip ${ratio}`);
    assert.ok(c.rate(30) > .1, `${c.rate(30)} a second after the wall: the colony found a way round`);
    assert.ok(layout(w, h, "market").foods.length === 1 && lay.later.length === 2, "one fruit to begin with, two for later");
    c.lift(id);
  }
});

test("on a desktop-sized floor a wall of 25 or 35 cells across the trail (a quarter to a third of the window's height) is met by a detour that carries a quarter of the old traffic by 150 s, in most runs", () => {
  // The page's own floor and ant count. This is the hardest thing the page asks: a long wall, a small colony, no time to wait.
  let ok = 0, total = 0; const shares = [];
  for (const len of [25, 35]) for (const seed of "efghij") {
    const lay = layout(135, 84, seed), c = createColony({seed: "page" + seed, w: 135, h: 84, count: 2400, active: 570, layout: lay, refill: true});
    run(c, 76); const before = c.rate(20), f = lay.foods[0], n = lay.nest, mx = n.x + (f.x - n.x) * .45, my = n.y + (f.y - n.y) * .45;
    wall(c, mx, my - len / 2, my + len / 2); run(c, 100);
    let late = 0; for (let k = 0; k < 5; k++) { run(c, 10); late += c.rate(10) / 5; }
    total++; shares.push(late / before); if (late / before > .25) ok++;
  }
  console.log(`# desktop floor: traffic at 100 to 150 s after a wall, as a share of before it: ${shares.map(x => (x * 100).toFixed(0) + "%").join(" ")}; over a quarter in ${ok} of ${total}`);
  assert.ok(ok >= 9, `${ok} of ${total}`);   // measured 10 of 12; a wall of 40 or 55 cells recovered in 6 of 12, outside this test
});

test("ants with no scent at all still get a crumb home, but slowly; scent is what makes it quick", () => {
  const quiet = run(plain("quiet", {count: 500, params: {mark: 0}}), 150), busy = run(plain("busy", {count: 500}), 150);
  const a = quiet.detour(150).median, b = busy.detour(60).median;
  console.log(`# trips with no scent laid: ${quiet.delivered} in 150 s, ${a.toFixed(2)} times the shortest; with scent: ${busy.delivered} trips, ${b.toFixed(2)}`);
  assert.ok(a > 1.5, `${a.toFixed(2)} times the shortest way`);
  assert.ok(busy.delivered > 4 * Math.max(1, quiet.delivered), `${busy.delivered} against ${quiet.delivered}`);
});

test("fruit shrinks with every crumb taken, vanishes when it is gone, and a new one is put down when the market runs low", () => {
  assert.ok(radiusOf(FRUIT.fig) > radiusOf(FRUIT.fig / 4) && radiusOf(FRUIT.fig / 4) > radiusOf(100));
  const c = createColony({seed: "fruit", w: 60, h: 40, count: 200, refill: true, layout: {nest: {x: 8, y: 20}, foods: [{kind: "date", x: 30, y: 20, amount: 300}], stones: []}});
  const sizes = []; run(c, 200, k => { sizes.push(k.foods[0].amount); });
  for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i] <= sizes[i - 1], "fruit never grows");
  assert.ok(sizes[sizes.length - 1] < sizes[0], "it shrank");
  assert.equal(c.foods[0].amount, 0, "and went");
  assert.ok(c.fruitsGone >= 1);
  assert.ok(c.foods.length > 1 && c.foods.some(f => f.amount > 0), "a new fruit was put down");
  assert.equal(c.foods.reduce((n, f) => n + f.start - f.amount, 0), c.picked, "every crumb taken came off a fruit");
});

test("a tap on bare ground puts down a crumb, a crumb is eaten, and none lands in a wall or the nest", () => {
  const c = plain("crumb", {count: 300}); wall(c, 36, 10, 50);
  assert.equal(c.crumb(36, 30), -1, "not in a wall"); assert.equal(c.crumb(NEST.x, NEST.y), -1, "not in the nest"); assert.equal(c.crumb(FIG.x, FIG.y), -1, "not on a fruit");
  const k = c.crumb(20, 45); assert.ok(k >= 0 && c.foods[k].amount === FRUIT.crumb);
  run(c, 60); assert.ok(c.foods[k].amount < FRUIT.crumb, "nobody ate the crumb");
  assert.equal(c.strokeAt(36, 30), c.strokes[0].id); assert.equal(c.strokeAt(10, 5), -1);
});

test("a change of floor leaves no wrong trips behind: those under way are not compared with the new floor", () => {
  const c = createColony({seed: "turn", w: 135, h: 84, count: 570, layout: layout(135, 84, "market")}); run(c, 80);
  c.resample(68, 30); const t0 = c.time; run(c, 25);
  const late = c.trips(25, t0); assert.ok(late.length > 20, `${late.length} trips`);
  // A trip that cannot be measured used to be written down as exactly 1, the shortest way: 297 of them in this run.
  assert.equal(late.filter(v => v === 1).length, 0, "trips begun on the old floor were counted as the shortest way");
});

test("the numbers the page states are the numbers the model has", () => {
  assert.ok(!/\$\("(bars|tri|waves|mute)"\)\.hidden/.test(html), "an SVG path has no hidden property: the icon would never change");
  assert.ok(html.includes("MODEL START") && html.includes("MODEL END"));
  const sheet = html.slice(html.indexOf('<dialog'), html.indexOf("</dialog>")); assert.ok(sheet.length > 500);
  const words = sheet.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  console.log(`# the how-it-works sheet is ${words} words`);
  assert.ok(words >= 120 && words <= 180, `${words} words`);
  assert.ok(/[\u2013\u2014]/.test(html) === false, "no em or en dashes");
});
