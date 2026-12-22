// The country, the swarm and the game inside index.html, run on their own.
// Run: node --test js-demos/particle-swarm-optimization/tests/
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 5000, "the model markers are missing");
// A plain function scope runs the model at full speed; the tests only need its names.
const M = new Function(model + `
return {createLand, createSwarm, createGame, nextVelocity, toMetres, seeded, PSO, LANTERNS, SWARM_N, ITER_SECONDS, MIN_ITER, MAX_ITER, FOOL_M, FOOLED_ONE_IN, LAKE_RISE, BASE_M, SPAN_M, SCULPT_DOWN, SCULPT_UP};`)();
const {createLand, createSwarm, createGame, nextVelocity, toMetres, PSO, LANTERNS, SWARM_N, ITER_SECONDS, MIN_ITER, MAX_ITER, FOOL_M, FOOLED_ONE_IN} = M;
const words = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const play = (game) => { game.launch(); while (game.phase === "search") game.step(); return game.verdict; };

test("a seed gives the same country and the same search, another seed gives another", () => {
  const [a, b, c] = [3, 3, 4].map(seed => createLand({seed, res: 96}));
  assert.deepEqual(Array.from(a.data), Array.from(b.data));
  assert.notDeepEqual(Array.from(a.data), Array.from(c.data));
  const [s1, s2] = [3, 3].map(seed => { const g = createGame({seed, res: 96}); return play(g); });
  assert.deepEqual(s1, s2);
});

test("the baked heights are the heights the swarm and the lanterns sound, before and after sculpting", () => {
  const land = createLand({seed: 9, res: 128});
  const check = () => {
    for (const [i, j] of [[3, 5], [60, 40], [100, 70], [127, 0], [0, land.ny - 1]]) {
      const baked = land.data[(j * land.nx + i) * 4], real = land.height((i + .5) * land.cell, (j + .5) * land.cell);
      assert.ok(Math.abs(baked - real) < 1e-4, `texel ${i},${j}: ${baked} against ${real}`);
    }
  };
  check();
  land.push(.8, .5, -.1); land.push(.82, .5, -.1); check();
});

test("heights run from near 0 to near 1, and the page shows them in metres", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const land = createLand({seed, res: 128});
    let lo = Infinity, hi = -Infinity; for (let t = 0; t < land.data.length; t += 4) { lo = Math.min(lo, land.data[t]); hi = Math.max(hi, land.data[t]); }
    assert.ok(lo >= -.001 && lo < .06, `lowest ${lo}`); assert.ok(hi > .85 && hi < 1.02, `highest ${hi}`);
  }
  assert.equal(toMetres(0), 400); assert.equal(toMetres(1), 1900);
});

test("lowest() finds the lowest ground: nothing sampled anywhere is lower", () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const land = createLand({seed, aspect: seed % 2 ? 1.6 : .5, res: 128}), low = land.lowest(), rnd = M.seeded("probe" + seed);
    for (let n = 0; n < 6000; n++) assert.ok(land.height(land.wide * rnd(), land.tall * rnd()) >= low.h - 1e-6, `seed ${seed}: found ${low.h} but ground is lower`);
    assert.equal(low.m, toMetres(low.h));
  }
});

test("on a tall window the lowest valley stays above the page's words", () => {
  for (let seed = 1; seed <= 80; seed++) { const land = createLand({seed, aspect: .5, res: 96}), low = land.lowest(); assert.ok(low.y / land.tall < .6, `seed ${seed}: ${(low.y / land.tall).toFixed(2)} of the way down`); }
});

test("a lantern reports the true height, only eight can be dropped, and only on the country", () => {
  const game = createGame({seed: 5, res: 96});
  assert.equal(game.sound(-.1, .5), null); assert.equal(game.sound(.5, 5), null);
  for (let n = 0; n < LANTERNS; n++) { const l = game.sound(.1 + .1 * n, .3 + .05 * n); assert.equal(l.h, game.land.height(l.x, l.y)); assert.equal(l.m, toMetres(l.h)); }
  assert.equal(game.sound(.5, .5), null, "a ninth lantern was allowed");
  assert.equal(game.lanterns.length, 8); assert.equal(LANTERNS, 8);
});

test("each searcher turns by the Kennedy and Eberhart rule with the Shi and Eberhart inertia weight", () => {
  const p = {w: .8, c1: 1.5, c2: 1.5, vmax: 10};
  assert.equal(nextVelocity(.1, .4, .2, .9, .5, .25, p), .8 * .1 + 1.5 * .5 * (.2 - .4) + 1.5 * .25 * (.9 - .4));
  assert.equal(nextVelocity(5, 0, 0, 0, .3, .3, {...p, vmax: .2}), .2, "speed is capped");
  assert.equal(nextVelocity(-5, 0, 0, 0, .3, .3, {...p, vmax: .2}), -.2);
  assert.deepEqual([PSO.w, PSO.c1, PSO.c2, PSO.vmax, PSO.settle], [.8, 1.5, 1.5, .2, .03]);
});

