// Gray-Scott reaction and diffusion on a wrapping grid: feed and kill turn two chemicals into
// growing spots or winding stripes, lit from one side like enamel. Once the field has filled,
// feed and kill drift slowly between two looks, so the pattern never freezes.
import {plate, within, mix, seeded} from "./clock.js";
const {floor, min, max, round, cos, hypot} = Math, TALL = 100, ROWS = 144, RATE = 190, WIDEST = 720;
// Two looks to drift between: dense winding stripes and sparser broken spots.
const LOOKS = [[.055, .062], [.042, .0635]];
export function createReaction({seed = "culture", wide = 150} = {}) {
  let cols = max(8, round(ROWS * wide / TALL)), W = cols + 2, N = W * (ROWS + 2);
  let gu = new Float32Array(N), gv = new Float32Array(N), bu = new Float32Array(N), bv = new Float32Array(N);
  let u = new Float32Array(cols * ROWS), v = new Float32Array(cols * ROWS);
  let rnd, acc = 0, time = 0, fill = 0, drifting = false, tDrift = 0, look = 0;
  const sim = {
    u, v, wide, cols, hand: null, feed: LOOKS[0][0], kill: LOOKS[0][1], cover: 0,
    reset() {
      rnd = seeded(seed);
      look = rnd() < .5 ? 0 : 1;
      sim.feed = LOOKS[look][0]; sim.kill = LOOKS[look][1];
      acc = 0; time = 0; fill = 0; drifting = false; tDrift = 0; gu.fill(1); gv.fill(0);
      // Seed with small blobs of the second chemical.
      for (let b = 0; b < 64; b++) {
        const cx = floor(rnd() * cols), cy = floor(rnd() * ROWS), rr = 2 + rnd() * 4;
        for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
          if (x * x + y * y > rr * rr) continue;
          const i = ((cy + y + ROWS) % ROWS + 1) * W + ((cx + x + cols) % cols + 1);
          gv[i] = .5; gu[i] = .5;
        }
      }
      sync();
    },
    step(dt) {
      acc = min(acc + dt * RATE, 24);
      const n = floor(acc); acc -= n;
      // A moving hand stirs in more of the second chemical, and new growth follows it.
      const q = sim.hand, much = q ? min(1, hypot(q.vx, q.vy) / 30) * q.k : 0;
      if (much > .05) {
        const k = ROWS / TALL, r = 2.6;
        for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= r * r) {
          const i = (((floor(q.y * k) + y) % ROWS + ROWS) % ROWS + 1) * W + ((floor(q.x * k) + x) % cols + cols) % cols + 1;
          gv[i] = max(gv[i], .42 * much);
        }
      }
      for (let i = 0; i < n; i++) iterate();
      time += dt; sync();
      // Once the field has filled for a moment, or after a while, drift from this look to the other and back.
      if (!drifting) {
        if (sim.cover > .3 || time > 12) { fill += dt; if (fill > 2) { drifting = true; tDrift = time; } } else fill = 0;
      } else {
        const s = .5 + (look - .5) * cos((time - tDrift) * .09);
        sim.feed = LOOKS[0][0] + (LOOKS[1][0] - LOOKS[0][0]) * s;
        sim.kill = LOOKS[0][1] + (LOOKS[1][1] - LOOKS[0][1]) * s;
      }
    },
    resize(nc) {
      if (nc === cols) return;
      const nu = new Float32Array(nc * ROWS), nv = new Float32Array(nc * ROWS);
      // Resample each row, so a new canvas shape stretches the pattern instead of restarting it.
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < nc; x++) {
        const sx = x * cols / nc, i0 = floor(sx) % cols, f = sx - floor(sx), a = y * cols, b = y * nc + x;
        nu[b] = u[a + i0] * (1 - f) + u[a + (i0 + 1) % cols] * f;
        nv[b] = v[a + i0] * (1 - f) + v[a + (i0 + 1) % cols] * f;
      }
      cols = nc; W = cols + 2; N = W * (ROWS + 2);
      gu = new Float32Array(N); gv = new Float32Array(N); bu = new Float32Array(N); bv = new Float32Array(N);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < cols; x++) {
        gu[(y + 1) * W + x + 1] = nu[y * cols + x]; gv[(y + 1) * W + x + 1] = nv[y * cols + x];
      }
      u = nu; v = nv; sim.u = nu; sim.v = nv; sim.cols = cols;
    }
  };
  // Wrap the border of a padded grid from its far edge.
  function edges(a) {
    const w = W, c = cols;
    for (let x = 1; x <= c; x++) { a[x] = a[ROWS * w + x]; a[(ROWS + 1) * w + x] = a[w + x]; }
    for (let y = 1; y <= ROWS; y++) { a[y * w] = a[y * w + c]; a[y * w + c + 1] = a[y * w + 1]; }
    a[0] = a[ROWS * w + c]; a[c + 1] = a[ROWS * w + 1]; a[(ROWS + 1) * w] = a[w + c]; a[(ROWS + 1) * w + c + 1] = a[w + 1];
  }
  // One reaction step: nine-point Laplacian, reaction, feed and kill, clamped to possible values.
  function iterate() {
    edges(gu); edges(gv);
    const w = W, c = cols, a = gu, b = gv, a2 = bu, b2 = bv, F = sim.feed, K = sim.kill;
    for (let y = 1; y <= ROWS; y++) for (let x = 1; x <= c; x++) {
      const i = y * w + x;
      const lu = .2 * (a[i - 1] + a[i + 1] + a[i - w] + a[i + w]) + .05 * (a[i - w - 1] + a[i - w + 1] + a[i + w - 1] + a[i + w + 1]) - a[i];
      const lv = .2 * (b[i - 1] + b[i + 1] + b[i - w] + b[i + w]) + .05 * (b[i - w - 1] + b[i - w + 1] + b[i + w - 1] + b[i + w + 1]) - b[i];
      const uvv = a[i] * b[i] * b[i];
      const nu = a[i] + lu - uvv + F * (1 - a[i]), nv = b[i] + .5 * lv + uvv - (F + K) * b[i];
      a2[i] = nu < 0 ? 0 : nu > 1 ? 1 : nu; b2[i] = nv < 0 ? 0 : nv > 1 ? 1 : nv;
    }
    let t = gu; gu = bu; bu = t; t = gv; gv = bv; bv = t;
  }
  // Copy the interior out to the public grids and measure how much of the field is alive.
  function sync() {
    const w = W, c = cols, a = gu, b = gv;
    let n = 0;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < c; x++) {
      const i = (y + 1) * w + x + 1, j = y * c + x;
      u[j] = a[i]; v[j] = b[i];
      if (b[i] > .18) n++;
    }
    sim.cover = n / (c * ROWS);
  }
  sim.reset();
  return sim;
}
/** Draw the reaction on a canvas, scaled up smoothly from the small grid. */
export function reaction(canvas, options = {}) {
  const sim = createReaction(options);
  let running = true, ahead = 0, off = null, octx = null, img = null, xm = null, xp = null, up = null, dn = null;
  // Run ahead to a pattern, the same one on every machine. That is too much work for one frame, so while things
  // move it grows in over the first forty. A still page gets all of it at once.
  const AHEAD = 120, warm = (steps = AHEAD) => { sim.hand = null; for (; steps > 0 && ahead < AHEAD; steps--, ahead++) sim.step(1 / 30); };
  const view = plate(canvas, (g, {w, h, dt, hand, pigment, moving}) => {
    const want = min(WIDEST, max(8, round(ROWS * w / h)));
    sim.wide = w / (h / TALL);
    if (want !== sim.cols) { sim.resize(want); off = null; xm = null; }
    if (ahead < AHEAD) { if (!ahead) sim.reset(); warm(moving && running ? 3 : AHEAD); dt = 0; }
    sim.hand = within(hand, h / TALL);
    if (sim.hand) sim.hand.x = hand.x / w * want * TALL / ROWS;   // a very wide canvas stretches the grid
    if (running && dt) sim.step(dt);
    const dark = pigment.dark, cols = sim.cols, v = sim.v;
    const bg = mix(pigment.ground, pigment.paper, dark ? .35 : .55);
    const hue = mix(pigment.art[0], pigment.accent, .3);
    const deep = mix(hue, dark ? pigment.ground : pigment.ink, .55), lite = mix(hue, dark ? pigment.ink : pigment.paper, .6);
    if (!xm) {
      xm = new Int32Array(cols); xp = new Int32Array(cols); up = new Int32Array(ROWS); dn = new Int32Array(ROWS);
      for (let x = 0; x < cols; x++) { xm[x] = (x + cols - 1) % cols; xp[x] = (x + 1) % cols; }
      for (let y = 0; y < ROWS; y++) { up[y] = (y + ROWS - 1) % ROWS; dn[y] = (y + 1) % ROWS; }
    }
    if (!off) { off = new OffscreenCanvas(cols, ROWS); octx = off.getContext("2d"); img = octx.createImageData(cols, ROWS); }
    const data = img.data;
    // Relief: the slope of v lit from the upper left, in three tones over the ground tone.
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const gx = v[y * cols + xp[x]] - v[y * cols + xm[x]], gy = v[dn[y] * cols + x] - v[up[y] * cols + x];
      let k = (v[i] - .04) * 3.2; k = k < 0 ? 0 : k > 1 ? 1 : k;
      let lit = .5 - (gx * .6 + gy * .8) * 2.5; lit = lit < 0 ? 0 : lit > 1 ? 1 : lit;
      const t = lit < .5 ? lit * 2 : (lit - .5) * 2, lo = lit < .5 ? deep : hue, hi = lit < .5 ? hue : lite, d = i * 4;
      data[d] = bg[0] + (lo[0] + (hi[0] - lo[0]) * t - bg[0]) * k;
      data[d + 1] = bg[1] + (lo[1] + (hi[1] - lo[1]) * t - bg[1]) * k;
      data[d + 2] = bg[2] + (lo[2] + (hi[2] - lo[2]) * t - bg[2]) * k; data[d + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(off, 0, 0, w, h);
  });
  return {
    ...view,
    get running() { return running; },
    set running(on) { running = on; },
    step() { sim.step(1 / 20); view.redraw(); },
    restart() { sim.reset(); ahead = 0; warm(); view.redraw(); }
  };
}
