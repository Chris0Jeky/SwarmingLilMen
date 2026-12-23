// The country and the slime mould inside index.html, run on their own. Run: node --test js-demos/night-roads/tests/
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 5000, "the model markers are missing");
// A plain function, not a vm context: code in a vm context runs about four times slower, and these runs are long.
const {createWorld, RULE, TICK_HZ, CELLS, MAX_TOWNS, TOKYO_TOWNS, makeTerrain} = new Function(model + "\nreturn {createWorld, RULE, TICK_HZ, CELLS, MAX_TOWNS, TOKYO_TOWNS, makeTerrain};")();

const SIZES = {phone: [160, 346], laptop: [256, 160]};              // the grids the page makes for a 390 by 844 phone and a 1280 by 800 window
const seconds = n => Math.round(n * TICK_HZ);
const run = (w, s) => { for (let n = 0; n < seconds(s); n++) w.step(); return w; };
const allJoined = w => { const g = w.groups(); return g.groups === 1; };
/** Seconds until every town is joined, or Infinity if that takes longer than `limit`. Looks twice a second. */
function untilJoined(w, limit) { for (let t = 0; t <= limit; t += .5) { if (allJoined(w)) return t; run(w, .5); } return Infinity; }
/** Which land cell is farthest from any road, as a place to light a new town. */
function loneliest(w) {
  w.network(); const t = w.trail(); let best = null, bd = -1;
  const roads = []; for (let k = 0; k < w.w * w.h; k += 3) if (!w.solid[k] && t[k] >= w.level) roads.push([k % w.w, k / w.w | 0]);
  for (let j = 14; j < w.h - 14; j += 4) for (let i = 14; i < w.w - 14; i += 4) {
    if (!w.onLand(i, j) || !w.mainland(i, j) || w.room[j * w.w + i] < 1 || w.townAt(i, j, 14) >= 0) continue;
    let d = Infinity; for (const [x, y] of roads) d = Math.min(d, Math.hypot(x - i, y - j));
    if (d > bd) { bd = d; best = [i, j]; }
  }
  return {at: best, away: bd};
}

test("the same seed gives the same run, another seed does not, and building it again returns to the same start", () => {
  const [a, b, c] = ["one", "one", "two"].map(seed => run(createWorld({seed, w: 200, h: 160}), 6));
  assert.deepEqual([...a.trail()], [...b.trail()]); assert.deepEqual([...a.ax.subarray(0, a.count)], [...b.ax.subarray(0, b.count)]);
  assert.notDeepEqual([...a.trail()], [...c.trail()]);
  const d = createWorld({seed: "one", w: 200, h: 160}), e = createWorld({seed: "one", w: 200, h: 160});     // starting again builds the world afresh from its seed
  assert.deepEqual([...d.ax.subarray(0, 200)], [...e.ax.subarray(0, 200)]); assert.deepEqual(d.towns.map(t => [t.x, t.y]), e.towns.map(t => [t.x, t.y]));
});

test("agents never enter the sea, the edge of the picture, or a storm, in the country or round Tokyo Bay", () => {
  for (const layout of ["country", "tokyo"]) for (const [w, h] of Object.values(SIZES)) {
    const world = createWorld({seed: "sea", w, h, layout});
    for (let n = 0; n < seconds(12); n++) {
      world.step();
      if (n === seconds(4)) { world.cutLine(world.w * .3, world.h * .3, world.w * .7, world.h * .7); }
      if (n % 5) continue;
      for (let i = 0; i < world.count; i++) {
        const k = (world.ay[i] | 0) * world.w + (world.ax[i] | 0);
        assert.ok(world.land[k] >= .5 && world.solid[k] === 0 && world.cut[k] === 0, `${layout} ${w}x${h}: agent ${i} in the sea or a storm at step ${n}`);
        assert.ok(world.ax[i] >= 2 && world.ay[i] >= 2 && world.ax[i] < w - 2 && world.ay[i] < h - 2, "agent at the edge");
      }
    }
    let sea = 0; const t = world.trail(); for (let k = 0; k < t.length; k++) if (world.land[k] < .5) sea += t[k];
    assert.equal(sea, 0, `${layout}: trail lies on the sea`);
  }
});

test("the opening has four or five towns, all on the main land with room round them, and the roads join them within 20 seconds", () => {
  for (const [name, [w, h]] of Object.entries(SIZES)) for (const seed of ["night", "a", "b"]) {
    const world = createWorld({seed, w, h});
    assert.ok(world.towns.length >= 4 && world.towns.length <= 5, `${name}: ${world.towns.length} towns`);
    for (const t of world.towns) assert.ok(world.onLand(t.x, t.y) && world.room[((t.y | 0) * w) + (t.x | 0)] >= 1, `${name}: town without room`);
    const t = untilJoined(world, 20); assert.ok(t <= 20, `${name} ${seed}: not joined after 20 s`);
  }
});