test("a searcher sounds only its own ground, once per step, and the count is the number of soundings", () => {
  const calls = [], land = {wide: 1.6, tall: 1, height: (x, y) => { calls.push([x, y]); return (x - .7) ** 2 + (y - .4) ** 2; }};
  const swarm = createSwarm(land, {seed: 2});
  assert.equal(calls.length, SWARM_N); assert.equal(swarm.soundings, SWARM_N);
  for (let i = 0; i < SWARM_N; i++) assert.deepEqual(calls[i], [swarm.x[i], swarm.y[i]]);
  for (let step = 1; step <= 6; step++) {
    const before = calls.length; swarm.step();
    assert.equal(calls.length - before, SWARM_N, "one sounding per searcher per step");
    for (let i = 0; i < SWARM_N; i++) assert.deepEqual(calls[before + i], [swarm.x[i], swarm.y[i]], "a sounding away from where the searcher stands");
    assert.equal(swarm.soundings, calls.length);
  }
});

test("the best place called out never gets worse, and each own best never gets worse", () => {
  const land = createLand({seed: 12, res: 96}), swarm = createSwarm(land, {seed: 1});
  let g = swarm.gf, own = Array.from(swarm.pf);
  while (!swarm.done) {
    swarm.step();
    assert.ok(swarm.gf <= g); g = swarm.gf;
    for (let i = 0; i < SWARM_N; i++) { assert.ok(swarm.pf[i] <= own[i]); own[i] = swarm.pf[i]; }
  }
  assert.equal(g, Math.min(...own), "the shared best is the best of the own bests");
});

test("on a single smooth valley the swarm finds the bottom", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const land = {wide: 1.6, tall: 1, height: (x, y) => (x - 1.1) ** 2 + 2 * (y - .3) ** 2};
    const swarm = createSwarm(land, {seed}); while (!swarm.done) swarm.step();
    assert.ok(Math.hypot(swarm.gx - 1.1, swarm.gy - .3) < .02, `seed ${seed} ended at ${swarm.gx.toFixed(3)}, ${swarm.gy.toFixed(3)}`);
  }
});

test("the search lasts 15 to 25 seconds, and the swarm has settled or run out of time", () => {
  let unsettled = 0, soundings = [];
  for (let seed = 1; seed <= 120; seed++) {
    const v = play(createGame({seed, aspect: seed % 3 ? 1.6 : .5, res: 96}));
    assert.ok(v.seconds >= 15 && v.seconds <= 25, `seed ${seed}: ${v.seconds} s`);
    assert.equal(v.soundings, SWARM_N * (v.iterations + 1));
    soundings.push(v.soundings);
  }
  assert.equal(MIN_ITER * ITER_SECONDS, 15); assert.ok(MAX_ITER * ITER_SECONDS <= 25 && MAX_ITER * ITER_SECONDS > 24);
  for (let seed = 1; seed <= 60; seed++) {
    const g = createGame({seed, res: 96}); play(g); if (g.swarm.iter >= MAX_ITER && g.swarm.spread >= PSO.settle) unsettled++;
  }
  assert.ok(unsettled <= 12, `${unsettled} of 60 had not settled when time ran out`);
  assert.ok(Math.min(...soundings) >= 1500, "the swarm always sounds at least 1,500 times, against the visitor's 8");
});

test("the swarm is fooled by a second valley in about 1 country in 5, as the page says", () => {
  assert.equal(FOOLED_ONE_IN, 5);
  const rates = [];
  for (const [aspect, runs] of [[1.6, 240], [.5, 160], [1, 160]]) {
    let fooled = 0;
    for (let seed = 1; seed <= runs; seed++) {
      const g = createGame({seed, aspect, res: 120}), v = play(g);
      if (v.fooled) {
        fooled++;
        assert.ok(v.swarm.m - v.lowest.m >= FOOL_M, "fooled means at least 40 m too high");
        assert.ok(Math.hypot(v.swarm.x - v.lowest.x, v.swarm.y - v.lowest.y) > .06, "and in another valley");
      } else assert.ok(v.swarm.m - v.lowest.m < FOOL_M || Math.hypot(v.swarm.x - v.lowest.x, v.swarm.y - v.lowest.y) <= .06);
    }
    rates.push(fooled / runs);
  }
  const mean = rates.reduce((a, b) => a + b) / rates.length;
  assert.ok(rates.every(r => r > .12 && r < .3), `rates by shape of window: ${rates.map(r => r.toFixed(2))}`);
  assert.ok(Math.abs(mean - 1 / FOOLED_ONE_IN) < .05, `overall ${mean.toFixed(3)}, the page says 1 in ${FOOLED_ONE_IN}`);
});

