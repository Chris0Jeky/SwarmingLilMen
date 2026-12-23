// An ant colony between its nest and three food patches. Scouts wander until they meet the
// scent that loaded ants lay on their way home; following the strongest of three scents turns
// scattered wandering into roads, while the scent slowly fades and spreads. Food refills.
import {plate, within, mix, rgba, seeded} from "./clock.js";

const {sin, cos, atan2, hypot, floor, round, min, max, sqrt, PI} = Math, TAU = 2 * PI;
const TALL = 100, GW = 150, GH = 100;  // The scent grid keeps one fixed shape for any canvas.
const NEST = [.27, 50], PATCH = [[.76, 23, 3.5], [.76, 77, 3.5], [.95, 50, 3.1]];
const H = 1 / 40, SPEED = 15, SIGHT = 2.6, ANGLE = .58, CAP = 26;

export function createAnts({count = 56, seed = "meadow", wide = 150} = {}) {
  const x = new Float32Array(count), y = new Float32Array(count), heading = new Float32Array(count);
  const carried = new Uint8Array(count), trail = new Float32Array(GW * GH);
  const nest = {x: 0, y: 0}, patches = PATCH.map(([, , r]) => ({x: 0, y: 0, r, amount: CAP, cap: CAP}));
  let rng = seeded(seed), acc = 0, tick = 0, time = 0;
  function advance(h) {
    time += h;
    const W = colony.wide, nx = nest.x, ny = nest.y;
    // Scent fades and bleeds a little into its four neighbours at a calm fixed rate.
    if (tick % 4 === 0) {
      const spread = .26 * h * 4, fade = 1 - .05 * h * 4;
      for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
        const i = gy * GW + gx, v = trail[i];
        const l = gx ? trail[i - 1] : 0, r = gx < GW - 1 ? trail[i + 1] : 0;
        const u = gy ? trail[i - GW] : 0, d = gy < GH - 1 ? trail[i + GW] : 0;
        const next = v + ((l + r + u + d) * .25 - v) * spread;
        trail[i] = next > 0 ? next * fade : 0;
      }
    }
    for (const q of patches) q.amount = min(q.cap, q.amount + .7 * h);
    const sense = (px, py) => {
      const gx = min(GW - 1, max(0, floor(px / W * GW))), gy = min(GH - 1, max(0, floor(py)));
      return trail[gy * GW + gx];
    };
    for (let i = 0; i < count; i++) {
      let px = x[i], py = y[i], hd = heading[i], turn = (rng() - .5) * 3.4;
      if (carried[i]) {
        const a = sense(px + cos(hd) * SIGHT, py + sin(hd) * SIGHT);
        const l = sense(px + cos(hd - ANGLE) * SIGHT, py + sin(hd - ANGLE) * SIGHT);
        const r = sense(px + cos(hd + ANGLE) * SIGHT, py + sin(hd + ANGLE) * SIGHT);
        let d = atan2(ny - py, nx - px) - hd; d -= TAU * round(d / TAU);
        turn += max(-2.8, min(2.8, d * 2.8 + sin(time * 1.5 + i * 2.1) * 1.15))
          + (r - l) / (a + l + r + .12) * 3.4 + (rng() - .5) * 2.2;
        const c = min(GH - 1, max(0, floor(py))) * GW + min(GW - 1, max(0, floor(px / W * GW)));
        trail[c] = min(16, trail[c] + 10.5 * h);
      } else {
        const c = cos(hd), s = sin(hd);
        const a = sense(px + c * SIGHT, py + s * SIGHT);
        const l = sense(px + cos(hd - ANGLE) * SIGHT, py + sin(hd - ANGLE) * SIGHT);
        const r = sense(px + cos(hd + ANGLE) * SIGHT, py + sin(hd + ANGLE) * SIGHT);
        if (a + l + r > .05) turn += (r - l) / (a + l + r + .08) * 5;
      }
      // Soft edge steering keeps scouts inside the world without a wall.
      let bx = 0, by = 0;
      const rim = min(6, W / 2), edge = min(.4, W / 2);
      if (px < rim) bx = rim - px; else if (px > W - rim) bx = W - rim - px;
      if (py < 6) by = 6 - py; else if (py > 94) by = 94 - py;
      if (bx || by) { let e = atan2(by, bx) - hd; e -= TAU * round(e / TAU); turn += e * 2.2; }
      hd += turn * h;
      // A shadow overhead: the nearest ants turn from it and run.
      let run = 1;
      if (colony.hand) {
        const q = colony.hand, ex = px - q.x, ey = py - q.y, near = max(0, 1 - hypot(ex, ey) / 15) * q.k;
        if (near) { let e = atan2(ey, ex) - hd; e -= TAU * round(e / TAU); hd += e * min(1, 9 * near * h); run += 1.6 * near; }
      }
      px = min(W - edge, max(edge, px + cos(hd) * SPEED * run * h));
      py = min(99.6, max(.4, py + sin(hd) * SPEED * run * h));
      if (carried[i]) {
        if (hypot(nx - px, ny - py) < 3.1) {
          carried[i] = 0; colony.delivered++;
          hd = atan2(py - ny, px - nx) + (rng() - .5) * 1.7;
        }
      } else for (const q of patches) {
        if (q.amount >= .8 && hypot(q.x - px, q.y - py) < q.r) {
          q.amount = max(0, q.amount - 1); carried[i] = 1; hd = atan2(ny - py, nx - px) + (rng() - .5) * .7;
          break;
        }
      }
      x[i] = px; y[i] = py; heading[i] = hd;
    }
  }
  const colony = {
    count, x, y, heading, carried, trail, hand: null, delivered: 0, wide, nest, patches,
    resize(W) {
      const k = W / colony.wide;
      if (k !== 1) for (let i = 0; i < count; i++) x[i] *= k;
      colony.wide = W;
      nest.x = NEST[0] * W; nest.y = NEST[1];
      for (let p = 0; p < patches.length; p++) { patches[p].x = PATCH[p][0] * W; patches[p].y = PATCH[p][1]; }
    },
    reset() {
      rng = seeded(seed); acc = 0; tick = 0; time = 0; colony.delivered = 0;
      trail.fill(0);
      for (const q of patches) q.amount = q.cap;
      colony.resize(colony.wide);
      for (let i = 0; i < count; i++) {
        const a = rng() * TAU, r = 1.2 + rng() * 4;
        x[i] = nest.x + r * cos(a); y[i] = nest.y + r * sin(a) * .8;
        heading[i] = a + (rng() - .5) * 1.6; carried[i] = 0;
      }
    },
    step(dt) {
      acc += dt;
      while (acc >= H) { acc -= H; tick++; advance(H); }
    }
  };
  colony.reset();
  return colony;
}