test("every pair of towns is joined by strong trail, and stays joined for ten minutes", () => {
  const world = createWorld({seed: "night", w: 256, h: 160}); const n = world.towns.length; let checks = 0, covers = [];
  for (let minute = 0; minute < 20; minute++) {
    run(world, 30);
    const id = world.network();
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) assert.equal(id[a], id[b], `towns ${a} and ${b} not joined after ${(minute + 1) * 30} s`);
    covers.push(world.coverage()); checks++;
  }
  assert.equal(checks, 20);
  // one network, not one blob and not a mesh over everything: between 3 and 18 of every hundred land cells are road, the whole time
  assert.ok(Math.min(...covers) > .03 && Math.max(...covers) < .18, `coverage ${Math.min(...covers).toFixed(3)} to ${Math.max(...covers).toFixed(3)}`);
});

test("the same holds in a tall window, and for another seed", () => {
  for (const [w, h, seed] of [[160, 346, "night"], [160, 346, "b"], [384, 160, "c"]]) {
    const world = createWorld({seed, w, h}); run(world, 20);
    for (let s = 0; s < 3; s++) { assert.ok(allJoined(world), `${w}x${h} ${seed}: not joined at ${20 + s * 30} s`); run(world, 30); }
  }
});

test("a town lit on the emptiest stretch of land is joined to the network within 20 seconds", () => {
  const took = [];
  for (const [w, h] of Object.values(SIZES)) for (const seed of ["night", "a", "b"]) {
    const world = createWorld({seed, w, h}); run(world, 15);
    const far = loneliest(world); assert.ok(far.away > 35, `nowhere far from the roads: ${far.away}`);
    const i = world.light(far.at[0], far.at[1]); assert.ok(i >= 0, "the town would not light");
    assert.ok(!allJoined(world), "the new town cannot start out joined");
    took.push(untilJoined(world, 20));
  }
  assert.ok(Math.max(...took) <= 20, `joined after ${took} s`);
});

test("after a cut across the only road the towns are joined again within 30 seconds, and the storm heals in 22", () => {
  assert.equal(RULE.heal, 22);
  for (const seed of ["a", "b", "c"]) {
    const world = createWorld({seed, w: 256, h: 160, towns: false});
    const A = world.settle(150, 60, 8, true), B = world.settle(230, 110, 8, true); world.light(A[0], A[1]); world.light(B[0], B[1]); world.seedRoutes();
    assert.ok(untilJoined(world, 40) <= 40, "two towns never joined");
    run(world, 20);
    // the strongest road cell between them, away from both, then a stroke across it that reaches 17 cells to either side
    const t = world.trail(); let best = -1, bk = 0;
    for (let k = 0; k < t.length; k++) {
      const x = k % world.w, y = k / world.w | 0;
      if (world.solid[k] || Math.hypot(x - A[0], y - A[1]) < 20 || Math.hypot(x - B[0], y - B[1]) < 20 || x < Math.min(A[0], B[0]) || x > Math.max(A[0], B[0])) continue;
      if (t[k] > best) { best = t[k]; bk = k; }
    }
    const cx = bk % world.w, cy = bk / world.w | 0;
    // across the road: the road runs roughly from A to B, so the stroke runs at right angles to that
    const dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy), nx = -dy / len * 17, ny = dx / len * 17;
    world.cutLine(cx - nx, cy - ny, cx + nx, cy + ny);
    assert.ok(world.cut[bk] > 0, "the stroke left no storm");
    world.step(); assert.ok(!allJoined(world), `${seed}: the cut did not cut`);
    const took = untilJoined(world, 30); assert.ok(took <= 30, `${seed}: not joined again 30 s after the cut`);
    run(world, 23); let storm = 0; for (let k = 0; k < world.cut.length; k++) storm += world.cut[k]; assert.equal(storm, 0, "the storm has not healed after 22 s");
  }
});

test("a storm is still there after 21 seconds and gone after 22 and a bit", () => {
  const world = createWorld({seed: "heal", w: 256, h: 160}); world.cutLine(150, 60, 200, 90);
  const left = () => { let c = 0; for (let k = 0; k < world.cut.length; k++) if (world.cut[k] > 0) c++; return c; };
  const whole = left(); assert.ok(whole > 100); run(world, 21); assert.equal(left(), whole, "healed early"); assert.ok(world.cutting);
  run(world, 1.2); assert.equal(left(), 0, "not healed after 22 s"); assert.equal(world.cutting, 0);
});

