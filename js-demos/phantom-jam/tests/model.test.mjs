// The road model inside index.html, run on its own. Run: node --test js-demos/phantom-jam/tests/model.test.mjs
// Each number the page states has a test here. PHANTOM_HTML points the tests at another copy of the page (used to check that they fail when the model is broken).
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const html = readFileSync(process.env.PHANTOM_HTML || new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 2000, "the model markers are missing");
const box = {}; vm.runInNewContext(model + "\nthis.createRoad = createRoad; this.createWatch = createWatch; this.describe = describe; this.ROUND = ROUND; this.TICK = TICK; this.HOLD = HOLD; this.SHOWN = SHOWN; this.CAR = CAR;", box);
const {createRoad, createWatch, describe, ROUND, TICK, HOLD, SHOWN} = box;
const run = (road, seconds, each) => { for (let n = 0; n < seconds * 20; n++) { road.step(); each?.(); } return road; };
const spread = road => { const v = road.cars.map(c => c.v); return Math.max(...v) - Math.min(...v); };
const through = road => { let sum = 0, n = 0; run(road, 120, () => { sum += road.cars.length * road.mean() / ROUND * 60; n++; }); return sum / n; };
const kmh = v => Math.round(v * 3.6);
/** The road the page opens on: 20 cars after 15 minutes, with a watch that has seen all of it. */
const opening = (seed = "ring road") => { const road = createRoad({seed}), watch = createWatch(road); run(road, 900, () => watch.tick()); watch.events.length = 0; return {road, watch}; };
/** Takes car i at `cap` km/h and runs on. Gives the first event of the given type, with how many seconds after taking it came. */
function drive(scene, i, cap, type, seconds = 400) {
  const {road, watch} = scene, start = road.time; road.take(i, cap / 3.6); let found = null;
  for (let n = 0; n < seconds * 20 && !found; n++) { road.step(); watch.tick(); found = watch.events.find(e => e.type === type) || null; }
  return found && {event: found, after: road.time - start};
}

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
test("emergency braking uses the real clearance, even across the ring seam", () => {
  for (const at of [0, ROUND - 2]) {
    const road = createRoad({count: 2}), [car, lead] = road.cars;
    car.at = at; car.v = 4; lead.at = (at + 5.5) % ROUND; lead.v = 0;
    assert.equal(road.gap(0), -.5); // inside the driver's preferred stopping space
    road.step();
    // At 4 m/s closing speed, 0.4 m remains after the buffer; the 1.2 brake factor gives -24 m/s².
    assert.ok(Math.abs(car.a + 24) < 1e-12, `acceleration ${car.a}`);
  }
});
test("no two cars touch, at any setting, through braking and joining", () => {
  for (const watch of [5, 9, 25]) for (const count of [10, 18, 26]) {
    const road = createRoad({count, watch}); let least = Infinity, n = 0;
    run(road, 300, () => { if (++n % 600 === 0) road.tap(n / 600 % count); if (n === 2000) road.setCount(26); if (n === 4000) road.setCount(count); for (let i = 0; i < road.cars.length; i++) least = Math.min(least, road.gap(i) + 1.5); });
    assert.ok(least > 0 && least < ROUND, `${count} cars, ${watch}: ${least.toFixed(2)} m`); assert.equal(road.cars.length, count);
  }
});

// ---- your car --------------------------------------------------------------------------------------------------------------

