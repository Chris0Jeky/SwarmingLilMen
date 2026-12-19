// Slime mould. Each grain leaves a scent, smells a little ahead to the left, the middle and the right, and
// turns towards the strongest. The scent spreads and fades. Out of that come veins that join, thicken and
// straighten into a network, with no grain knowing the plan.
// The meals wander, so the network keeps rebuilding. A hand leaves scent wherever it goes.
import {dust, within, seeded} from "./clock.js";

const {sin, cos, PI, floor, min, max, ceil, hypot} = Math;
const ROWS = 240, WIDEST = 900, TICK = 1 / 45, FULL = 2.6;
// Directions are read from a table, because each grain needs eight of them at every step.
const TURNS = 1024, PER = TURNS / (2 * PI), COS = new Float32Array(TURNS), SIN = new Float32Array(TURNS);
for (let i = 0; i < TURNS; i++) { COS[i] = cos(i / PER); SIN[i] = sin(i / PER); }

/** The world is 240 cells high, and at most 900 wide; a wider canvas stretches it. `crowd` is grains for each 240 by 240 cells. */
export function createSlime({seed = "log", wide = 320, crowd = 11000, meals = 11} = {}) {
  const count = ceil(min(26000, crowd * max(.5, wide / ROWS)));
  const x = new Float32Array(count), y = new Float32Array(count), a = new Float32Array(count);
  let cols, scent, blur, food = [], owed = 0, turn = 1, time = 0;
  const slime = {
    count, rows: ROWS, x, y, a, hand: null,
    get cols() { return cols; }, get scent() { return scent; }, get food() { return food; },
    reset() {
      const r = seeded(seed);
      cols = min(WIDEST, max(8, Math.round(wide))); scent = new Float32Array(cols * ROWS); blur = new Float32Array(cols * ROWS);
      food = Array.from({length: meals}, (_, i) => ({x: cols * (i + .25 + r() * .5) / meals, y: ROWS * (.12 + .76 * r()), way: r() * 2 * PI}));
      for (let i = 0; i < count; i++) { x[i] = r() * cols; y[i] = r() * ROWS; a[i] = r() * 2 * PI; }
      owed = time = 0; turn = 1 + floor(r() * 4e9);
    },
    /** Change the width of the world, and carry the grains and the scent with it. */
    fit(w) {
      const to = min(WIDEST, max(8, Math.round(w)));
      if (to === cols) return;
      const next = new Float32Array(to * ROWS);
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < to; i++) next[j * to + i] = scent[j * cols + floor(i * cols / to)];
      for (let i = 0; i < count; i++) x[i] = min(x[i] * to / cols, to - .001);
      for (const f of food) f.x *= to / cols;
      wide = cols = to; scent = next; blur = new Float32Array(to * ROWS);
    },
    step(dt) { for (owed = min(owed + dt, TICK * 3); owed >= TICK; owed -= TICK) tick(); }
  };
  const smell = (px, py) => {
    const i = floor(px), j = floor(py);
    if (i < 0 || j < 0 || i >= cols || j >= ROWS) return -1;
    // Too much scent means a crowd, and a crowd is worth less than a fair vein. So thick veins split and many survive.
    const s = scent[j * cols + i];
    return s < FULL ? s : FULL - (s - FULL) * .5;
  };
  function tick() {
    const FAR = 6.5, SIDE = .6 * PER | 0, TURN = .5, PACE = .9;
    time += TICK;
    for (let i = 0; i < count; i++) {
      const X = x[i], Y = y[i], t = a[i] * PER & TURNS - 1, p = t - SIDE & TURNS - 1, q = t + SIDE & TURNS - 1;
      const m = smell(X + COS[t] * FAR, Y + SIN[t] * FAR), l = smell(X + COS[p] * FAR, Y + SIN[p] * FAR), r = smell(X + COS[q] * FAR, Y + SIN[q] * FAR);
      turn = Math.imul(turn ^ turn << 13, 1) >>> 0; turn = (turn ^ turn >>> 17) >>> 0; turn = (turn ^ turn << 5) >>> 0;
      const luck = turn / 2 ** 32;
      if (m >= l && m >= r) a[i] += (luck - .5) * .12;
      else if (l > r) a[i] -= TURN * (.5 + luck); else if (r > l) a[i] += TURN * (.5 + luck); else a[i] += luck < .5 ? -TURN : TURN;
      const way = a[i] * PER & TURNS - 1;
      let nx = X + COS[way] * PACE, ny = Y + SIN[way] * PACE;
      // A few set out again from anywhere, so empty ground is always being tried.
      if (luck > .9992) { nx = (luck * 1e7 % 1) * cols; ny = (luck * 1e6 % 1) * ROWS; }
      // The edge turns a grain back.
      if (nx < 0 || nx >= cols || ny < 0 || ny >= ROWS) { a[i] = luck * 2 * PI; nx = min(cols - .001, max(0, nx)); ny = min(ROWS - .001, max(0, ny)); }
      x[i] = nx; y[i] = ny; scent[floor(ny) * cols + floor(nx)] += .3;
    }
    for (const f of food) {
      f.way += sin(time * .3 + f.way) * .02;
      f.x = min(cols - 4, max(4, f.x + cos(f.way) * .09)); f.y = min(ROWS - 4, max(4, f.y + sin(f.way) * .09));
      dab(f.x, f.y, 3, .35);
    }
    const h = slime.hand;
    if (h && h.k > .02) dab(h.x, h.y, 6 + 5 * h.k, (.6 + min(2.4, hypot(h.vx, h.vy) / 90)) * h.k);
    spread();
  }
  function dab(cx, cy, r, much) {
    for (let j = max(0, ceil(cy - r)); j <= min(ROWS - 1, cy + r); j++) for (let i = max(0, ceil(cx - r)); i <= min(cols - 1, cx + r); i++)
      if ((i - cx) ** 2 + (j - cy) ** 2 < r * r) scent[j * cols + i] += much;
  }
  function spread() {
    for (let j = 0; j < ROWS; j++) {
      const row = j * cols;
      for (let i = 0; i < cols; i++) blur[row + i] = (scent[row + max(0, i - 1)] + scent[row + i] * 2 + scent[row + min(cols - 1, i + 1)]) * .25;
    }
    for (let j = 0; j < ROWS; j++) {
      const row = j * cols, up = max(0, j - 1) * cols, down = min(ROWS - 1, j + 1) * cols;
      for (let i = 0; i < cols; i++) scent[row + i] = min(30, (blur[up + i] + blur[row + i] * 2 + blur[down + i]) * .25 * .86);
    }
  }
  slime.reset();
  return slime;
}

export function slime(canvas, options = {}) {
  let mould, u = 1, U = 1;   // pixels to a cell, down and across
  return dust(canvas, {
    settle: 240,
    begin(w, h) { mould ??= createSlime({...options, wide: w * ROWS / h}); mould.fit(w * ROWS / h); u = h / ROWS; U = w / mould.cols; },
    reset() { mould.reset(); },
    step(dt, {hand}, sheet) {
      mould.hand = within(hand, u); if (mould.hand) mould.hand.x = hand.x / U;
      mould.step(dt); sheet.fade(.88 ** (dt * 60));
      const {x, y, count, cols, scent} = mould, k = .2 * dt * 60;
      sheet.grain(1.3);
      for (let i = 0; i < count; i++) {
        // Busy veins glow in the second and third colours; lone scouts keep the first.
        const s = min(1, scent[floor(y[i]) * cols + floor(x[i])] / 7);
        sheet.mark(x[i] * U, y[i] * u, k * (1 - s), k * s * (1.3 - s), k * s * s);
      }
    }
  });
}