/** Draw the colony on a canvas. Returns pause, single-step and restart controls. */
export function ants(canvas, options = {}) {
  const colony = createAnts(options), {x, y, heading, carried, trail, patches, nest} = colony;
  let running = true, warmed = false;
  const HW = GW * 2, HH = GH * 2;
  const off = new OffscreenCanvas(HW, HH), octx = off.getContext("2d");
  const img = new ImageData(new Uint8ClampedArray(HW * HH * 4), HW, HH), data = img.data;
  const grain = seeded((options.seed ?? "meadow") + " marks");
  const specks = new Float32Array(360);
  for (let i = 0; i < specks.length; i++) specks[i] = grain();
  const warm = () => { colony.hand = null; for (let i = 0; i < 840; i++) colony.step(1 / 30); warmed = true; };
  const view = plate(canvas, (g, {w, h, dt, hand, pigment}) => {
    const u = h / TALL, dark = pigment.dark;
    colony.resize(w / u);
    if (!warmed) { colony.reset(); warm(); }
    colony.hand = within(hand, u);
    if (running && dt) colony.step(dt);
    const bg = dark ? mix(pigment.ground, pigment.paper, .35) : mix(pigment.ground, pigment.paper, .5);
    g.fillStyle = rgba(bg); g.fillRect(0, 0, w, h);
    // Ground: faint ruled engraving and paper grain, edge to edge.
    g.beginPath();
    for (let yy = 3; yy < h; yy += 6) { g.moveTo(0, yy); g.lineTo(w, yy); }
    g.lineWidth = .6; g.strokeStyle = rgba(mix(pigment.muted, bg, .35), dark ? .14 : .18); g.stroke();
    g.beginPath();
    for (let i = 0; i < specks.length; i += 2) g.rect(specks[i] * w, specks[i + 1] * h, i % 6 ? .8 : 1.4, i % 6 ? .8 : 1.4);
    g.fillStyle = rgba(mix(pigment.muted, bg, .15), .22); g.fill();
    // Scent: a little engraved hatch of ink whose density follows the trail, scaled smoothly.
    const tone = mix(pigment.ink, pigment.accent, dark ? .34 : .24), tr = tone[0], tg = tone[1], tb = tone[2];
    for (let yy = 0, p = 0; yy < HH; yy++) {
      const gy = yy >> 1, line = yy & 1 ? .34 : 1;
      for (let xx = 0; xx < HW; xx++, p += 4) {
        const v = trail[gy * GW + (xx >> 1)];
        data[p] = tr; data[p + 1] = tg; data[p + 2] = tb;
        data[p + 3] = v > .002 ? 255 * min(.62, v / (v + .8) * .74) * line : 0;
      }
    }
    octx.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(off, 0, 0, w, h);
    // Food patches: a fine ring of ticks around a spiral of seeds, as many as remain.
    for (let p = 0; p < patches.length; p++) {
      const q = patches[p], px = q.x * u, py = q.y * u, R = max(q.r, 4.6) * u;
      g.beginPath(); g.arc(px, py, R, 0, TAU);
      g.lineWidth = max(.7, .15 * u); g.strokeStyle = rgba(pigment.muted, .42); g.stroke();
      g.beginPath();
      for (let k = 0; k < 14; k++) {
        const a = k / 14 * TAU + p;
        g.moveTo(px + cos(a) * R * .85, py + sin(a) * R * .85);
        g.lineTo(px + cos(a) * R * (k % 2 ? 1.05 : 1.12), py + sin(a) * R * (k % 2 ? 1.05 : 1.12));
      }
      g.lineWidth = max(.6, .1 * u); g.strokeStyle = rgba(pigment.muted, .32); g.stroke();
      const seeds = max(1, round(10 * q.amount / q.cap)), sd = .82 * u;
      g.beginPath();
      for (let k = 0; k < seeds; k++) {
        const a = k * 2.39996 + p * 1.3, rr = R * .6 * sqrt((k + .6) / 10);
        g.moveTo(px + cos(a) * rr + sd, py + sin(a) * rr); g.arc(px + cos(a) * rr, py + sin(a) * rr, sd, 0, TAU);
      }
      g.fillStyle = rgba(mix(pigment.accent, pigment.ink, dark ? .15 : .28)); g.fill();
    }
    // Nest: a burrow disc inside a ring of fine radial strokes.
    const nx = nest.x * u, ny = nest.y * u;
    g.beginPath();
    for (let k = 0; k < 22; k++) {
      const a = k / 22 * TAU, r0 = 3.1 * u, r1 = (k % 5 ? 4.2 : 5.2) * u;
      g.moveTo(nx + cos(a) * r0, ny + sin(a) * r0); g.lineTo(nx + cos(a) * r1, ny + sin(a) * r1);
    }
    g.lineWidth = max(.6, .11 * u); g.strokeStyle = rgba(pigment.ink, .72); g.stroke();
    g.beginPath(); g.arc(nx, ny, 2.45 * u, 0, TAU);
    g.lineWidth = max(.9, .17 * u); g.strokeStyle = rgba(pigment.ink, .55); g.stroke();
    g.beginPath(); g.arc(nx, ny, 1.5 * u, 0, TAU); g.fillStyle = rgba(pigment.ink, .92); g.fill();
    g.beginPath(); g.arc(nx, ny, .62 * u, 0, TAU); g.fillStyle = rgba(bg, .9); g.fill();
    // Ants: short ink strokes; loaded ones take an accent body and a warm crumb at the head.
    const half = 1.25 * u, bw = max(.9, .33 * u), cw = cos, sw = sin;
    g.lineCap = "round";
    g.beginPath();
    for (let i = 0; i < colony.count; i++) if (!carried[i]) {
      const a = heading[i], px = x[i] * u, py = y[i] * u, c = cw(a) * half, s = sw(a) * half;
      g.moveTo(px - c, py - s); g.lineTo(px + c, py + s);
    }
    g.lineWidth = bw; g.strokeStyle = rgba(mix(pigment.ink, bg, .06), .86); g.stroke();
    g.beginPath();
    for (let i = 0; i < colony.count; i++) if (carried[i]) {
      const a = heading[i], px = x[i] * u, py = y[i] * u, c = cw(a) * half, s = sw(a) * half;
      g.moveTo(px - c, py - s); g.lineTo(px + c, py + s);
    }
    g.lineWidth = bw * 1.15; g.strokeStyle = rgba(mix(pigment.ink, pigment.accent, .55), .95); g.stroke();
    g.beginPath();
    const lr = .88 * u;
    for (let i = 0; i < colony.count; i++) if (carried[i]) {
      const a = heading[i], lx = x[i] * u + cw(a) * 1.25 * u, ly = y[i] * u + sw(a) * 1.25 * u;
      g.moveTo(lx + lr, ly); g.arc(lx, ly, lr, 0, TAU);
    }
    g.fillStyle = rgba(mix(pigment.accent, pigment.sky[0], dark ? .3 : .12)); g.fill();
  }, {pose: options.pose ?? 1});
  return {
    ...view,
    get running() { return running; },
    set running(on) { running = on; },
    step() { colony.step(1 / 30); view.redraw(); },
    restart() { colony.reset(); warm(); view.redraw(); }
  };
}
