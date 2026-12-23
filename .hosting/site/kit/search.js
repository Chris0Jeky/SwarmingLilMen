// A swarm searching a hidden landscape. Each dart remembers its own lowest point and steers
// toward the swarm's best; when they have gathered, a new landscape fades in and they scatter.
import {plate, within, mix, rgba, seeded} from "./clock.js";
const {sin, cos, exp, hypot, floor, min, max, abs, round, PI} = Math, TAU = 2 * PI, TALL = 100, PULL = 3;
// Rolling waves with four valleys, one clearly the lowest, in shares of the world.
function landscape(seed, at) {
  const r = seeded(seed + "#" + at);
  const waves = Array.from({length: 3}, () => ({fx: .8 + r() * 2.2, fy: .8 + r() * 2.2, p: r() * TAU, q: r() * TAU, a: 5 + r() * 7}));
  const dips = [50, 30, 22, 36].map(d => ({u: .12 + r() * .76, v: .12 + r() * .76, d, s: .07 + r() * .07}));
  for (let i = dips.length - 1; i > 0; i--) { const j = floor(r() * (i + 1));[dips[i], dips[j]] = [dips[j], dips[i]]; }
  return (u, v) => {
    let h = 52;
    for (const w of waves) h += w.a * sin(TAU * (w.fx * u + w.p)) * cos(TAU * (w.fy * v + w.q));
    for (const d of dips) { const du = u - d.u, dv = v - d.v; h -= d.d * exp(-(du * du + dv * dv) / (2 * d.s * d.s)); }
    return h;
  };
}
export function createSearch({count = 110, seed = "ridge", wide = 150} = {}) {
  const x = new Float32Array(count), y = new Float32Array(count), vx = new Float32Array(count), vy = new Float32Array(count);
  const px = new Float32Array(count), py = new Float32Array(count), pb = new Float32Array(count);
  let rnd, land, acc = 0, gather = 0, age = 0;
  const H = 1 / 60, sim = {
    x, y, vx, vy, px, py, wide, hand: null, round: 0, best: 0, bestX: 0, bestY: 0,
    height(x, y) { return land(x / sim.wide, y / TALL); },
    reset() { rnd = seeded(seed); sim.round = 0; land = landscape(seed, 0); acc = 0; gather = 0; scatter(); },
    step(dt) { acc = min(acc + dt, .1); while (acc >= H) { sub(H); acc -= H; } }
  };
  function scatter() {
    const W = sim.wide; age = 0;
    for (let i = 0; i < count; i++) {
      x[i] = rnd() * W; y[i] = rnd() * TALL; vx[i] = (rnd() - .5) * 30; vy[i] = (rnd() - .5) * 30;
      px[i] = x[i]; py[i] = y[i]; pb[i] = sim.height(x[i], y[i]);
    }
    let b = Infinity, bi = 0;
    for (let i = 0; i < count; i++) if (pb[i] < b) { b = pb[i]; bi = i; }
    sim.best = b; sim.bestX = px[bi]; sim.bestY = py[bi];
  }
  // One fixed substep: steer toward own best and the swarm's best, damp, move, score.
  function sub(h) {
    const W = sim.wide, damp = exp(-1.6 * h);
    for (let i = 0; i < count; i++) {
      const r1 = rnd(), r2 = rnd();
      vx[i] = (vx[i] + (.8 * r1 * (px[i] - x[i]) + 1.6 * r2 * (sim.bestX - x[i])) * PULL * h) * damp;
      vy[i] = (vy[i] + (.8 * r1 * (py[i] - y[i]) + 1.6 * r2 * (sim.bestY - y[i])) * PULL * h) * damp;
      // A hand is a rumour of something better: those who hear it go and look, then come back.
      if (sim.hand) { const q = sim.hand, ex = q.x - x[i], ey = q.y - y[i], near = max(0, 1 - hypot(ex, ey) / 45) * q.k * 26 * h; vx[i] += ex * near; vy[i] += ey * near; }
      const s = hypot(vx[i], vy[i]);
      if (s > 80) { vx[i] *= 80 / s; vy[i] *= 80 / s; }
      x[i] += vx[i] * h; y[i] += vy[i] * h;
      if (x[i] < 0) { x[i] = 0; vx[i] = abs(vx[i]) * .4; } else if (x[i] > W) { x[i] = W; vx[i] = -abs(vx[i]) * .4; }
      if (y[i] < 0) { y[i] = 0; vy[i] = abs(vy[i]) * .4; } else if (y[i] > TALL) { y[i] = TALL; vy[i] = -abs(vy[i]) * .4; }
      const hh = sim.height(x[i], y[i]);
      if (hh < pb[i]) { pb[i] = hh; px[i] = x[i]; py[i] = y[i]; }
      if (hh < sim.best) { sim.best = hh; sim.bestX = x[i]; sim.bestY = y[i]; }
    }
    let there = 0;
    for (let i = 0; i < count; i++) if (hypot(x[i] - sim.bestX, y[i] - sim.bestY) < 12) there++;
    // Most of them there for three seconds: a new landscape and a fresh scatter. A few always stay loyal to another
    // valley; if too many do, the round ends at 24 seconds.
    if (there > count * .6) gather += h; else gather = 0;
    age += h;
    if (gather >= 3 || age > 24) { sim.round++; land = landscape(seed, sim.round); gather = 0; scatter(); }
  }
  sim.reset(); return sim;
}
// Marching squares over a sampled grid, one cached Path2D per contour level.
const CASES = [[], [[3, 2]], [[2, 1]], [[3, 1]], [[0, 1]], [[0, 3], [2, 1]], [[0, 2]], [[3, 0]], [[0, 3]], [[0, 2]], [[0, 1], [3, 2]], [[0, 1]], [[3, 1]], [[2, 1]], [[3, 2]], []];
const EX = new Float32Array(4), EY = new Float32Array(4);
function contours(sim, w, h, glow) {
  const cols = max(8, round(w / 7)), rows = max(8, round(h / 7)), gw = cols + 1, grid = new Float32Array(gw * (rows + 1));
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const v = sim.height(i / cols * sim.wide, j / rows * TALL);
    grid[j * gw + i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
  }
  // The same heights as a small picture, stretched soft behind the lines: valleys hold the light.
  const relief = new OffscreenCanvas(gw, rows + 1);
  const ink = relief.getContext("2d"), image = ink.createImageData(gw, rows + 1);
  for (let k = 0; k < grid.length; k++) {
    const deep = (1 - (grid[k] - lo) / (hi - lo)) ** 2.4;
    image.data[k * 4] = glow[0]; image.data[k * 4 + 1] = glow[1]; image.data[k * 4 + 2] = glow[2]; image.data[k * 4 + 3] = 150 * deep;
  }
  ink.putImageData(image, 0, 0);
  const paths = [];
  for (let l = 1; l < 9; l++) {
    const level = lo + (hi - lo) * l / 9, path = new Path2D();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = grid[j * gw + i], b = grid[j * gw + i + 1], c = grid[(j + 1) * gw + i + 1], d = grid[(j + 1) * gw + i];
      const k = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
      if (k === 0 || k === 15) continue;
      // Edge crossings in canvas pixels: 0 top, 1 right, 2 bottom, 3 left.
      EX[0] = (i + (level - a) / (b - a || 1e-9)) * w / cols; EY[0] = j * h / rows;
      EX[1] = (i + 1) * w / cols; EY[1] = (j + (level - b) / (c - b || 1e-9)) * h / rows;
      EX[2] = (i + (level - d) / (c - d || 1e-9)) * w / cols; EY[2] = (j + 1) * h / rows; EX[3] = i * w / cols;
      EY[3] = (j + (level - a) / (d - a || 1e-9)) * h / rows;
      for (const [p, q] of CASES[k]) { path.moveTo(EX[p], EY[p]); path.lineTo(EX[q], EY[q]); }
    }
    paths.push(path);
  }
  return {paths, relief};
}
/** Draw the search on a canvas. The returned controls can pause, restart and step it. */
export function search(canvas, options = {}) {
  const sim = createSearch(options);
  let running = true, warmed = false, cache = null, prev = null, fade = 1;
  const warm = () => { sim.hand = null; for (let i = 0; i < 24; i++) sim.step(1 / 30); warmed = true; };
  const view = plate(canvas, (g, {w, h, dt, hand, pigment, moving}) => {
    const u = h / TALL, W = w / u;
    if (W !== sim.wide) {   // stretch swarm and landscape with the canvas; heights are unchanged
      const r = W / sim.wide;
      for (let i = 0; i < sim.x.length; i++) { sim.x[i] *= r; sim.px[i] *= r; }
      sim.bestX *= r; sim.wide = W;
    }
    if (!warmed) { sim.reset(); warm(); }
    sim.hand = within(hand, u);
    if (running && dt) sim.step(dt);
    if (cache && sim.round !== cache.round) { prev = cache; fade = 0; }
    const dark = pigment.dark, glow = pigment.art[dark ? 1 : 0], key = sim.round + ":" + w + "x" + h + glow;
    if (!cache || cache.key !== key) cache = {key, round: sim.round, ...contours(sim, w, h, glow)};
    if (running) fade = min(1, fade + dt / 1.2); if (fade >= 1 || !moving) { fade = 1; prev = null; }
    g.fillStyle = rgba(mix(pigment.paper, pigment.ground, dark ? .55 : .3)); g.fillRect(0, 0, w, h);
    // Contours tinted by height: deep in the valleys, pale on the ridges, every third heavier.
    const low = dark ? mix(pigment.art[0], pigment.ink, .45) : mix(pigment.ink, pigment.art[0], .3);
    const high = dark ? mix(pigment.muted, pigment.ground, .45) : mix(pigment.muted, pigment.paper, .55);
    const engrave = (c, alpha) => {
      g.globalAlpha = alpha * (dark ? .8 : .6); g.drawImage(c.relief, 0, 0, w, h); g.globalAlpha = 1;
      for (let l = 0; l < c.paths.length; l++) {
        const t = l / (c.paths.length - 1);
        g.strokeStyle = rgba(mix(low, high, t), alpha * (.8 - .35 * t)); g.lineWidth = (l % 3 ? .7 : 1.3) * max(1, u / 4);
        g.stroke(c.paths[l]);
      }
    };
    if (prev) engrave(prev, 1 - fade);
    engrave(cache, fade);
    // Darts: a short tail and a small triangular head, batched into one path.
    g.beginPath();
    for (let i = 0; i < sim.x.length; i++) {
      const qx = sim.x[i] * u, qy = sim.y[i] * u, s = hypot(sim.vx[i], sim.vy[i]) || 1;
      const dx = sim.vx[i] / s, dy = sim.vy[i] / s, L = max(3.5, u * 1.5), T = max(5, u * 3);
      g.moveTo(qx - dx * T, qy - dy * T); g.lineTo(qx, qy);
      g.moveTo(qx + dx * L * .6, qy + dy * L * .6);
      g.lineTo(qx - dy * L * .45 - dx * L * .2, qy + dx * L * .45 - dy * L * .2);
      g.lineTo(qx + dy * L * .45 - dx * L * .2, qy - dx * L * .45 - dy * L * .2); g.closePath();
    }
    g.fillStyle = rgba(pigment.ink, dark ? .95 : .8); g.fill();
    g.lineWidth = max(.6, u * .2); g.strokeStyle = rgba(pigment.muted, dark ? .7 : .55); g.stroke();
    // A small ring on the best point found this round.
    const bx = sim.bestX * u, by = sim.bestY * u, r = max(5, u * 2.4);
    g.beginPath(); g.arc(bx, by, r, 0, TAU);
    g.lineWidth = max(1.2, u * .4); g.strokeStyle = rgba(pigment.accent, .9); g.stroke();
  });
  return {
    ...view,
    get running() { return running; },
    set running(on) { running = on; },
    step() { sim.step(1 / 20); fade = min(1, fade + 1 / 24); view.redraw(); },
    restart() { sim.reset(); warm(); cache = prev = null; fade = 1; view.redraw(); }
  };
}
