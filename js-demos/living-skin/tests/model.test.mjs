// The skin model inside index.html, run on its own. Run: node --test js-demos/living-skin/tests/model.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 3000, "the model markers are missing");
const box = {}; vm.runInNewContext(model + "\nthis.M = {createSkin, SKINS, RATE, YOUNG, MEAL, PACE, BOX, bodyTop, bodyBot};", box);
const {createSkin, SKINS, RATE, YOUNG, PACE, BOX, bodyTop, bodyBot} = box.M;
const SEEDS = ["reef", "a", "b", "c"];

test("each growth grid contains precisely the cells between the two outline curves", () => {
  const skin = createSkin({seed: "outline", size: 1, warm: 0, lazy: true});
  let grids = 0, last = "";
  for (const _ of skin.hatch()) {
    const dims = skin.w + "x" + skin.h;
    if (dims === last) continue;
    last = dims; grids++;
    let count = 0;
    for (let j = 0; j < skin.h; j++) for (let i = 0; i < skin.w; i++) {
      const px = BOX.x0 + (i + .5) / skin.w * (BOX.x1 - BOX.x0);
      const py = BOX.y0 + (j + .5) / skin.h * (BOX.y1 - BOX.y0);
      const x = Math.min(.44, Math.max(-.497, px + .045 * Math.min(1, Math.max(0, (.2 - px) * 3))));
      const inside = px >= -.54 && py < bodyTop(x) + .014 && py > bodyBot(x) - .014;
      assert.equal(skin.mask[j * skin.w + i], Number(inside));
      count += Number(inside);
    }
    assert.equal(skin.cells, count);
  }
  assert.ok(grids > 10 && skin.w === 100, "checked the hatchling through the grown fish");
});

/** The skin cells within r of the middle of the flank. */
function patch(s, r = .09) {
  const out = [];
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
    const x = BOX.x0 + (i + .5) / s.w * (BOX.x1 - BOX.x0), y = BOX.y0 + (j + .5) / s.h * (BOX.y1 - BOX.y0);
    if (s.mask[j * s.w + i] && Math.hypot(x, y) < r) out.push(j * s.w + i);
  }
  return out;
}
const bright = (s, cells) => cells.map(k => s.u[k] > 0);
const unlike = (a, b) => a.filter((v, i) => v !== b[i]).length / a.length;
const mean = (s, cells, f) => cells.reduce((t, k) => t + f(k), 0) / cells.length;
const eat = s => { assert.equal(s.feed(), true); while (s.growing()) s.step(100); s.step(1500); assert.ok(s.settled()); return s; };

test("the same seed makes the same skin, another seed makes another, and starting again returns to it", () => {
  const [a, b, c] = ["one", "one", "two"].map(seed => createSkin({seed}));
  assert.deepEqual([...a.u], [...b.u]); assert.notDeepEqual([...a.u], [...c.u]);
  a.rub(0, 0, .1); a.step(200); a.restart();
  assert.equal(a.size, YOUNG); assert.deepEqual([...a.u], [...b.u]);
});

test("a fish hatched in slices, as the page does it, is the fish made in one go", () => {
  const whole = createSkin({seed: "one"}), slow = createSkin({seed: "one", lazy: true}); let slices = 0;
  assert.equal(slow.u, undefined, "nothing is worked out before it is asked for");
  for (const egg = slow.hatch(); !egg.next().done; slices++);
  assert.ok(slices > 100, `${slices} slices`); assert.deepEqual([...slow.u], [...whole.u]); assert.ok(slow.settled());
});

test("the fish opens with a finished striped pattern", () => {
  for (const seed of SEEDS) {
    const s = createSkin({seed});
    assert.ok(s.countStripes() >= 6, `${seed}: ${s.countStripes()} stripes`);
    assert.ok(s.strength(0, 0, .2) > .2, "the pattern stands clear of its resting value");
  }
});

test("rubbing wipes a patch at once, and in ten seconds the pattern and its colour are back", () => {
  for (const seed of SEEDS) {
    const s = createSkin({seed}), cells = patch(s), before = s.strength(0, 0, .09), was = bright(s, cells);
    assert.ok(s.rub(0, 0, .1) > 100);
    assert.ok(unlike(was, bright(s, cells)) > .2, `${seed}: the pattern under the finger is gone, ${unlike(was, bright(s, cells)).toFixed(2)} of cells flipped`);
    assert.ok(mean(s, cells, k => s.raw[k]) > .85, "and it looks pale");
    s.step(RATE);
    assert.ok(mean(s, cells, k => s.raw[k]) > .3, "it is still pale after a second");
    s.step(RATE * 9);
    assert.ok(s.strength(0, 0, .09) > before * .9, `${seed}: back to ${(s.strength(0, 0, .09) / before).toFixed(2)}`);
    assert.ok(mean(s, cells, k => s.raw[k]) < .1, "no longer pale");
  }
});

test("what grows back is not quite what was there, and two rubs of one place do not heal alike", () => {
  let changed = 0;
  for (const seed of SEEDS) {
    const s = createSkin({seed}), cells = patch(s), was = bright(s, cells);
    s.newStroke(); s.rub(0, 0, .1); s.step(RATE * 10);
    changed += unlike(was, bright(s, cells)) / SEEDS.length;
    const other = createSkin({seed}); other.newStroke(); other.newStroke(); other.rub(0, 0, .1); other.step(RATE * 10);
    assert.ok(unlike(bright(s, cells), bright(other, cells)) > .02, `${seed}: the second stroke healed just like the first`);
  }
  assert.ok(changed > .1, `only ${(changed * 100).toFixed(0)}% of the patch came back different`);
});

