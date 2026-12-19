// The road model inside index.html, run on its own. Run: node --test js-demos/phantom-jam/tests/model.test.mjs
// Each number the page states has a test here.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 2000, "the model markers are missing");
const box = {}; vm.runInNewContext(model + "\nthis.createRoad = createRoad; this.ROUND = ROUND;", box);
const {createRoad, ROUND} = box;
const run = (road, seconds, each) => { for (let n = 0; n < seconds * 20; n++) { road.step(); each?.(); } return road; };
const spread = road => { const v = road.cars.map(c => c.v); return Math.max(...v) - Math.min(...v); };
const through = road => { let sum = 0, n = 0; run(road, 120, () => { sum += road.cars.length * road.mean() / ROUND * 60; n++; }); return sum / n; };

test("the same settings repeat exactly, another seed differs", () => {
  const [a, b, c] = ["one", "one", "two"].map(seed => run(createRoad({seed}), 60).cars.map(c => c.at));
  assert.deepEqual([...a], [...b]); assert.notDeepEqual([...a], [...c]);
});
test("17 cars flow and 18 jam by themselves, and then fewer get through", () => {
  for (const seed of ["ring road", "a", "b", "c"]) {   // the first is the page's own
    const easy = run(createRoad({count: 17, seed}), 900), jammed = run(createRoad({count: 18, seed}), 900);
    assert.ok(spread(easy) < .5, `17 cars differ by ${spread(easy).toFixed(1)} m/s`); assert.ok(spread(jammed) > 5, `18 cars differ by ${spread(jammed).toFixed(1)} m/s`);
    const [a, b] = [through(easy), through(jammed)];
    assert.ok(Math.abs(a - 37) < 1.5 && Math.abs(b - 31) < 1.5, `${a.toFixed(1)} and ${b.toFixed(1)} a minute`);
  }
});
test("the traffic flow on the page is the cars really passing, averaged round the ring", () => {
  for (const count of [17, 20]) {
    const road = run(createRoad({count}), 900), posts = Array.from({length: 26}, (_, i) => i * 10), minutes = 10; let passed = 0, stated = 0, n = 0;
    let was = road.cars.map(c => c.at);
    run(road, minutes * 60, () => {
      road.cars.forEach((c, i) => { const went = (c.at - was[i] + ROUND) % ROUND; for (const p of posts) if ((p - was[i] + ROUND) % ROUND < went) passed++; });
      was = road.cars.map(c => c.at); if (++n % 20 === 0) stated += road.cars.length * road.mean() / ROUND * 60;
    });
    const real = passed / posts.length / minutes, said = stated / (minutes * 60);
    assert.ok(Math.abs(real - said) < .5, `${count} cars: ${real.toFixed(2)} passed, the page says ${said.toFixed(2)}`);
  }
});
test("the jam rolls backwards while every car drives forwards", () => {
  const road = run(createRoad({count: 20}), 300); let moved = 0, was = null;
  run(road, 60, () => {
    // The middle of the jam: where cars are slow, as a direction round the ring.
    let x = 0, y = 0; for (const c of road.cars) { const k = Math.max(0, 5 - c.v), a = c.at / ROUND * 2 * Math.PI; x += k * Math.cos(a); y += k * Math.sin(a); assert.ok(c.v >= 0); }
    const at = Math.atan2(y, x); if (was !== null) moved += Math.atan2(Math.sin(at - was), Math.cos(at - was)); was = at;
  });
  assert.ok(moved < -1, `moved ${(moved / 2 / Math.PI * ROUND).toFixed(0)} m in a minute`);
});
test("a tap of the brakes fades with 14 cars and stays with 17", () => {
  const left = count => { const road = run(createRoad({count}), 60); road.tap(3); return spread(run(road, 900)); };
  assert.ok(left(14) < .5, `14 cars still differ by ${left(14).toFixed(1)} m/s`); assert.ok(left(17) > 5, `17 cars differ by only ${left(17).toFixed(1)} m/s`);
});
test("18 drivers who match the car ahead at 15 never jam", () => assert.ok(spread(run(createRoad({count: 18, watch: 15}), 1200)) < .5));
test("no two cars touch, at any setting, through braking and joining", () => {
  for (const watch of [5, 9, 25]) for (const count of [10, 18, 26]) {
    const road = createRoad({count, watch}); let least = Infinity, n = 0;
    run(road, 300, () => { if (++n % 600 === 0) road.tap(n / 600 % count); if (n === 2000) road.setCount(26); if (n === 4000) road.setCount(count); for (let i = 0; i < road.cars.length; i++) least = Math.min(least, road.gap(i) + 1.5); });
    assert.ok(least > 0 && least < ROUND, `${count} cars, ${watch}: ${least.toFixed(2)} m`); assert.equal(road.cars.length, count);
  }
});
