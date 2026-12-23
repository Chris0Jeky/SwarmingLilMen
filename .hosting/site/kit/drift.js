// Drift. Thousands of motes carried by a slow current that never piles up or runs dry: the flow is the curl
// of a smooth surface, so whatever goes in comes out. A moving hand drags the water and leaves an eddy; scrolling lifts it.
import {dust, within, seeded} from "./clock.js";

const {sin, cos, PI, hypot, min, max, ceil} = Math;
const WAVES = 7;

export function createDrift({seed = "current", wide = 160, crowd = 5000, pace = 1} = {}) {
  const tall = 100, count = ceil(min(18000, crowd * max(.5, wide / 100)));
  const x = new Float32Array(count), y = new Float32Array(count), left = new Float32Array(count), bx = new Float32Array(count), by = new Float32Array(count), tint = new Float32Array(count);
  const out = [0, 0];
  // The current is worked out on a coarse grid and read in between, which is much quicker than at every mote.
  const GAP = 2.5, ROWS = 43;
  let grid = new Float32Array(0);
  let waves, r, time = 0;
  const drift = {
    count, tall, wide, x, y, bx, by, left, tint, hand: null, lift: 0,
    reset() {
      r = seeded(seed); time = 0;
      waves = Array.from({length: WAVES}, (_, i) => {
        const k = (.028 + .02 * i) * (.8 + .4 * r()), a = r() * 2 * PI;
        return {kx: k * cos(a), ky: k * sin(a), much: 11 / (1 + i * .55), at: r() * 2 * PI, beat: (.1 + .12 * r()) * (i % 2 ? 1 : -1)};
      });
      for (let i = 0; i < count; i++) { scatter(i); left[i] = r() * 9; tint[i] = r(); }
    },
    fit(w) { const k = w / drift.wide; drift.wide = w; if (k !== 1) for (let i = 0; i < count; i++) x[i] *= k; },
    /** The current at a place, in units a second. */
    flow(px, py) {
      let u = 5 * pace, v = 0;
      for (const n of waves) { const c = cos(n.kx * px + n.ky * py + n.at + n.beat * time) * n.much * pace; u += c * n.ky * 14; v -= c * n.kx * 14; }
      const h = drift.hand;
      if (h && h.k > .01) {
        const ex = px - h.x, ey = py - h.y, d = hypot(ex, ey) + 3, near = Math.exp(-d / 12) * h.k, spin = 26 * near / d * 12;
        // It turns the way the hand last swept, and is carried along with it.
        u += h.vx * near * .8 - ey * spin * .1; v += h.vy * near * .8 + ex * spin * .1;
      }
      out[0] = u; out[1] = v - drift.lift * 46;
      return out;
    },
    step(dt) {
      time += dt;
      const cols = ceil(drift.wide / GAP) + 5;
      if (grid.length < cols * ROWS * 2) grid = new Float32Array(cols * ROWS * 2);
      for (let j = 0, p = 0; j < ROWS; j++) for (let i = 0; i < cols; i++, p += 2) { drift.flow((i - 2) * GAP, (j - 1.5) * GAP); grid[p] = out[0]; grid[p + 1] = out[1]; }
      for (let i = 0; i < count; i++) {
        const gx = min(cols - 1.001, max(0, x[i] / GAP + 2)), gy = min(ROWS - 1.001, max(0, y[i] / GAP + 1.5)), a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b;
        const p = 2 * (b * cols + a), q = p + 2 * cols, k = (1 - fx) * (1 - fy), l = fx * (1 - fy), m = (1 - fx) * fy, n = fx * fy;
        const u = grid[p] * k + grid[p + 2] * l + grid[q] * m + grid[q + 2] * n, v = grid[p + 1] * k + grid[p + 3] * l + grid[q + 1] * m + grid[q + 3] * n;
        bx[i] = u; by[i] = v;   // how it is moving, for a trail without gaps
        x[i] += u * dt; y[i] += v * dt; left[i] -= dt;
        if (x[i] < 0 || x[i] > drift.wide || y[i] < 0 || y[i] > tall) enter(i);
        else if (left[i] < 0) { scatter(i); left[i] = 4 + r() * 6; }
      }
    }
  };
  function scatter(i) { x[i] = r() * drift.wide; y[i] = r() * tall; }
  // A mote that has left comes back where the water flows in, most often where it flows in fastest.
  // As much flows in as out, so the edges stay as full as the middle.
  function enter(i) {
    const W = drift.wide;
    for (let tries = 0; tries < 12; tries++) {
      const s = r() * 2 * (W + tall), [px, py, nx, ny] = s < W ? [s, 0, 0, 1] : s < 2 * W ? [s - W, tall, 0, -1] : s < 2 * W + tall ? [0, s - 2 * W, 1, 0] : [W, s - 2 * W - tall, -1, 0];
      const [u, v] = drift.flow(px, py);
      if (u * nx + v * ny > r() * 45) { x[i] = px; y[i] = py; left[i] = 4 + r() * 6; return; }
    }
    scatter(i);
  }
  drift.reset();
  return drift;
}

export function drift(canvas, options = {}) {
  const {trail = .965, glow = 1} = options;
  let motes, u = 1;
  return dust(canvas, {
    settle: 75,
    begin(w, h) { u = max(h / 100, w / 1200);   // on a very wide strip the world reaches past the edge instead of growing
      motes ??= createDrift({...options, wide: w / u}); motes.fit(w / u); },
    reset() { motes.reset(); },
    step(dt, {hand, wind}, sheet) {
      motes.hand = within(hand, u); motes.lift = wind;
      sheet.grain(1.5);
      motes.step(dt); sheet.fade(trail ** (dt * 60));
      const {x, y, bx, by, left, tint, count} = motes;
      for (let i = 0; i < count; i++) {
        const t = tint[i] * 2, gap = hypot(bx[i], by[i]) * dt * u, n = min(4, ceil(gap / 1.1)), k = .26 * glow * dt * 60 * min(1, left[i]) / max(1, n * .7);
        for (let j = 0; j < n; j++) sheet.mark((x[i] - bx[i] * dt * j / n) * u, (y[i] - by[i] * dt * j / n) * u, k * max(0, 1 - t), k * (1 - Math.abs(1 - t)), k * max(0, t - 1));
      }
    }
  });
}
