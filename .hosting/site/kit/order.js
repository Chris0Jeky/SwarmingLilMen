// A Vicsek flock on a wrapping world. Each comet takes the mean heading of its neighbours plus
// noise, all at one constant speed, so aligned rivers form and break as the noise swings.
import {plate, within, mix, cycle, rgba, seeded} from "./clock.js";
const {sin, cos, abs, PI, atan2, hypot, floor, min, max} = Math;
const TAU = 2 * PI, TALL = 100, SIGHT = 7, HIST = 8;
export function createOrder({count = 700, seed = "wind", wide = 150, speed = 26} = {}) {
  const x = new Float32Array(count), y = new Float32Array(count), angle = new Float32Array(count), na = new Float32Array(count);
  const ca = new Float32Array(count), sa = new Float32Array(count), next = new Int32Array(count);
  const hx = new Float32Array(count * HIST), hy = new Float32Array(count * HIST);
  let rnd, cells = new Int32Array(0);
  const sim = {
    x, y, angle, hx, hy, wide, speed, hand: null, noise: .15, order: 0, head: 0, filled: 0,
    reset() {
      rnd = seeded(seed); sim.head = 0; sim.filled = 0; sim.order = 0;
      for (let i = 0; i < count; i++) {
        x[i] = rnd() * sim.wide; y[i] = rnd() * TALL; angle[i] = rnd() * TAU - PI;
        ca[i] = cos(angle[i]); sa[i] = sin(angle[i]);
      }
    },
    step(dt) {
      const W = sim.wide, cols = max(3, floor(W / SIGHT)), rows = max(3, floor(TALL / SIGHT));
      const cw = W / cols, ch = TALL / rows;
      if (cells.length < cols * rows) cells = new Int32Array(cols * rows);
      cells.fill(-1);
      for (let i = 0; i < count; i++) {
        const c = min(cols - 1, floor(x[i] / cw)) + cols * min(rows - 1, floor(y[i] / ch));
        next[i] = cells[c]; cells[c] = i;
      }
      const nz = sim.noise * PI;
      // Mean heading of the neighbours on the wrapping cell grid, plus noise.
      for (let i = 0; i < count; i++) {
        let S = 0, C = 0;
        const cx = min(cols - 1, floor(x[i] / cw)), cy = min(rows - 1, floor(y[i] / ch));
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          for (let j = cells[((cx + dx + cols) % cols) + cols * ((cy + dy + rows) % rows)]; j >= 0; j = next[j]) {
            let ex = x[j] - x[i], ey = y[j] - y[i];
            if (ex > W / 2) ex -= W; else if (ex < -W / 2) ex += W;
            if (ey > TALL / 2) ey -= TALL; else if (ey < -TALL / 2) ey += TALL;
            if (ex * ex + ey * ey > SIGHT * SIGHT) continue;
            S += sa[j]; C += ca[j];
          }
        }
        // A hand stirs the wind: comets near it go its way, and round it while it rests.
        if (sim.hand) {
          const q = sim.hand, ex = q.x - x[i], ey = q.y - y[i], d = hypot(ex, ey) + .01, near = max(0, 1 - d / 26) * q.k * 9;
          if (near) {
            const s = hypot(q.vx, q.vy) + .01, go = min(1, s / 30);
            C += near * (q.vx / s * go + (ey / d + ex / d * .25) * (1 - go)); S += near * (q.vy / s * go + (ey / d * .25 - ex / d) * (1 - go));
          }
        }
        na[i] = atan2(S, C) + (rnd() * 2 - 1) * nz;
      }
      let S = 0, C = 0;
      for (let i = 0; i < count; i++) {
        let a = na[i];
        if (a > PI) a -= TAU; else if (a < -PI) a += TAU;
        angle[i] = a; ca[i] = cos(a); sa[i] = sin(a);
        x[i] += ca[i] * speed * dt; y[i] += sa[i] * speed * dt;
        if (x[i] >= W || x[i] < 0) x[i] = (x[i] % W + W) % W;
        if (y[i] >= TALL) y[i] -= TALL; else if (y[i] < 0) y[i] += TALL;
        S += ca[i]; C += sa[i];
        hx[i * HIST + sim.head] = x[i]; hy[i * HIST + sim.head] = y[i];
      }
      sim.head = (sim.head + 1) % HIST;
      if (sim.filled < HIST) sim.filled++;
      sim.order = hypot(S, C) / count;
    }
  };
  sim.reset();
  return sim;
}
/** Draw the flock on a canvas. The noise swings here, so order forms and breaks on screen. */
export function order(canvas, options = {}) {
  const sim = createOrder(options);
  let running = true, warmed = false;
  const warm = () => { sim.hand = null; sim.noise = .07; for (let i = 0; i < 105; i++) sim.step(1 / 30); warmed = true; };
  const view = plate(canvas, (g, {w, h, t, dt, hand, pigment}) => {
    const u = h / TALL, W = w / u;
    if (W !== sim.wide) {   // stretch positions and tails with the canvas
      const r = W / sim.wide;
      for (let i = 0; i < sim.x.length; i++) sim.x[i] *= r;
      for (let i = 0; i < sim.hx.length; i++) sim.hx[i] *= r;
      sim.wide = W;
    }
    if (!warmed) { sim.reset(); warm(); }
    sim.noise = .06 + .5 * (.5 + .5 * sin(t * .09 - 1.1));
    sim.hand = within(hand, u);
    if (running && dt) sim.step(dt);
    const dark = pigment.dark, n = sim.x.length, B = 12;
    g.fillStyle = rgba(mix(pigment.ground, pigment.paper, dark ? .25 : .45)); g.fillRect(0, 0, w, h);
    g.lineCap = "round";
    const oldest = (sim.head - sim.filled + 2 * HIST) % HIST;
    for (let b = 0; b < B; b++) {
      const tone = cycle(pigment.art, (b + .5) / B), lit = dark ? mix(tone, pigment.ink, .3) : tone;
      // Tails: the last few positions, bending with the path, broken where it wraps.
      g.beginPath();
      for (let i = 0; i < n; i++) {
        if (min(B - 1, floor((sim.angle[i] + PI) / TAU * B)) !== b) continue;
        let qx = 0, qy = 0;
        for (let k = 0; k < sim.filled; k++) {
          const s = (oldest + k) % HIST, px = sim.hx[i * HIST + s] * u, py = sim.hy[i * HIST + s] * u;
          if (k === 0 || abs(px - qx) > w / 2 || abs(py - qy) > h / 2) g.moveTo(px, py); else g.lineTo(px, py);
          qx = px; qy = py;
        }
      }
      g.lineWidth = max(.7, u * .3); g.strokeStyle = rgba(tone, dark ? .55 : .38); g.stroke();
      // Heads: the newest segment, heavier and brighter, so rivers read against stragglers.
      g.beginPath();
      for (let i = 0; i < n; i++) {
        if (min(B - 1, floor((sim.angle[i] + PI) / TAU * B)) !== b || sim.filled < 2) continue;
        const s0 = (sim.head - 2 + 2 * HIST) % HIST;
        if (abs(sim.hx[i * HIST + s0] - sim.x[i]) > W / 2 || abs(sim.hy[i * HIST + s0] - sim.y[i]) > TALL / 2) continue;
        g.moveTo(sim.hx[i * HIST + s0] * u, sim.hy[i * HIST + s0] * u);
        g.lineTo(sim.x[i] * u, sim.y[i] * u);
      }
      g.lineWidth = max(1.2, u * .55); g.strokeStyle = rgba(lit, dark ? 1 : .85); g.stroke();
    }
  });
  return {
    ...view,
    get running() { return running; },
    set running(on) { running = on; },
    step() { sim.step(1 / 20); view.redraw(); },
    restart() { sim.reset(); warm(); view.redraw(); }
  };
}
