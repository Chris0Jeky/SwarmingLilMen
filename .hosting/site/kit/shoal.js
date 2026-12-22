// A shoal in open water, and a dolphin going round it. The closer it comes the tighter they stand.
// A sketch for a card: the demo it stands for has the real rules. A hand is the dolphin.
import {plate, within, mix, rgba, seeded} from "./clock.js";
const {sin, cos, hypot, min, max, PI, atan2, abs} = Math;
const TALL = 15.5;

export function createShoal({count = 900, seed = "sardine"} = {}) {
  const make = () => new Float32Array(count), x = make(), y = make(), z = make(), vx = make(), vy = make(), vz = make();
  let rnd;
  const sim = {
    count, x, y, z, vx, vy, vz, fright: .2, time: 0, tail: [], dolphin: {x: 9, y: 0, z: 0, a: 0, vx: 0, vy: 1}, hand: null,
    reset() {
      rnd = seeded(seed); sim.time = 0; sim.fright = .2; sim.tail.length = 0;
      for (let i = 0; i < count; i++) { const a = rnd() * 2 * PI, r = 2 + rnd() * 5; x[i] = cos(a) * r; z[i] = sin(a) * r; y[i] = (rnd() - .5) * 5; vx[i] = -sin(a) * 4; vz[i] = cos(a) * 4; vy[i] = 0; }
    },
    step(dt) {
      sim.time += dt; const d = sim.dolphin, h = sim.hand;
      // Left alone it circles, close for a while and then further out.
      const near = .5 + .5 * sin(sim.time * .42), r = 9.6 - near * 3.4; d.a += dt * (1.35 - near * .1);
      const tx = h ? h.x : cos(d.a) * r, ty = h ? h.y : sin(d.a) * r * .42, k = min(1, dt * 5), ox = d.x, oy = d.y;
      d.x += (tx - d.x) * k; d.y += (ty - d.y) * k; d.z = h ? 0 : -sin(d.a) * r * .8; d.vx += ((d.x - ox) / dt - d.vx) * k * 1.4; d.vy += ((d.y - oy) / dt - d.vy) * k * 1.4;
      const close = max(0, min(1, (9.4 - hypot(d.x, d.y * 1.6, d.z)) / 3)); sim.fright += (close - sim.fright) * dt * (close > sim.fright ? 1.6 : .5);
      const f = sim.fright, room = 7.4 - 3.9 * f, hole = 2.4 * (1 - f), space = 1.15 - .62 * f, pace = 4.4 + 3.4 * f;
      for (let i = 0; i < count; i++) {
        const q = hypot(x[i], z[i]) + .01, out = hypot(x[i], y[i] * 1.5, z[i]) + .01; let ax = 0, ay = 0, az = 0;
        const pull = out > room ? (out - room) * 9 : 0; ax -= x[i] / out * pull; ay -= y[i] / out * pull * 1.6; az -= z[i] / out * pull;
        if (q < hole) { ax += x[i] / q * 14; az += z[i] / q * 14; }
        ax += (-z[i] / q * pace - vx[i]) * 1.5 - x[i] / q * pace * pace / q * .8; az += (x[i] / q * pace - vz[i]) * 1.5 - z[i] / q * pace * pace / q * .8; ay -= vy[i] * 1.2 + y[i] * .6;
        // A few others, new ones each time: keep clear of any that turn out to be beside you.
        for (let n = 0; n < 7; n++) { const j = (rnd() * count) | 0, ex = x[i] - x[j], ey = y[i] - y[j], ez = z[i] - z[j], dd = ex * ex + ey * ey + ez * ez; if (dd > space * space || !dd) continue; const w = 26 * (space - dd ** .5) / dd ** .5; ax += ex * w; ay += ey * w; az += ez * w; }
        const ex = x[i] - d.x, ey = y[i] - d.y, ez = z[i] - d.z, e = hypot(ex, ey, ez) + .01; if (e < 3.6) { const w = (3.6 - e) * 34 / e; ax += ex * w; ay += ey * w; az += ez * w; }
        ax += (rnd() - .5) * 26; ay += (rnd() - .5) * 20; az += (rnd() - .5) * 26;
        vx[i] += ax * dt; vy[i] += ay * dt; vz[i] += az * dt; const s = hypot(vx[i], vy[i], vz[i]) + .01, want = min(pace * 1.7, max(pace * .7, s)) / s; vx[i] *= want; vy[i] *= want; vz[i] *= want;
      }
      for (let i = 0; i < count; i++) { x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt; }
    }
  };
  sim.reset();
  return sim;
}