test("the page opens on a jam of the kind the brief describes: 20 cars, 23 km/h on average, 29 a minute, red lights lit", () => {
  const {road} = opening(); const mean = kmh(road.mean()), flow = through(road);
  assert.equal(road.cars.length, 20); assert.equal(mean, 23, `${mean} km/h`); assert.ok(Math.abs(flow - 29.2) < .1, `${flow.toFixed(2)} a minute`);
  assert.ok(spread(road) > 5);
  let lit = 0, n = 0; run(road, 60, () => { lit += road.knot(); n++; }); assert.ok(lit / n >= 3 && lit / n <= 9, `${(lit / n).toFixed(1)} brake lights on average`);
});
test("a brake light means braking: slowing down, or crawling close behind the car in front, and none is lit once the road is calm", () => {
  const {road, watch} = opening(); let seenLit = 0;
  run(road, 120, () => { watch.tick(); road.cars.forEach((c, i) => { if (road.braking(i)) { seenLit++; assert.ok(c.a < -.45 || (c.v < 2.5 && road.gap(i) < 3), `car ${i}: a ${c.a.toFixed(2)}, v ${c.v.toFixed(1)}`); } else assert.ok(!(c.a < -.45), `car ${i} brakes with its light out`); }); });
  assert.ok(seenLit > 100);
  const calm = drive({road, watch}, 0, 22, "clear"); assert.ok(calm);
  run(road, 40, () => { watch.tick(); assert.equal(road.knot(), 0); });
});
test("your car never goes above your top speed, and eases down to it instead of stopping short", () => {
  const road = run(createRoad({count: 17}), 300);   // free flowing: every car at about 33 km/h
  const mine = road.cars[4]; assert.ok(mine.v * 3.6 > 30); road.take(4, 8 / 3.6); const start = road.time; let hardest = 0, reached = null;
  run(road, 40, () => { hardest = Math.min(hardest, mine.a); if (reached === null && mine.v <= 8 / 3.6 + 1e-9) reached = road.time - start; if (reached !== null) assert.ok(mine.v <= 8 / 3.6 + 1e-9, `${(mine.v * 3.6).toFixed(2)} km/h`); });
  assert.ok(reached !== null && reached > 3.5 && reached < 8, `it took ${reached} s to come down to 8 km/h`);
  assert.ok(hardest >= -1.5 - 1e-9, `braked at ${hardest.toFixed(2)} m/s²`);
  // Raising the top speed again lets it accelerate back, never beyond the new limit.
  road.setCap(20 / 3.6); let top = 0; run(road, 20, () => { top = Math.max(top, mine.v); }); assert.ok(top <= 20 / 3.6 + 1e-9 && top > 19 / 3.6, `${(top * 3.6).toFixed(2)} km/h`);
});
test("a top speed that is never reached changes nothing: your car drives like the rest", () => {
  const [a, b] = [Infinity, 36 / 3.6].map(cap => { const {road} = opening(); if (cap < Infinity) road.take(3, cap); return run(road, 120).cars.map(c => c.at + "," + c.v); });
  assert.deepEqual(b, a);
});
test("the jam the page opens on is the same one every visit, and your top speed changes it the same way every time", () => {
  const [a, b] = [0, 1].map(() => { const s = opening(); drive(s, 2, 23, "clear"); return s.road.cars.map(c => c.at + "," + c.v); });
  assert.deepEqual(a, b);
});

