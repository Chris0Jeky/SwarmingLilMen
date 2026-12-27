// Runs the model block of index.html in node, with no browser: node --test js-demos/rose-window/tests/model.test.mjs
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const from = html.indexOf("// MODEL START"), to = html.indexOf("// MODEL END");
assert.ok(from > 0 && to > from, "the model block is there");
const {seeded, eightfold, createPile, RADIUS, MOST_GRAINS, OPENINGS} = new Function(`"use strict";${html.slice(from, to)}
return {seeded, eightfold, createPile, RADIUS, MOST_GRAINS, OPENINGS};`)();

const opened = (recipe, radius) => { const p = createPile(radius); for (const [x, y, k] of recipe) p.pour(x, y, k); return p.settle(); };

test("the animated fill matches a full rescan at every radius and after the next slide", () => {
  const a = opened([[2, 1, 16], [7, 3, 6]], 17), b = opened([[2, 1, 16], [7, 3, 6]], 17);
  const advance = a.fillWave();
  for (const radius of [0, 0, .99, 1, Math.SQRT2, 3, 4.99, 5, Math.hypot(5, 6), 17, 17.3, Infinity]) {
    assert.equal(advance(radius), b.fill(radius), 'added at ' + radius);
    assert.deepEqual(a.grid, b.grid); assert.deepEqual(a.given, b.given);
    assert.equal(a.total, b.total); assert.equal(a.busy, 0);
  }
  for (const pile of [a, b]) { pile.mark(); pile.give(pile.mid * pile.n + pile.mid, 1); pile.settle(); }
  assert.deepEqual(a.grid, b.grid); assert.equal(a.topplings, b.topplings); assert.equal(a.lost, b.lost);
});

test("a pane with four gives one to each neighbour, and one with three gives nothing", () => {
  const p = createPile(5), i = p.mid * p.n + p.mid; p.give(i, 3); assert.equal(p.sweep(), 0); assert.equal(p.grid[i], 3);
  p.give(i, 1); assert.equal(p.sweep(), 1); assert.equal(p.grid[i], 0);
  for (const q of [i - 1, i + 1, i - p.n, i + p.n]) assert.equal(p.grid[q], 1);
  assert.equal(p.held(), 4);
});

test("no light appears or goes missing: what went in is held or was lost at the rim", () => {
  for (const recipe of OPENINGS) { const p = opened(recipe); assert.equal(p.held() + p.lost, p.total); }
  const p = createPile(20); for (let k = 0; k < 6; k++) { p.pour(9, 4, 500); p.settle(); assert.equal(p.held() + p.lost, p.total); } assert.ok(p.lost > 0, "and a full window does lose some");
});

test("when it rests, every pane holds between none and three", () => {
  for (const recipe of OPENINGS) { const p = opened(recipe); for (let i = 0; i < p.grid.length; i++) assert.ok(p.grid[i] >= 0 && p.grid[i] <= 3); }
});

test("the same grains in any order give the same window, pane for pane", () => {
  const first = createPile(), rand = seeded("visitor");
  for (const [x, y, k] of OPENINGS[1]) { first.pour(x, y, k); first.settle(); }
  for (let k = 0; k < 40; k++) first.give((first.mid + (rand() * 50 - 25 | 0)) * first.n + first.mid + (rand() * 50 - 25 | 0), 1 + rand() * 90 | 0);
  first.settle();
  for (const name of ["one", "two", "three"]) {
    const again = createPile(), grains = first.shuffled(seeded(name)); assert.equal(grains.length, first.total);
    // let the light run a little between grains, as the page does
    for (let g = 0; g < grains.length; g++) { again.give(grains[g], 1); if (g % 37 === 0) again.sweep(); }
    again.settle(); assert.equal(again.same(first), first.cells); assert.equal(again.lost, first.lost); assert.equal(again.topplings, first.topplings);
  }
});

test("the comparison can fail: leave one grain out and the windows differ", () => {
  const first = opened(OPENINGS[0]), again = createPile(), grains = first.shuffled(seeded("short"));
  for (let g = 1; g < grains.length; g++) again.give(grains[g], 1);
  assert.ok(again.settle().same(first) < first.cells);
});