test("three meals grow the fish, and new stripes open so that each keeps about its width", () => {
  for (const seed of SEEDS) {
    const s = createSkin({seed}), young = s.countStripes(), cells = s.cells;
    eat(s); eat(s); eat(s);
    assert.equal(s.size, 1); assert.equal(s.feed(), false, "grown is grown");
    assert.ok(s.cells > cells * 2, "the skin has more than twice the cells");
    const grown = s.countStripes(), spacing = (1 / grown) / (YOUNG / young);
    assert.ok(grown >= young + 2, `${seed}: ${young} stripes young, ${grown} grown`);
    assert.ok(spacing > .75 && spacing < 1.3, `${seed}: grown stripes are ${spacing.toFixed(2)} times the young width`);
  }
});

test("the page's own fish shows more stripes after every one of its meals", () => {
  const s = createSkin(); let last = s.countStripes();
  for (let meal = 0; meal < 3; meal++) { const now = eat(s).countStripes(); assert.ok(now > last, `meal ${meal + 1}: ${last} then ${now}`); last = now; }
});

test("growth goes in steps of under two per cent", () => {
  const s = createSkin(); s.feed(); let size = s.size, steps = 0;
  while (s.growing()) { s.step(1); if (s.size !== size) { assert.ok(s.size / size < 1.02); size = s.size; steps++; } }
  assert.ok(steps >= 6);
});

/** Of the cells on one side of the resting value, the share lying in patches longer than about two stripe widths, and the largest patch's share. */
function shape(s, side) {
  const ps = s.patches(side, .06), total = ps.reduce((t, p) => t + p.cells, 0);
  return {n: ps.length, long: ps.filter(p => Math.max(p.wide, p.tall) >= 18).reduce((t, p) => t + p.cells, 0) / total,
    big: Math.max(...ps.map(p => p.cells)) / total, upright: ps.reduce((t, p) => t + p.tall * p.cells, 0) / ps.reduce((t, p) => t + p.wide * p.cells, 0)};
}

test("each skin makes the kind of pattern its name says", () => {
  const [stripes, spots, maze, rings] = [0, 1, 2, 3].map(kind => SEEDS.map(seed => createSkin({seed, kind, size: 1})));
  for (const s of stripes) { const up = shape(s, 1); assert.ok(up.long > .85 && up.upright > 3, `stripes: ${JSON.stringify(up)}`); }
  for (const s of spots) { const up = shape(s, 1), down = shape(s, -1); assert.ok(up.n > 40 && up.long < .2 && up.big < .15 && down.long > .4, `spots: ${JSON.stringify([up, down])}`); }
  for (const s of maze) { const up = shape(s, 1), down = shape(s, -1); assert.ok(up.long > .3 && down.long > .3 && up.upright < 2, `maze: ${JSON.stringify([up, down])}`); }
  for (const s of rings) { const up = shape(s, 1), down = shape(s, -1); assert.ok(down.n > 40 && down.long < .2 && down.big < .15 && up.long > .4, `rings: ${JSON.stringify([up, down])}`); }
});

test("another skin travels from the head, and changes two numbers only", () => {
  for (const skin of SKINS) assert.deepEqual(Object.keys(skin).sort(), ["grain", "name", "push"]);
  const s = createSkin({size: 1}), was = s.u.slice();
  const column = x => { const i = Math.round((x - BOX.x0) / (BOX.x1 - BOX.x0) * s.w); return [...Array(s.h).keys()].map(j => j * s.w + i).filter(k => s.mask[k]); };
  s.change(1); s.step(200);
  assert.ok(s.front > -.45 && s.front < 0, `the front is at ${s.front}`);
  assert.ok(column(-.3).some(k => Math.abs(s.u[k] - was[k]) > .2), "behind the front the skin has changed");
  assert.ok(column(.3).every(k => Math.abs(s.u[k] - was[k]) < .05), "ahead of it nothing has");
  while (s.front < 2) s.step(1);
  assert.equal(s.settled(), false, "a skin just swept over is not ready to be counted"); s.step(1500); assert.ok(s.settled());
  s.step(280);
  assert.ok(s.front >= 2 && shape(s, 1).long < .2, "and the whole fish ends spotted");
});

test("the chemicals stay finite and in range however the fish is rubbed, fed and changed", () => {
  const s = createSkin({seed: "rough"});
  const sound = () => { for (let k = 0; k < s.u.length; k++) assert.ok(Math.abs(s.u[k]) < 1.6 && Math.abs(s.v[k]) < 3.2 && s.raw[k] >= 0 && s.raw[k] <= 1, `cell ${k}: ${s.u[k]} ${s.v[k]} ${s.raw[k]}`); };
  for (let round = 0; round < 4; round++) {
    s.newStroke();
    for (let y = -.33; y <= .34; y += .06) for (let x = -.52; x <= .42; x += .06) { s.rub(x, y, .1); }
    sound();
    s.feed(); s.change(round + 1); s.step(300); sound();
  }
  s.step(3000); sound();
  assert.ok(s.strength() > .15, "a fish rubbed all over gets its pattern back");
});

test("the numbers the page states are the model's", () => {
  assert.equal(PACE.ratio, 14); assert.match(html, /spreads fourteen times faster/);
  assert.match(html, /grows back in about ten seconds/);
  assert.ok(8 * PACE.du * PACE.ratio * PACE.dt < 2, "the step is small enough to stay steady");
});