test("the numbers from the brief: the jam, and what each top speed does to it (20 cars, 15 minutes, seed ring road)", () => {
  const jam = opening().road, jamFlow = through(jam);
  assert.ok(Math.abs(jam.mean() * 3.6 - 22.8) < .15 && Math.abs(jamFlow - 29.2) < .15, `${(jam.mean() * 3.6).toFixed(1)} km/h, ${jamFlow.toFixed(1)} a minute`);
  // [top speed, flow a minute, seconds until calm]
  for (const [cap, flow, calm] of [[24, 30.8, 90], [22, 28.2, 79], [18, 23.1, 68], [10, 12.8, 36]]) {
    const road = opening().road; road.take(0, cap / 3.6); let t = 0, since = null;
    run(road, 600, () => { t += .05; if (spread(road) < 1.5) since ??= t; else since = null; });
    assert.ok(spread(road) < 1.5, `${cap}: still differs by ${spread(road).toFixed(1)}`);
    const got = through(road); assert.ok(Math.abs(got - flow) < .2, `${cap}: ${got.toFixed(2)} a minute, the brief measured ${flow}`);
    assert.ok(Math.abs(since - calm) < 25, `${cap}: calm after ${since.toFixed(0)} s, the brief measured about ${calm}`);
  }
});
test("the top speed that clears the jam: 24 clears it and lets more cars through, 26 does not, a low one clears it and lets fewer through", () => {
  const jam = through(opening().road);
  const fast = opening(), got = drive(fast, 0, 24, "clear"); assert.ok(got, "24 km/h never cleared the jam");
  assert.ok(got.after < 30 * SHOWN, `24 cleared it after ${got.after.toFixed(0)} s on the road, ${(got.after / SHOWN).toFixed(0)} s as shown`);
  assert.ok(through(fast.road) > jam + 1, `${through(fast.road).toFixed(1)} against ${jam.toFixed(1)}`);
  for (const cap of [26, 30, 36]) { const s = opening(); assert.equal(drive(s, 0, cap, "clear", 900), null, `${cap} km/h cleared it`); assert.ok(spread(s.road) > 5); assert.ok(s.road.knot() >= 3); }
  for (const cap of [8, 10, 18, 22]) { const s = opening(), g = drive(s, 0, cap, "clear"); assert.ok(g, `${cap} km/h never cleared it`); assert.ok(through(s.road) < jam - 0.5, `${cap}: ${through(s.road).toFixed(1)} against ${jam.toFixed(1)}`); }
});
test("22 km/h clears the jam from any car you take, within half a minute as shown", () => {
  for (let i = 0; i < 20; i++) { const got = drive(opening(), i, 22, "clear"); assert.ok(got && got.after < 30 * SHOWN, `car ${i}: ${got ? got.after.toFixed(0) : "never"} s`); }
});
test("with 26 km/h the jam stays whichever car you take", () => {
  for (let i = 0; i < 20; i++) { const s = opening(); assert.equal(drive(s, i, 26, "clear", 500), null, `car ${i}`); }
});
test("after you let go the jam comes back by itself, every time", () => {
  for (const [i, cap] of [[0, 24], [0, 8], [5, 12], [9, 18], [14, 22]]) {
    const s = opening(); assert.ok(drive(s, i, cap, "clear"), `${cap} never cleared`); s.watch.events.length = 0; s.road.release();
    let back = null, start = s.road.time; for (let n = 0; n < 600 * 20 && !back; n++) { s.road.step(); s.watch.tick(); back = s.watch.events.find(e => e.type === "back") || null; }
    assert.ok(back && back.released && s.road.time - start < 45, `car ${i}, ${cap}: back after ${(s.road.time - start).toFixed(0)} s`);
    run(s.road, 600 - (s.road.time - start), () => s.watch.tick()); assert.ok(spread(s.road) > 5 && s.road.knot() >= 3, `ten minutes after: ${spread(s.road).toFixed(1)} m/s apart`);
    assert.equal(s.road.mine, null);
  }
});
test("raise the top speed after clearing and the jam comes back with you still driving", () => {
  const s = opening(); assert.ok(drive(s, 0, 22, "clear")); s.watch.events.length = 0; s.road.setCap(34 / 3.6);
  let back = null; for (let n = 0; n < 600 * 20 && !back; n++) { s.road.step(); s.watch.tick(); back = s.watch.events.find(e => e.type === "back") || null; }
  assert.ok(back && !back.released && describe(back).join(" ").includes("Hold steady, or go a little slower."));
});

test("no two cars touch with any top speed that changes while you drive, through taking, letting go and cars joining", () => {
  let n = 0; const next = (() => { let a = 12345; return () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648; })();
  for (const seed of ["ring road", "x", "y"]) {
    const {road, watch} = opening(seed); let least = Infinity, change = 0, was = [];
    for (let k = 0; k < 20 * 900; k++) {
      if (k === change) { change = k + 20 + Math.floor(next() * 400); const r = next(); if (r < .08) road.release(); else if (r < .2 || !road.mine) road.take(Math.floor(next() * road.cars.length), (8 + next() * 28) / 3.6); else road.setCap((8 + Math.round(next() * 28)) / 3.6); }
      if (k === 6000) road.setCount(24); if (k === 9000) road.setCount(19);
      road.step(); watch.tick(); n++;
      for (let i = 0; i < road.cars.length; i++) least = Math.min(least, road.gap(i) + 1.5);
      road.cars.forEach((c, j) => { assert.ok(c.v >= 0 && c.v <= 9.76, `speed ${c.v}`); if (c.id === was[j]?.id) assert.ok(c.v <= Math.max(c.cap, was[j].v) + 1e-9, `car ${c.id} speeds up past its top speed`); });
      was = road.cars.map(c => ({id: c.id, v: c.v}));
    }
    assert.ok(least > 0, `${seed}: ${least.toFixed(2)} m between bumpers`);
  }
});
test("the car you drive is never the one taken out when cars leave the road", () => {
  const road = run(createRoad({count: 20}), 600); let tight = 0; for (let i = 1; i < 20; i++) if (road.gap(i) < road.gap(tight)) tight = i;
  const car = road.cars[tight]; road.take(tight, 20 / 3.6); road.setCount(15); assert.ok(road.cars.includes(car) && road.mine === car && road.cars.length === 15);
});

