// Particle life. Five kinds of grain, and one small table saying how strongly each kind is drawn to or
// pushed from each other kind. The pull need not be mutual, so clusters form, chase, swallow and split.
// The table wanders slowly, so no arrangement lasts. A moving hand drags grains along in its wake.
import {dust, within, seeded} from "./clock.js";

const {sqrt, floor, min, max, ceil, hypot, sin, abs} = Math;
const KINDS = 5, REACH = 10, CORE = .3, TICK = 1 / 50;
// How much of each of the palette's three art colours a kind wears.
const COATS = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.6, .4, 0], [0, .45, .55]];

/** The world is 100 units high. `crowd` is grains for each 100 by 100 units. */
export function createLife({seed = "pond", wide = 160, crowd = 1500} = {}) {
  const tall = 100, count = min(4200, round5(crowd * max(.6, wide / 100)));
  const x = new Float32Array(count), y = new Float32Array(count), vx = new Float32Array(count), vy = new Float32Array(count);
  const kind = new Uint8Array(count), rules = new Float32Array(KINDS * KINDS), base = new Float32Array(KINDS * KINDS);
  // Neighbours lie side by side in these copies, which is much quicker to read.
  const px = new Float32Array(count), py = new Float32Array(count), pk = new Uint8Array(count);
  let start = new Int32Array(1), order = new Int32Array(count), cell = new Int32Array(count), owed = 0, time = 0;
  const life = {
    count, tall, wide, x, y, vx, vy, kind, rules, hand: null,
    reset() {
      const r = seeded(seed);
      for (let a = 0; a < KINDS; a++) for (let b = 0; b < KINDS; b++)
        // Each kind clings a little to itself and chases the next, which is what makes things that travel.
        base[a * KINDS + b] = a === b ? .12 + r() * .3 : b === (a + 1) % KINDS ? .25 + r() * .4 : b === (a + 4) % KINDS ? -.2 - r() * .3 : r() * 1.1 - .6;
      rules.set(base);
      for (let i = 0; i < count; i++) { x[i] = r() * life.wide; y[i] = r() * tall; vx[i] = vy[i] = 0; kind[i] = i % KINDS; }
      owed = time = 0;
    },
    /** Change the width of the world and keep every grain inside it. */
    fit(w) { const k = w / life.wide; life.wide = w; if (k !== 1) for (let i = 0; i < count; i++) x[i] = min(x[i] * k, w * .99999); },
    step(dt) { for (owed = min(owed + dt, TICK * 4); owed >= TICK; owed -= TICK) tick(); }
  };
  function tick() {
    time += TICK;
    for (let n = 0; n < rules.length; n++) rules[n] = base[n] + .22 * sin(time * (.11 + .013 * n) + n * 2.4);
    const W = life.wide, cols = max(1, floor(W / REACH)), rows = max(1, floor(tall / REACH)), cw = W / cols, ch = tall / rows;
    if (start.length < cols * rows + 1) start = new Int32Array(cols * rows + 1);
    start.fill(0);
    for (let i = 0; i < count; i++) { const c = min(cols - 1, floor(x[i] / cw)) + cols * min(rows - 1, floor(y[i] / ch)); cell[i] = c; start[c + 1]++; }
    for (let c = 0; c < cols * rows; c++) start[c + 1] += start[c];
    for (let i = count - 1; i >= 0; i--) { const k = --start[cell[i] + 1]; order[k] = i; px[k] = x[i]; py[k] = y[i]; pk[k] = kind[i]; }
    // start[c + 1] is now where cell c begins; it ends where the next one begins.
    const end = c => c + 2 <= cols * rows ? start[c + 2] : count, h = life.hand;
    for (let m = 0; m < count; m++) {
      const i = order[m], X = px[m], Y = py[m], cx = cell[i] % cols, cy = floor(cell[i] / cols), row = pk[m] * KINDS;
      let fx = 0, fy = 0, ax = 0, ay = 0, n = 0;
      // In a narrow world a neighbouring cell can be the same cell; look at each only once.
      for (let dy = rows > 2 ? -1 : 0; dy < min(2, rows); dy++) for (let dx = cols > 2 ? -1 : 0; dx < min(2, cols); dx++) {
        const c = (cx + dx + cols) % cols + cols * ((cy + dy + rows) % rows);
        for (let k = start[c + 1], last = end(c); k < last; k++) {
          let ex = px[k] - X, ey = py[k] - Y;
          if (ex > W / 2) ex -= W; else if (ex < -W / 2) ex += W;
          if (ey > tall / 2) ey -= tall; else if (ey < -tall / 2) ey += tall;
          const dd = ex * ex + ey * ey;
          if (dd >= REACH * REACH || dd < 1e-6) continue;
          const d = sqrt(dd), q = d / REACH;
          // Too close always pushes apart. Further out, the table decides.
          if (q < CORE) { const f = (q / CORE - 1) * 3.4 / d; fx += ex * f; fy += ey * f; n++; continue; }
          const f = rules[row + pk[k]] * (1 - abs(2 * q - 1 - CORE) / (1 - CORE)) / d;
          ax += ex * f; ay += ey * f; n++;
        }
      }
      // In a crush the pull weakens, so a cluster stays a cluster and never becomes a dot.
      const ease = n > 30 ? (30 / n) ** 1.5 : 1;
      fx += ax * ease; fy += ay * ease;
      if (h && h.k > .01) {
        const ex = X - h.x, ey = Y - h.y, d = hypot(ex, ey) + .01, near = max(0, 1 - d / 24) * h.k;
        // Room right under the hand, and a wake behind it.
        fx += (ex / d * max(0, 1 - d / 11) * 34 * h.k) + h.vx * near * .16; fy += (ey / d * max(0, 1 - d / 11) * 34 * h.k) + h.vy * near * .16;
      }
      vx[i] = vx[i] * .86 + fx * .62; vy[i] = vy[i] * .86 + fy * .62;
    }
    for (let i = 0; i < count; i++) {
      x[i] += vx[i] * TICK * 2.1; y[i] += vy[i] * TICK * 2.1;
      x[i] = ((x[i] % W) + W) % W; y[i] = ((y[i] % tall) + tall) % tall;
    }
  }
  life.reset();
  return life;
}
const round5 = n => ceil(n / KINDS) * KINDS;

export function life(canvas, options = {}) {
  let world, u = 1;
  return dust(canvas, {
    settle: 200,
    begin(w, h) { u = h / 100; world ??= createLife({...options, wide: w / u}); world.fit(w / u); },
    reset() { world.reset(); },
    step(dt, {hand}, sheet) {
      world.hand = within(hand, u);
      world.step(dt); sheet.fade(.84 ** (dt * 60));
      const {x, y, kind, count} = world, k = .34 * dt * 60;
      sheet.grain(max(2.4, .85 * u));
      for (let i = 0; i < count; i++) {
        const [a, b, c] = COATS[kind[i]];
        sheet.mark(x[i] * u, y[i] * u, a * k, b * k, c * k);
      }
    }
  });
}