export function shoal(canvas, options = {}) {
  const sim = createShoal(options); let warmed = false;
  return plate(canvas, (g, {w, h, t, dt, hand, pigment}) => {
    if (!warmed) { sim.hand = null; for (let i = 0; i < 260; i++) sim.step(1 / 30); warmed = true; }
    const u = min(h / TALL, w / 17), cx = w / 2, cy = h * .54, q = within(hand, u); sim.hand = q ? {x: q.x - cx / u, y: q.y - cy / u} : null; if (dt) sim.step(min(dt, .04));
    // Light from above, deep water below, and shafts that lean away from the sun.
    const [low, mid, top] = pigment.sky, water = g.createLinearGradient(0, 0, 0, h); water.addColorStop(0, rgba(mix(top, low, .55))); water.addColorStop(.3, rgba(mix(mid, pigment.paper, .32))); water.addColorStop(.72, rgba(pigment.paper)); water.addColorStop(1, rgba(pigment.ground)); g.fillStyle = water; g.fillRect(0, 0, w, h);
    const sx = w * .64, glow = g.createRadialGradient(sx, -h * .05, 0, sx, -h * .05, h * .75); glow.addColorStop(0, rgba(low, .95)); glow.addColorStop(.25, rgba(low, .4)); glow.addColorStop(1, rgba(low, 0)); g.fillStyle = glow; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 9; i++) { const a = -1.05 + i * .25 + sin(t * .13 + i * 2.1) * .06, l = h * 1.5, s = .02 + .02 * sin(i * 3.3 + 1), fade = g.createLinearGradient(sx, 0, sx + sin(a) * l, cos(a) * l), k = .055 + .045 * sin(t * .4 + i * 1.7); fade.addColorStop(0, rgba(low, k * 2.2)); fade.addColorStop(1, rgba(low, 0)); g.fillStyle = fade; g.beginPath(); g.moveTo(sx, -h * .1); g.lineTo(sx + sin(a - s) * l, cos(a - s) * l); g.lineTo(sx + sin(a + s) * l, cos(a + s) * l); g.fill(); }
    g.globalCompositeOperation = "source-over";
    const {x, y, z, vx, vy, vz, count} = sim, px = i => cx + (x[i] * .96) * u, py = i => cy + (y[i] - z[i] * .34) * u;
    // Back to front in four layers. A flank square to us is bright; one end-on is dark.
    const layer = (from, to, k) => {
      for (const lit of [0, 1]) { g.beginPath(); for (let i = 0; i < count; i++) { if (z[i] < from || z[i] >= to) continue; const s = hypot(vx[i], vy[i], vz[i]), flash = abs(sin(atan2(vz[i], vx[i]) * 1.5 + i * .37)) > .52 ? 1 : 0; if (flash !== lit) continue; const l = (.25 + .05 * k) * u / s, dx = vx[i] * l, dy = (vy[i] - vz[i] * .34) * l; const X = px(i), Y = py(i), n = .24 + .02 * k; g.moveTo(X - dx, Y - dy); g.quadraticCurveTo(X + dx * .3 - dy * n * 2, Y + dy * .3 + dx * n * 2, X + dx, Y + dy); g.quadraticCurveTo(X + dx * .3 + dy * n * 2, Y + dy * .3 - dx * n * 2, X - dx, Y - dy); }
        g.fillStyle = lit ? rgba(mix(mid, pigment.ink, .55 + .13 * k), .6 + .12 * k) : rgba(mix(pigment.paper, mid, .42 - .09 * k), .75); g.fill(); }
    };
    const d = sim.dolphin, swim = () => dolphin(g, cx + d.x * .96 * u, cy + (d.y - d.z * .34) * u, atan2(d.vy, d.vx), (3 + d.z * .07) * u, t, pigment, d.vx < 0);
    // Further away is a smaller z here, and drawn first.
    layer(-99, -3, 0); if (d.z < -3) swim(); layer(-3, 0, 1); layer(0, 3, 2); if (d.z >= -3 && d.z < 3) swim(); layer(3, 99, 3); if (d.z >= 3) swim();
  });
}