// ---- what the page tells you -------------------------------------------------------------------------------------------------

test("the watch calls a jam gone only when every car is within 1.5 m/s of every other, with no brake light lit, for 12 seconds", () => {
  const {road, watch} = opening(); const log = []; road.take(0, 24 / 3.6); let event = null;
  for (let n = 0; n < 400 * 20 && !event; n++) { road.step(); watch.tick(); log.push([spread(road), road.knot()]); event = watch.events.find(e => e.type === "clear") || null; }
  assert.ok(event); const last = log.length - 1, held = HOLD * 20;
  for (let k = last - held + 1; k <= last; k++) assert.ok(log[k][0] < 1.5 && log[k][1] === 0, `tick ${k}: spread ${log[k][0].toFixed(2)}, ${log[k][1]} lights`);
  assert.ok(log[last - held][0] >= 1.5 || log[last - held][1] > 0, "it was already calm before the twelve seconds");
});
test("the watch needs the spread of speeds below 1.5 m/s even when no brake light is lit", () => {
  const run = spread => {
    const road = {cars: {length: 20}, mine: {cap: 7}, time: 0, knot: () => 0, mean: () => 6, spread: () => spread}, watch = createWatch(road);
    for (let n = 0; n < 60 * 20; n++) { road.time += TICK; watch.tick(); }
    return watch.events.filter(e => e.type === "clear").length;
  };
  assert.equal(run(1.4), 1); assert.equal(run(1.6), 0); assert.equal(run(4), 0);
});
test("every number the page states about a cleared jam is what the road measured", () => {
  for (const [i, cap] of [[0, 24], [6, 22], [2, 18], [11, 10]]) {
    // The road is recorded here, apart from the watch, tick by tick.
    const road = createRoad({seed: "ring road"}), watch = createWatch(road), means = [], knots = [];
    const tick = () => { road.step(); watch.tick(); means.push(road.mean()); knots.push(road.knot()); };
    for (let n = 0; n < 900 * 20; n++) tick();
    watch.events.length = 0; road.take(i, cap / 3.6); const taken = means.length;
    let event = null; for (let n = 0; n < 400 * 20 && !event; n++) { tick(); event = watch.events.find(e => e.type === "clear") || null; }
    assert.ok(event, `${cap} km/h: no verdict`);
    // Before: the average speed over the minute before you took the car (the first step after it included), counting only the moments the road was jammed.
    const minute = means.slice(taken - 1199, taken + 1), jammed = knots.slice(taken - 1199, taken + 1); let sum = 0, n = 0; minute.forEach((m, k) => { if (jammed[k] >= 3) { sum += m; n++; } });
    const before = sum / n, now = means.slice(-100).reduce((a, b) => a + b, 0) / 100;   // now: the last five seconds
    assert.ok(Math.abs(event.mean - now) < 1e-9, `after: ${event.mean} against ${now}`); assert.ok(Math.abs(event.before.mean - before) < 1e-9, `before: ${event.before.mean} against ${before}`);
    assert.equal(event.cap, cap / 3.6); assert.ok(Math.abs(event.flow - 20 * now / ROUND * 60) < 1e-9 && Math.abs(event.before.flow - 20 * before / ROUND * 60) < 1e-9);
    const text = describe(event).join(" "), flow = Math.round(20 * now / ROUND * 60), flowBefore = Math.round(20 * before / ROUND * 60);
    if (flow < flowBefore - 1) assert.equal(text, `The jam is gone, but fewer cars get through. ${flow} cars a minute, before ${flowBefore}. You drive ${cap} km/h. Try a little faster.`);
    else {
      assert.ok(text.startsWith(`The jam is gone. You did that, one car, at ${cap} km/h. ${flow} cars a minute get through, before ${flowBefore}. It took `), text);
      assert.ok(text.endsWith(flow < flowBefore ? " on the road. Try a little faster." : ` on the road. Everyone now averages ${kmh(now)} km/h. Before, they averaged ${kmh(before)}.`), text);
    }
  }
});
test("the words for a top speed of 24 and of 10, as the page will show them", () => {
  const fast = drive(opening(), 0, 24, "clear").event, slow = drive(opening(), 0, 10, "clear").event;
  assert.equal(describe(fast)[0], "The jam is gone. You did that, one car, at 24 km/h.");
  assert.match(describe(fast)[1], /^31 cars a minute get through, before 29\. It took \d+ (seconds|minutes? \d+ seconds) on the road\.$/);
  assert.equal(describe(fast)[2], "Everyone now averages 24 km/h. Before, they averaged 23.");
  assert.deepEqual([...describe(slow)], ["The jam is gone, but fewer cars get through.", "13 cars a minute, before 29. You drive 10 km/h.", "Try a little faster."]);
});
test("a flow one car a minute lower than before still reads as a win, two lower does not", () => {
  const e = (flow, before) => ({type: "clear", cap: 22 / 3.6, mean: 6, flow, before: {flow: before, mean: 6.3}, took: 80});
  assert.equal(describe(e(28.2, 29.2))[0], "The jam is gone. You did that, one car, at 22 km/h.");
  assert.equal(describe(e(28.2, 29.2))[2], "Try a little faster.");
  assert.equal(describe(e(28.4, 29.6))[0], "The jam is gone, but fewer cars get through.");   // 28 against 30: two apart, not a win
});
test("the page says the jam is still there when 150 seconds at a top speed change nothing", () => {
  const s = opening(), got = drive(s, 0, 26, "stuck"); assert.ok(got && got.after > 149 && got.after < 152, `${got && got.after}`);
  assert.deepEqual([...describe(got.event)], ["The jam is still there at 26.", "Try a little slower."]);
  const w = opening(), early = drive(w, 0, 22, "stuck", 140); assert.equal(early, null);
});
test("letting go and taking a car again before the jam is back is not another win", () => {
  const s = opening(); assert.ok(drive(s, 0, 22, "clear")); s.watch.events.length = 0; s.road.release(); run(s.road, .3, () => s.watch.tick());
  assert.equal(drive(s, 0, 22, "clear", 60), null); assert.deepEqual([...s.watch.events].map(e => e.type), ["calm"]);
});
test("the best result of the visit is the most cars through a minute with no jam", () => {
  const s = opening(); const flows = [];
  for (const cap of [22, 23, 18]) {
    const first = !s.road.mine; if (first) s.road.take(0, cap / 3.6); else s.road.setCap(cap / 3.6);
    let e = null; for (let n = 0; n < 400 * 20 && !e; n++) { s.road.step(); s.watch.tick(); e = s.watch.events.splice(0).find(x => x.type === "clear" || x.type === "calm") || null; }
    assert.ok(e, `${cap} never cleared`); flows.push(e);
  }
  assert.deepEqual(flows.slice(0, 2).map(e => e.type), ["clear", "calm"], "a jam that has gone cannot go again");
  assert.equal(describe(flows[1])[0], "Still no jam at 23 km/h."); assert.equal(describe(flows[1])[2], "Your best so far."); assert.equal(describe({...flows[1], best: false})[2], "Try a little faster.");
  assert.deepEqual(flows.map(e => e.best), [true, true, false]); assert.ok(flows[1].flow > flows[0].flow && flows[2].flow < flows[0].flow);
  assert.equal(s.watch.best.cap, 23 / 3.6); assert.equal(Math.round(s.watch.best.flow), Math.round(flows[1].flow));
});
test("the sheet's own claims: twenty cars, shown four times faster than life, cleared in about half a minute", () => {
  assert.equal(createRoad().cars.length, 20); assert.equal(SHOWN, 4);
  const sheet = html.slice(html.indexOf('<dialog id="sheet"'), html.indexOf("</dialog>"));
  assert.match(sheet, /twenty/i); assert.match(sheet, /four times faster than life/); assert.match(sheet, /about half a minute/);
  assert.match(sheet, /computer/); assert.match(sheet, /10\.1103\/PhysRevE\.51\.1035/); assert.match(sheet, /10\.1088\/1367-2630\/10\/3\/033001/); assert.match(sheet, /10\.1016\/j\.trc\.2018\.02\.005/);
  const words = sheet.slice(sheet.indexOf("<h2"), sheet.indexOf("<h3>Sources")).replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 120 && words <= 205, `${words} words`);
});
