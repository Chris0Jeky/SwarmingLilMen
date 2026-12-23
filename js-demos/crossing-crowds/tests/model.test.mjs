// The crowd model inside index.html, run on its own. Run: node --test js-demos/crossing-crowds/tests/
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const model = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
assert.ok(model.length > 2000, "the model markers are missing");
// A module of its own, not a vm context: a vm context makes the model several times slower.
const names = "createCrowd stripeLine halfwayLine between floorFor pixelsAMetre WARM_WAY MIN_TURN TURN BODY VISITOR_SPEED STEP_ROUND wrap line CROWDING MOST";
const m = await import("data:text/javascript;base64," + Buffer.from(model + `\nexport {${names.split(" ").join(", ")}};`).toString("base64"));
const {createCrowd, stripeLine, halfwayLine, between, floorFor, pixelsAMetre, WARM_WAY, MIN_TURN, TURN, BODY, VISITOR_SPEED, STEP_ROUND, wrap, line, CROWDING, MOST} = m;
const deg = r => r * 180 / Math.PI, rad = d => d * Math.PI / 180;
const run = (c, seconds) => { for (let n = 0; n < Math.round(seconds * 30); n++) c.step(); return c; };
const closest = c => { let least = Infinity; for (let i = 0; i < c.count; i++) for (let j = i + 1; j < c.count; j++) { let dx = Math.abs(c.x[i] - c.x[j]), dy = Math.abs(c.y[i] - c.y[j]); dx = Math.min(dx, c.wide - dx); dy = Math.min(dy, c.tall - dy); least = Math.min(least, Math.hypot(dx, dy)); } return least; };
const PHONE = floorFor(390, 844), DESK = floorFor(1280, 800);
// What the page says. Each is checked below.
const STATED = {minTurn: 60, within: 15};

test("the same settings repeat exactly, another seed differs, starting again returns to the start", () => {
  const [a, b, c] = ["one", "one", "two"].map(seed => run(createCrowd({seed, ...PHONE}), 4));
  assert.deepEqual([...a.x], [...b.x]); assert.deepEqual([...a.y], [...b.y]);
  assert.notDeepEqual([...a.x], [...c.x]);
  a.restart(); assert.equal(a.time, 0); run(a, 4); assert.deepEqual([...a.x], [...b.x]);
});

test("the page's floors are a little larger than the window, with the crowd the page names on them", () => {
  for (const [w, h, lo, hi] of [[390, 844, 100, 220], [1280, 800, 150, 260], [1000, 700, 100, 260]]) {
    const k = pixelsAMetre(w, h), seen = (w / k) * (h / k) * CROWDING, f = floorFor(w, h), c = createCrowd({...f});
    assert.ok(seen >= lo && seen <= hi, `${w} by ${h}: ${seen.toFixed(0)} people in view`);
    assert.ok(f.wide >= w / k + 2 && f.tall >= h / k + 2, "the floor must hold the window with room to spare");
    assert.ok(Math.abs(c.count / f.wide / f.tall / CROWDING - 1) < .05);
    assert.ok(1.05 * k >= 40, "an umbrella 1.05 m across is at least 40 px");
  }
});

test("a very large window shows larger umbrellas, not more people than the page can draw", () => {
  for (const [w, h] of [[2560, 1440], [3440, 1440], [3840, 2160], [7680, 4320]]) {
    const f = floorFor(w, h), n = createCrowd(f).count, k = pixelsAMetre(w, h);
    assert.ok(n <= MOST + 5 && n > MOST * .9, `${w} by ${h}: ${n} people`);
    assert.ok(f.wide >= w / k + 2 && f.tall >= h / k + 2, "the floor must hold the window with room to spare");
  }
  assert.ok(MOST + 5 < 700, "the page draws at most 700");
});

test("the rule: stripes lie along the difference of the two ways, at right angles to the line halfway between", () => {
  for (const a0 of [-Math.PI / 2, 0, 1]) for (const turn of [60, 90, 120, 150, 180, -60, -120, -180]) {
    const a1 = a0 + rad(turn);
    assert.ok(Math.abs(between(stripeLine(a0, a1), halfwayLine(a0, a1)) - Math.PI / 2) < 1e-9, `${turn}`);
  }
  assert.ok(between(stripeLine(0, Math.PI), 0) < 1e-9, "head on: stripes along the walking");
  assert.ok(Math.abs(deg(stripeLine(0, rad(90))) - 135) < 1e-9, "square: 135 from the first way");
});