test("a fooled swarm really did settle above the lowest ground, and the lake is at the lowest ground", () => {
  let seen = 0;
  for (let seed = 1; seed <= 60 && seen < 3; seed++) {
    const g = createGame({seed, res: 120}), v = play(g);
    if (!v.fooled) continue; seen++;
    assert.ok(g.land.height(v.lowest.x, v.lowest.y) < g.land.height(v.swarm.x, v.swarm.y) - (FOOL_M - 1) / M.SPAN_M);
    assert.equal(g.land.lake(), v.lowest.h + M.LAKE_RISE);
  }
  assert.equal(seen, 3, "found three fooled countries in 60");
});

test("the searchers wait where they will start, so the page can show them under the fog", () => {
  const g = createGame({seed: 21, res: 96}), waiting = g.preview(); g.launch();
  assert.deepEqual(Array.from(waiting.x), Array.from(g.swarm.x)); assert.deepEqual(Array.from(waiting.y), Array.from(g.swarm.y));
});

test("digging lowers the ground there and nowhere far, raising lifts it, and the lowest ground moves with a deep pit", () => {
  const g = createGame({seed: 8, res: 128}), first = play(g), land = g.land, far = [.2, .2], here = [land.wide * .5, land.tall * .5];
  const [h0, f0] = [land.height(...here), land.height(...far)];
  land.push(here[0], here[1], -.08); assert.ok(land.height(...here) < h0 - .07); assert.ok(Math.abs(land.height(...far) - f0) < 1e-9);
  land.push(here[0], here[1], +.2); assert.ok(land.height(...here) > h0 + .1);
  g.restart(); assert.equal(land.height(...here), h0, "starting again undoes the sculpting");
  for (let n = 0; n < 20; n++) land.push(here[0], here[1], -.1);
  assert.ok(land.height(...here) >= h0 - M.SCULPT_DOWN - 1e-9, "a pit cannot be pushed below the limit");
  const a0 = land.height(.3, .3); for (let n = 0; n < 30; n++) land.push(.3, .3, .2);
  assert.ok(land.height(.3, .3) > a0 + .3 && land.height(.3, .3) <= a0 + M.SCULPT_UP + 1e-9, "a hill rises to its limit and no further");
  g.restart();
  // A pit dug on low ground well away from the lake goes under the old lowest ground, so the lowest ground moves there.
  let spot = null;
  for (let j = 0; j < land.ny && !spot; j += 4) for (let i = 0; i < land.nx && !spot; i += 4) {
    const x = (i + .5) * land.cell, y = (j + .5) * land.cell, h = land.height(x, y);
    if (h > .06 && h < .18 && Math.hypot(x - first.lowest.x, y - first.lowest.y) > .3) spot = [x, y];
  }
  assert.ok(spot, "no low ground away from the lake");
  for (let n = 0; n < 14; n++) land.push(spot[0], spot[1], -.1);
  const low = land.lowest(); assert.ok(Math.hypot(low.x - spot[0], low.y - spot[1]) < .15, "the lowest ground moved to the pit");
  assert.ok(low.h < first.lowest.h);
});

test("after a change the swarm goes out again and answers for the new land", () => {
  const g = createGame({seed: 8, res: 120}); play(g);
  for (let n = 0; n < 14; n++) g.land.push(g.land.wide * .5, g.land.tall * .5, -.1);
  const v = play(g); assert.equal(g.runs, 2);
  assert.equal(v.lowest.m, g.land.lowest().m);
});

test("the words on the page match the numbers in the model", () => {
  assert.match(words, /Find the lowest valley\. You have 8 lanterns\./);
  assert.match(words, /Each of the 30 searchers/); assert.match(words, /sound it eight times/); assert.equal(SWARM_N, 30);
  assert.match(words, /inertia 0\.8/); assert.match(words, /both pulls 1\.5/); assert.match(words, /a fifth of the country/);
  assert.match(words, /24 of 30 are within a thirtieth of the country/); assert.equal(Math.floor(SWARM_N * .8), 24); assert.ok(Math.abs(PSO.settle - 1 / 30) < .004);
  assert.match(words, /after 25 seconds/); assert.match(words, /not a fair race/);
  assert.match(words, /10\.1109\/ICNN\.1995\.488968/);
});

test("a swarm in another valley, only a little too high, came close: the page must not say it found the lowest", () => {
  const v = play(createGame({seed: 19, aspect: 1.6, res: 384}));
  assert.ok(v.near && !v.fooled, `settled at ${v.swarm.m} m, lowest ${v.lowest.m} m`);
  for (let seed = 1; seed <= 60; seed++) {
    const w = play(createGame({seed, res: 120})), apart = Math.hypot(w.swarm.x - w.lowest.x, w.swarm.y - w.lowest.y) > .06;
    assert.equal(w.near || w.fooled, apart && w.swarm.h > w.lowest.h, `seed ${seed}`);
  }
  // Two valleys that round to the same metre are still two valleys.
  const g = createGame({seed: 2, aspect: 1.6, res: 384}); play(g); g.land.push(.206728, .608643, .07); const t = play(g);
  assert.ok(t.near, `settled at ${t.swarm.m} m, lowest ${t.lowest.m} m`);
});
