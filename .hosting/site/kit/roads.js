// Roads between lit towns. The grains are the slime mould's from slime.js; here its meals stay where they are, and
// each one is drawn as a town with its lamps. A hand lays a trail that the roads bend to.
import {createSlime} from "./slime.js";
import {dust, within, seeded} from "./clock.js";

const {sin, cos, PI, floor, min, max, sqrt, atan2} = Math;
const ROWS = 240, LAMPS = 130;
// Towns as shares of the picture, far enough apart that a road between any two can be seen.
const TOWNS = [[.12, .3], [.3, .72], [.4, .2], [.56, .5], [.72, .82], [.78, .22], [.92, .56]];
// The first grains walk between these, so the roads start out straight and are kept by whoever follows.
const WAYS = [[0, 1], [0, 2], [1, 3], [2, 3], [2, 5], [3, 4], [3, 5], [4, 6], [5, 6]];

export function roads(canvas, {seed = "roads", crowd = 5200} = {}) {
  let mould, u = 1, U = 1;
  const r = seeded(seed), lamps = TOWNS.map(() => Array.from({length: LAMPS}, () => { const d = 26 * r() * sqrt(r()), q = 2 * PI * r(); return [cos(q) * d, sin(q) * d, .3 + .7 * r()]; }));
  const place = () => mould.food.forEach((f, i) => { f.x = max(6, min(mould.cols - 6, TOWNS[i][0] * mould.cols)); f.y = TOWNS[i][1] * ROWS; });
  function setOut() {
    place(); const {x, y, a, count, food} = mould, go = seeded(seed + " ways");
    for (let i = 0; i < count; i++) {
      const [m, n] = WAYS[i % WAYS.length].map(k => food[k]), t = go(), way = atan2(n.y - m.y, n.x - m.x);
      x[i] = m.x + (n.x - m.x) * t; y[i] = m.y + (n.y - m.y) * t; a[i] = way + (i & 8 ? PI : 0) + (go() - .5) * .3;
    }
  }
  /** A town smells stronger than a meal does, so roads run through it and not past it. */
  function feed() {
    const {scent, cols, food} = mould;
    for (const f of food) for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const c = floor(f.y + j) * cols + floor(f.x + i), d = i * i + j * j; if (d < 26 && c >= 0 && c < scent.length) scent[c] += .5 * (1 - d / 26);
    }
  }
  return dust(canvas, {
    settle: 420,
    begin(w, h) {
      const wide = w * ROWS / h; u = h / ROWS;
      if (mould) { mould.fit(wide); place(); } else { mould = createSlime({seed, crowd, meals: TOWNS.length, wide}); setOut(); }
      U = w / mould.cols;
    },
    reset() { mould.reset(); setOut(); },
    step(dt, {hand}, sheet) {
      mould.hand = within(hand, u); if (mould.hand) mould.hand.x = hand.x / U;
      mould.step(dt); place(); feed(); sheet.fade(.88 ** (dt * 60));
      const {x, y, count, cols, scent, food} = mould, k = .2 * dt * 60;
      sheet.grain(1.3);
      for (let i = 0; i < count; i++) {
        // Only the busy ways are lit: a grain on its own is somebody walking in the dark.
        const s = min(1, scent[floor(y[i]) * cols + floor(x[i])] / 6);
        sheet.mark(x[i] * U, y[i] * u, k * .16 * (1 - s), k * s * (1.5 - s), k * s * s * 1.2);
      }
      for (let i = 0; i < food.length; i++) for (const [a, b, much] of lamps[i]) sheet.mark((food[i].x + a) * U, (food[i].y + b) * u, 0, k * .9 * much, k * .9 * much);
    }
  });
}