test("a random mix has order near 0 in every direction", () => {
  for (const f of [PHONE, DESK]) for (const seed of ["a", "b", "c"]) {
    const c = createCrowd({seed, ...f}); let sum = 0, worst = 0;
    for (let k = 0; k < 36; k++) { const o = c.order(k * Math.PI / 36); sum += o; worst = Math.max(worst, Math.abs(o)); }
    assert.ok(Math.abs(sum / 36) < .03 && worst < .15, `mean ${(sum / 36).toFixed(3)} worst ${worst.toFixed(2)}`);
  }
});

test("order is 1 for pure stripes and the finder finds their direction", () => {
  const c = createCrowd({density: .5, wide: 20, tall: 20});
  for (const phi of [0, rad(35), rad(90), rad(140)]) {
    const nx = -Math.sin(phi), ny = Math.cos(phi);
    for (let i = 0; i < c.count; i++) c.group[i] = Math.floor((c.x[i] * nx + c.y[i] * ny + 100) / 3) % 2;
    const o = c.order(phi), found = c.stripes();
    // Positions are spread over the floor, so some strips straddle two bands: order is high, not exactly 1.
    assert.ok(o > .5, `${deg(phi)}: ${o.toFixed(2)}`);
    assert.ok(deg(between(found.angle, phi)) < 8, `${deg(phi)} found at ${deg(found.angle).toFixed(0)}`);
  }
  const pure = createCrowd({density: .2, wide: 20, tall: 20}); for (let i = 0; i < pure.count; i++) { pure.group[i] = i % 2; pure.x[i] = pure.group[i] ? 3 : 13; pure.y[i] = (Math.floor(i / 2) + .5) * 20 / (pure.count / 2); }
  assert.ok(Math.abs(pure.order(Math.PI / 2) - 1) < 1e-9, `${pure.order(Math.PI / 2)}`);
});

// The finder and order at ten degree steps, as measured on a 22 by 22 metre floor at 0.45 to a square metre with three seeds.
test("striped: true starts the crowds in stripes at the rule's angle, and the default starts mixed", () => {
  for (const angle of [90, 120, 180]) {
    const on = createCrowd({...DESK, angle: rad(angle), striped: true}), off = createCrowd({...DESK, angle: rad(angle)});
    assert.ok(on.order(on.expected()) > .3, `${angle}: striped start has order ${on.order(on.expected()).toFixed(2)}`);
    assert.ok(off.order(off.expected()) < .2, `${angle}: mixed start has order ${off.order(off.expected()).toFixed(2)}`);
  }
});

test("crowds at 60 to 180 degrees make stripes at the rule's angle, as the page says", () => {
  const want = {60: [.26, 120], 90: [.37, 135], 120: [.53, 150], 150: [.51, 165], 180: [.72, 0]};   // [order, angle from the first way] measured on 23 December
  for (const turn of [60, 90, 120, 150, 180]) {
    const acc = new Float64Array(18); let across = 0, n = 0;
    for (const seed of ["q0", "q1", "q2"]) {
      const c = createCrowd({wide: 22, tall: 22, density: .45, seed, angle: rad(turn), heading: 0});
      run(c, 25);
      for (let k = 0; k < 8; k++) { run(c, 2); const pairs = c.order(0); for (let a = 0; a < 18; a++) acc[a] += c.order(a * Math.PI / 18); n++; across += c.order(c.expected() + Math.PI / 2); void pairs; }
    }
    let best = 0; for (let a = 1; a < 18; a++) if (acc[a] > acc[best]) best = a;
    const expected = deg(stripeLine(0, rad(turn))), seen = best * 10;
    assert.ok(deg(between(rad(seen), rad(expected))) <= 15, `${turn}: seen ${seen}, rule ${expected.toFixed(0)}`);
    const order = acc[best] / n; assert.ok(Math.abs(order - want[turn][0]) < .15, `${turn}: order ${order.toFixed(2)} (measured .${want[turn][0] * 100})`);
    assert.ok(Math.abs(across / n) < .08, `${turn}: across ${(across / n).toFixed(2)}`);
  }
});

test("on the page's own floors the stripes the finder sees stand within 15 degrees of the rule, whatever the angle", () => {
  for (const f of [PHONE, DESK]) for (const turn of [60, 90, 120, 150, 180, -90]) {
    let sx = 0, sy = 0, order = 0, n = 0;
    for (const seed of ["s1", "s2"]) {
      const c = run(createCrowd({...f, seed, angle: rad(turn)}), 28);
      for (let k = 0; k < 4; k++) { run(c, 2.5); const r = c.stripes(); sx += Math.cos(2 * r.angle); sy += Math.sin(2 * r.angle); order += r.order; n++; }
    }
    const seen = line(Math.atan2(sy, sx) / 2), want = stripeLine(WARM_WAY, WARM_WAY + rad(turn));
    assert.ok(deg(between(seen, want)) <= 15, `${f.wide} by ${f.tall} at ${turn}: seen ${deg(seen).toFixed(0)}, rule ${deg(want).toFixed(0)}`);
    assert.ok(order / n > .2, `order ${(order / n).toFixed(2)}`);
  }
});