test("a cut across the whole width heals and the towns join again afterwards", () => {
  const world = createWorld({seed: "wall", w: 256, h: 160, towns: false});
  const A = world.settle(140, 80, 8, true), B = world.settle(230, 80, 8, true); world.light(A[0], A[1]); world.light(B[0], B[1]); world.seedRoutes(); untilJoined(world, 40);
  world.cutLine(185, 3, 185, 157);                       // from the top of the picture to the bottom: no way round
  run(world, 1); assert.ok(!allJoined(world));
  run(world, 10); assert.ok(!allJoined(world), "joined straight through a storm that nothing can cross");
  run(world, 12); assert.ok(untilJoined(world, 20) <= 20, "not joined 20 s after the storm healed");
});

test("moving a town drags the roads with it, and putting one out removes its lights", () => {
  const world = createWorld({seed: "night", w: 256, h: 160}); run(world, 15);
  const n = world.towns.length, t = world.towns[n - 1], x0 = t.x, y0 = t.y;
  assert.ok(world.moveTown(n - 1, x0 + 25, y0 - 20), "could not move the town"); assert.ok(Math.hypot(t.x - x0, t.y - y0) > 30);
  assert.equal(world.moveTown(n - 1, 5, 5), false, "moved a town to the edge"); assert.equal(world.moveTown(n - 1, 20, 80), false, "moved a town into the sea");
  assert.ok(untilJoined(world, 30) <= 30, "the moved town is not joined within 30 s");
  world.putOut(0); assert.equal(world.towns.length, n - 1);
  assert.ok(untilJoined(world, 10) <= 10, "the remaining towns fell apart when one went out");
  assert.equal(world.light(world.towns[0].x + 2, world.towns[0].y), -1, "lit a second town on top of one");
});

test("a tap on the sea or the sixteenth town lights nothing", () => {
  const world = createWorld({seed: "night", w: 256, h: 160, towns: false});
  assert.equal(world.light(30, 80), -1, "lit a town on the sea");
  for (let i = 0; i < 40; i++) world.light(130 + (i % 8) * 14, 20 + Math.floor(i / 8) * 25);
  assert.equal(world.towns.length, MAX_TOWNS);
});

test("Tokyo: ten cities placed by hand on a bay that roads must go round", () => {
  assert.equal(TOKYO_TOWNS.length, 11);
  const world = createWorld({seed: "tokyo", w: 256, h: 160, layout: "tokyo"});
  assert.equal(world.towns.length, 10, "ten of the eleven fit in a 1280 by 800 window");
  for (const t of world.towns) assert.ok(world.onLand(t.x, t.y), `${t.name} is in the sea`);
  const name = n => world.towns.findIndex(t => t.name === n), yok = name("Yokohama"), kis = name("Kisarazu"), tok = name("Tokyo"), chiba = name("Chiba");
  assert.ok(yok >= 0 && kis >= 0 && tok >= 0 && chiba >= 0);
  assert.equal(world.land[((world.towns[yok].y + world.towns[kis].y) / 2 | 0) * world.w + ((world.towns[yok].x + world.towns[kis].x) / 2 | 0)] < .5, true, "no bay between Yokohama and Kisarazu");
  assert.ok(untilJoined(world, 60) <= 60, "the cities round the bay are not joined in a minute");
  // no road over the bay: the trail between Yokohama and Kisarazu is zero on every sea cell
  run(world, 30); const t = world.trail(); let wet = 0; for (let k = 0; k < t.length; k++) if (world.land[k] < .5) wet += t[k]; assert.equal(wet, 0);
  const tall = createWorld({seed: "tokyo", w: 160, h: 346, layout: "tokyo"}); assert.equal(tall.towns.length, 11); for (const q of tall.towns) assert.ok(tall.onLand(q.x, q.y));
});

test("the country has a coast: between a third and four fifths of the picture is land, in a phone and a window", () => {
  for (const layout of ["country", "tokyo"]) for (const [w, h] of Object.values(SIZES)) {
    const {land} = makeTerrain(w, h, layout); let on = 0; for (const v of land) if (v >= .5) on++;
    const share = on / land.length; assert.ok(share > .33 && share < .8, `${layout} ${w}x${h}: ${share.toFixed(2)} land`);
  }
});

test("the terrain stays where it was when the window changes shape, so a rotated phone keeps its coast", () => {
  const a = makeTerrain(160, 346, "country"), b = makeTerrain(256, 160, "country");
  // the middle of the picture is the same ground in both shapes: compare a patch round the centre
  let same = 0, all = 0;
  for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) { const ka = (173 + j) * 160 + 80 + i, kb = (80 + j) * 256 + 128 + i; all++; if ((a.land[ka] >= .5) === (b.land[kb] >= .5)) same++; }
  assert.ok(same === all, `${all - same} of ${all} cells differ`);
});

test("the page states these numbers and they are the model's", () => {
  assert.equal(TICK_HZ, 30); assert.equal(RULE.heal, 22);
  for (const words of ["22 seconds", "30 seconds", "20 seconds"]) assert.ok(html.includes(words), `the sheet no longer says "${words}"`);
});