test("the shuffle really changes the order, and keeps every grain where it went in", () => {
  const p = opened(OPENINGS[3]), a = p.shuffled(seeded("a")), b = p.shuffled(seeded("b")), back = new Int32Array(p.grid.length);
  let same = 0; for (let k = 0; k < a.length; k++) { same += a[k] === b[k]; back[a[k]]++; }
  assert.ok(same < a.length * .2); assert.deepEqual(back, p.given);
});

test("a finger is repeated round the window, and the window keeps that symmetry", () => {
  assert.equal(eightfold(0, 0).length, 1); assert.equal(eightfold(7, 0).length, 4); assert.equal(eightfold(7, 7).length, 4); assert.equal(eightfold(7, 3).length, 8);
  for (const recipe of OPENINGS) {
    const p = opened(recipe), at = (a, b) => p.grid[(p.mid + b) * p.n + p.mid + a];
    for (let y = 0; y <= RADIUS; y++) for (let x = 0; x <= y; x++) for (const [a, b] of eightfold(x, y)) assert.equal(at(a, b), at(x, y));
  }
});

test("every opening uses all four colours, leaves dark glass for the visitor and loses nothing", () => {
  for (const recipe of OPENINGS) {
    const p = opened(recipe), seen = [0, 0, 0, 0]; for (let i = 0; i < p.grid.length; i++) if (p.mask[i]) seen[p.grid[i]]++;
    for (const c of seen) assert.ok(c > p.cells * .03); assert.ok(p.lit() > p.cells * .35 && p.lit() < p.cells * .85); assert.equal(p.lost, 0);
  }
});

test("filled up, one more grain moves most of the window", () => {
  for (const [dx, dy] of [[0, 0], [20, -11], [-37, 30], [58, 3], [0, 60]]) {
    const p = createPile(); p.fill(); assert.equal(p.busy, 0); assert.equal(p.held(), 3 * p.cells);
    p.mark(); p.give((p.mid + dy) * p.n + p.mid + dx, 1); p.settle(); assert.ok(p.moved > p.cells * .9, `${p.moved} of ${p.cells}`); assert.ok(p.lost > 0);
  }
});

test("the count of panes moved counts each pane once, and only those that passed light on", () => {
  const p = createPile(), rand = seeded("count"); p.fill(); let again = 0;
  for (let k = 0; k < 40; k++) {
    const x = rand() * p.n | 0, y = rand() * p.n | 0; if (!p.inside(x, y)) continue;
    p.heat.fill(0); p.mark(); const before = p.topplings; p.give(y * p.n + x, 1); p.settle(); const touched = p.heat.reduce((c, h) => c + (h > 0 ? 1 : 0), 0);
    assert.equal(p.moved, touched); if (p.topplings - before > p.moved) again++;
  }
  assert.ok(again > 5, "some slides topple a pane more than once, so the two counts are told apart");
});

test("after that a grain may move nothing or thousands of panes", () => {
  const p = createPile(), rand = seeded("one more"), sizes = []; p.fill();
  while (sizes.length < 300) { const x = rand() * p.n | 0, y = rand() * p.n | 0; if (!p.inside(x, y)) continue; p.mark(); p.give(y * p.n + x, 1); p.settle(); sizes.push(p.moved); }
  const none = sizes.filter(s => s === 0).length, few = sizes.filter(s => s > 0 && s < 100).length, thousands = sizes.filter(s => s >= 2000).length;
  assert.ok(none > 15, `${none} moved nothing`); assert.ok(few > 15, `${few} moved a few`); assert.ok(thousands > 15, `${thousands} moved thousands`);
});

test("a window filled past the brim still comes back the same", () => {
  const p = createPile(); p.pour(12, 5, 300); p.settle(); p.fill(); p.give(p.mid * p.n + p.mid + 9, 1); p.settle();
  const again = createPile(), grains = p.shuffled(seeded("brim")); for (const g of grains) again.give(g, 1);
  assert.equal(again.settle().same(p), p.cells); assert.ok(p.total < MOST_GRAINS);
});