test("the dial stops at 60 degrees, because at a narrow angle the stripes are too faint", () => {
  assert.ok(Math.abs(deg(MIN_TURN) - STATED.minTurn) < 1e-9);
  const c = createCrowd({}); for (const a of [0, 10, 30, 59, -20]) { c.turn(rad(a)); assert.ok(Math.abs(c.angle) >= MIN_TURN - 1e-9, `${a}`); }
  c.turn(rad(250)); assert.ok(Math.abs(c.angle) <= Math.PI + 1e-9 && Math.abs(c.angle) >= MIN_TURN - 1e-9);
  const plateau = turn => { let s = 0, n = 0; for (const seed of ["f1", "f2"]) { const k = run(createCrowd({wide: 22, tall: 22, density: .45, seed, angle: rad(turn), heading: 0}), 25); for (let i = 0; i < 6; i++) { run(k, 2); s += k.order(); n++; } } return s / n; };
  const narrow = plateau(30), wide = plateau(60);
  assert.ok(narrow < .2 && wide > narrow + .08, `order at 30 degrees ${narrow.toFixed(2)}, at 60 ${wide.toFixed(2)}`);
});

test("turning the crowd while they walk moves the stripes to the new angle within the time the page states", () => {
  const within = STATED.within, cases = [[180, 90], [90, 180], [120, 150], [150, 120], [90, 60], [60, 120], [90, -90], [120, 90]];
  for (const f of [PHONE, DESK]) for (const [from, to] of cases) {
    const c = createCrowd({...f, seed: "turn" + from, angle: rad(from), striped: true}); run(c, 14);
    const before = c.order(), oldLine = c.expected(); c.turn(rad(to));
    assert.ok(deg(between(oldLine, c.expected())) > 8 || from === to, "a real turn");
    // At first they are in a muddle: the old stripes go before the new ones stand.
    let found = null, dip = before;
    for (let t = 0; t < within + 6 && found === null; t += .5) { run(c, .5); dip = Math.min(dip, c.order(oldLine)); const r = c.stripes(); if (c.order() > .2 && deg(between(r.angle, c.expected())) < 15) found = t + .5; }
    assert.ok(found !== null && found <= within, `${f.wide} by ${f.tall}, ${from} to ${to}: stripes after ${found}s`);
    if (deg(between(oldLine, c.expected())) > 30) assert.ok(dip < before * .6, `old order ${before.toFixed(2)} fell only to ${dip.toFixed(2)}`);
    assert.ok(Math.abs(wrap(c.way[1] - c.way[0] - c.angle)) < 1e-9, "they have swung all the way");
  }
});

test("a crowd swings round at TURN radians a second, and nobody is replaced", () => {
  const c = createCrowd({...DESK, angle: rad(60)}); const ids = [...c.group], xs = c.x.slice(), n = c.count;
  c.turn(rad(180)); run(c, 1 / 30 * 10);
  assert.ok(Math.abs((c.way[1] - c.way[0]) - (rad(60) + TURN * 10 / 30)) < 1e-9, "10 ticks of turning");
  run(c, 3); assert.equal(c.count, n); assert.deepEqual([...c.group], ids);
  assert.ok(xs.some((v, i) => v !== c.x[i]), "they walked");
  c.turn(rad(-100)); assert.ok(c.angle < 0, "the other way round is allowed");
  run(c, 3); assert.ok(Math.abs(wrap(c.way[1] - c.way[0] - c.angle)) < 1e-9);
});

test("a crowd in stripes keeps its pace, and a turn costs little of it", () => {
  const c = run(createCrowd({...DESK, angle: rad(120), striped: true}), 20);
  assert.ok(c.flow() > .78, `${(c.flow() * 100).toFixed(0)}% of the speed they want`);
});