function dolphin(g, x, y, a, l, t, pigment, left) {
  g.save(); g.translate(x, y); g.rotate(a); if (left) g.scale(1, -1); g.scale(l / 2, l / 2); const b = sin(t * 7) * .07;
  g.fillStyle = rgba(mix(pigment.paper, pigment.sky[1], .12)); g.beginPath(); g.moveTo(1, .03); g.quadraticCurveTo(.82, -.02, .74, -.09); g.bezierCurveTo(.4, -.28, 0, -.24, -.3, -.13); g.quadraticCurveTo(-.6, -.05, -.84, b - .02); g.lineTo(-1.04, b - .17); g.quadraticCurveTo(-.95, b, -1.04, b + .16); g.lineTo(-.84, b + .04); g.quadraticCurveTo(-.3, .15, .2, .17); g.bezierCurveTo(.5, .17, .72, .1, .8, .06); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(.1, -.22); g.quadraticCurveTo(-.06, -.44, -.2, -.44); g.quadraticCurveTo(-.12, -.3, -.16, -.17); g.fill(); g.beginPath(); g.moveTo(.42, .12); g.quadraticCurveTo(.26, .36, .1, .38); g.quadraticCurveTo(.2, .24, .22, .14); g.fill();
  g.fillStyle = rgba(mix(pigment.ink, pigment.sky[1], .25), .9); g.beginPath(); g.moveTo(.78, .05); g.quadraticCurveTo(.3, .02, -.4, .07); g.quadraticCurveTo(0, .17, .3, .165); g.quadraticCurveTo(.62, .14, .78, .05); g.fill(); g.restore();
}

// Behind the chapter: scraps sinking through deep water, pushed aside by a hand.
export function snow(canvas, {crowd = 130, seed = "snow"} = {}) {
  const rnd = seeded(seed), bits = Array.from({length: crowd}, () => ({x: rnd(), y: rnd(), r: rnd() ** 3, p: rnd() * 7, dx: 0, dy: 0}));
  return plate(canvas, (g, {w, h, t, dt, hand, pigment}) => {
    g.clearRect(0, 0, w, h); const q = within(hand, 1);
    for (const b of bits) {
      b.y += dt * (.006 + b.r * .012); if (b.y > 1.02) b.y -= 1.04;
      const x = b.x * w + sin(t * .22 + b.p) * 14 + b.dx, y = b.y * h + b.dy, d = q ? hypot(x - q.x, y - q.y) + .1 : 999;
      if (d < 110) { b.dx += (x - q.x) / d * (110 - d) * dt * 1.6; b.dy += (y - q.y) / d * (110 - d) * dt * 1.6; }
      b.dx -= b.dx * dt * .5; b.dy -= b.dy * dt * .5;
      g.fillStyle = rgba(pigment.ink, (.1 + .26 * b.r) * min(1, 6 * b.y, 6 * (1 - b.y))); g.beginPath(); g.arc(x, y, .7 + b.r * 1.7, 0, 2 * PI); g.fill();
    }
  });
}