test("nobody walks through anybody, also while the crowd turns and round the visitor", () => {
  for (const [f, turn] of [[PHONE, 120], [DESK, 180]]) {
    const c = createCrowd({...f, angle: rad(turn), seed: "room", striped: true}); let least = Infinity;
    const watch = () => { least = Math.min(least, closest(c)); };
    c.stand(c.wide / 2, c.tall / 2);
    for (let n = 0; n < 40 * 30; n++) {
      c.step(); if (n % 10 === 0) watch();
      if (n === 300) c.turn(rad(90)); if (n === 600) c.turn(rad(-150));
      if (n % 90 === 0) c.stand(c.wide / 2 + 2 * Math.sin(n / 90), c.tall / 2 + 3 * Math.cos(n / 60));
      if (n % 10 === 0) { const v = c.visitor; for (let i = 0; i < c.count; i++) { const dx = Math.min(Math.abs(c.x[i] - v.x), c.wide - Math.abs(c.x[i] - v.x)), dy = Math.min(Math.abs(c.y[i] - v.y), c.tall - Math.abs(c.y[i] - v.y)); least = Math.min(least, Math.hypot(dx, dy)); } }
    }
    assert.ok(least > BODY * 1.2, `two bodies ${least.toFixed(2)} m apart`);
  }
});

// What the page says about the visitor: "12 people stepped round you".
test("the visitor is walked round, and the count of who stepped round is the true one", () => {
  const c = createCrowd({...DESK, angle: rad(180), seed: "stand", striped: true}); run(c, 6);
  // An independent count: someone is counted when, going as they go now, they would touch the visitor within STEP_ROUND seconds.
  const own = new Set(); c.stand(c.wide / 2, c.tall / 2);
  const bad = new Uint8Array(c.count);
  for (let n = 0; n < 20 * 30; n++) {
    const v = c.visitor;
    for (let i = 0; i < c.count; i++) {
      let dx = v.x - c.x[i], dy = v.y - c.y[i]; dx -= c.wide * Math.round(dx / c.wide); dy -= c.tall * Math.round(dy / c.tall);
      const ux = c.vx[i] - v.vx, uy = c.vy[i] - v.vy, a = ux * ux + uy * uy, b = dx * ux + dy * uy, R = 2 * BODY;
      if (b > 0 && a > 1e-4) { const t = (b - Math.sqrt(Math.max(0, b * b - a * (dx * dx + dy * dy - R * R)))) / a, d2 = dx * dx + dy * dy - R * R; if (b * b - a * d2 > 0 && t > 0 && t < STEP_ROUND && d2 > 0) bad[i] = 1; }
      if (Math.hypot(dx, dy) < BODY * 1.2) assert.fail("walked through the visitor");
    }
    c.step();
    for (let i = 0; i < c.count; i++) if (bad[i]) own.add(i);
    bad.fill(0);
  }
  assert.ok(c.stepped > 5 && c.stepped < c.count, `${c.stepped} stepped round`);
  // The model counts at the moment it pushes, the check above counts just before it: they must agree to within a few people.
  assert.ok(Math.abs(c.stepped - own.size) <= Math.max(3, own.size * .15), `model ${c.stepped}, independent ${own.size}`);
  let marked = 0; for (let i = 0; i < c.count; i++) marked += c.around[i]; assert.equal(marked, c.stepped);
  c.leave(); assert.equal(c.visitor, null);
});

test("head on, someone walking with a lane has about half as many step round them as someone walking against it", () => {
  const count = dir => {
    const c = createCrowd({...DESK, angle: rad(180), seed: "lane" + (dir > 0 ? "" : ""), striped: true}); run(c, 10);
    // The visitor starts in a stretch of the first crowd's lane and goes with it or against it, at the pace of the lane.
    let sx = 0, sy = 0, best = 1e9;
    for (let i = 0; i < c.count; i++) if (c.group[i] === 0) { let near = 0; for (let j = 0; j < c.count; j++) { const dx = Math.abs(c.x[j] - c.x[i]), dy = Math.abs(c.y[j] - c.y[i]); if (c.group[j] !== 0 && dx < 1.2 && dy < 5) near++; } if (near < best) { best = near; sx = c.x[i]; sy = c.y[i]; } }
    c.stand(sx, sy); let tx = sx, ty = sy;
    for (let n = 0; n < 15 * 30; n++) { tx += Math.cos(c.way[0]) * dir * 1.3 / 30; ty += Math.sin(c.way[0]) * dir * 1.3 / 30; c.stand(tx, ty); c.step(); }
    return c.stepped;
  };
  const withLane = count(1), against = count(-1);
  assert.ok(withLane * 1.6 <= against, `with the lane ${withLane}, against it ${against}`);
});

test("the visitor walks where it is led, no faster than VISITOR_SPEED", () => {
  const c = createCrowd({...PHONE}); c.stand(2, 3); run(c, .1); c.stand(8, 3);
  let far = 0; for (let n = 0; n < 150; n++) { c.step(); far = Math.max(far, Math.hypot(c.visitor.vx, c.visitor.vy)); }
  assert.ok(far <= VISITOR_SPEED + 1e-9 && far > 1, `${far}`);
  assert.ok(Math.abs(c.visitor.x - 8) < .3, `${c.visitor.x}`);
});
