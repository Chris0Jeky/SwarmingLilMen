// A flock over open sky. Each bird sees only its nearest neighbours and follows three rules:
// keep some space, match their heading, stay together. The pointer is a hawk.
import {plate, mix, rgba, seeded} from "./clock.js";

const {sin, cos, PI, hypot, sqrt, floor, min, max, ceil} = Math;
const ears = new WeakMap();
const SIGHT = 7;   // How far a bird sees, in units. The world is `tall` units high and as wide as the canvas allows.

/** roost is where the flock keeps to, as shares of the width and height. A smaller `tall` is a closer view. */
export function createFlock({count = 900, seed = "dusk", wide = 220, tall = 100, roost = [.5, .39]} = {}) {
  const x = new Float32Array(count), y = new Float32Array(count), z = new Float32Array(count);
  const vx = new Float32Array(count), vy = new Float32Array(count);
  // Distances and speeds below were tuned for a world 100 units high. A closer view flies slower and turns sooner.
  const scale = tall / 100, pace = scale ** .6;
  let cells = new Int32Array(0), next = new Int32Array(count), time = 0;
  const flock = {
    count, x, y, z, vx, vy, wide, tall,
    rules: {space: .5, follow: .5, together: .5},
    hawk: null,
    /** The birds that the first bird saw at the last step. */
    peers: [],
    reset() {
      const again = seeded(seed);
      for (let i = 0; i < count; i++) {
        const a = again() * 2 * PI, q = again() ** .5 * 24 * scale;
        x[i] = flock.wide * (roost[0] - .08) + q * 1.7 * cos(a); y[i] = tall * (roost[1] + .03) + q * .7 * sin(a); z[i] = again();
        vx[i] = (16 + again() * 8) * pace; vy[i] = (again() * 10 - 5) * pace;
      }
      time = 0;
    },
    step(dt) {
      time += dt;
      const W = flock.wide, cols = ceil(W / SIGHT) + 2, rows = ceil(tall / SIGHT) + 2;
      if (cells.length < cols * rows) cells = new Int32Array(cols * rows);
      cells.fill(-1);
      const cellOf = i => min(cols - 1, max(0, floor(x[i] / SIGHT) + 1)) + cols * min(rows - 1, max(0, floor(y[i] / SIGHT) + 1));
      for (let i = 0; i < count; i++) { const c = cellOf(i); next[i] = cells[c]; cells[c] = i; }
      const {space, follow, together} = flock.rules;
      // The roost drifts, so the flock keeps wheeling rather than settling.
      const rx = W * (roost[0] + .15 * sin(time * .31)), ry = tall * (roost[1] + .1 * sin(time * .47 + 1));
      const near = 2.6 + space * 3, h = flock.hawk;
      flock.peers.length = 0;
      for (let i = 0; i < count; i++) {
        let n = 0, sx = 0, sy = 0, ax = 0, ay = 0, px = 0, py = 0;
        const c = cellOf(i);
        for (let dy = -cols; dy <= cols; dy += cols) for (let dx = -1; dx <= 1; dx++) {
          const cell = c + dx + dy;
          if (cell < 0 || cell >= cols * rows) continue;
          let seen = 0;
          for (let j = cells[cell]; j >= 0 && seen < 9; j = next[j], seen++) {
            if (j === i) continue;
            const ex = x[j] - x[i], ey = y[j] - y[i], ez = (z[j] - z[i]) * 5, dd = ex * ex + ey * ey + ez * ez;
            if (dd > SIGHT * SIGHT) continue;
            const d = sqrt(dd);   // Much quicker than hypot, in the one loop where that shows.
            if (!i) flock.peers.push(j);
            n++; ax += vx[j]; ay += vy[j]; px += ex; py += ey;
            if (d < near) { const k = (near - d) / (d + .15); sx -= ex * k; sy -= ey * k; }
          }
        }
        // Nothing pulls inside the roost's own oval, so the flock can spread and fold there.
        const ox = rx - x[i], oy = ry - y[i], out = max(0, 1 - 1 / (hypot(ox / 44, oy / 19) / scale + .001));
        let fx = ox * out * .9 / scale, fy = oy * out * 1.5 / scale;
        if (n) {
          fx += sx * (6 + 16 * space) + (ax / n - vx[i]) * 4.4 * follow + px / n * (.5 + 5 * together);
          fy += sy * (6 + 16 * space) + (ay / n - vy[i]) * 4.4 * follow + py / n * (.5 + 5 * together);
        }
        if (h) {
          const ex = x[i] - h.x, ey = y[i] - h.y, d = hypot(ex, ey) + .01;
          if (d < 24) { const k = (24 - d) / 24 * 260 * pace / d; fx += ex * k; fy += ey * k; }
        }
        const rim = 12 * scale, low = tall * Math.max(.64, roost[1] + .25);
        if (x[i] < rim) fx += (rim - x[i]) * 6;
        if (x[i] > W - rim) fx -= (x[i] - W + rim) * 6;
        if (y[i] > low) fy -= (y[i] - low) * 5;
        if (y[i] < rim) fy += (rim - y[i]) * 7;
        vx[i] += fx * dt; vy[i] += fy * dt;
        const s = hypot(vx[i], vy[i]) || 1, want = min(34 * pace, max(15 * pace, s));
        vx[i] *= want / s; vy[i] *= want / s;
      }
      for (let i = 0; i < count; i++) { x[i] += vx[i] * dt; y[i] += vy[i] * dt; }
    }
  };
  flock.reset();
  return flock;
}

/** Draw a flock on a canvas. The returned controls can pause, restart and change its rules.
    watch: true follows one bird and shows what it sees: its circle of sight and the neighbours inside it. */
export function flock(canvas, options = {}) {
  const birds = createFlock(options);
  let running = true, warmed = false;
  // The pointer frightens the birds. Call startle(event) when something else lies over the canvas.
  const startle = e => {
    if (!e) { birds.hawk = null; return; }
    const box = canvas.getBoundingClientRect(), u = box.height / birds.tall;
    birds.hawk = {x: (e.clientX - box.x) / u, y: (e.clientY - box.y) / u};
  };
  ears.get(canvas)?.abort();   // a second flock on one canvas replaces the first
  const mine = new AbortController(), hear = {passive: true, signal: mine.signal};
  ears.set(canvas, mine);
  for (const near of ["pointermove", "pointerdown"]) canvas.addEventListener(near, startle, hear);
  for (const end of ["pointerleave", "pointercancel"]) canvas.addEventListener(end, () => startle(null), hear);
  const warm = () => { for (let i = 0; i < 110; i++) birds.step(1 / 24); warmed = true; };

  const view = plate(canvas, (g, {w, h, dt, pigment}) => {
    const u = h / birds.tall, k = w / u / birds.wide;
    birds.wide = w / u;
    // A new shape keeps the flock in view, even while motion is stopped.
    if (warmed && k !== 1) for (let i = 0; i < birds.count; i++) birds.x[i] *= k;
    if (!warmed) { birds.reset(); warm(); }
    if (running && dt) birds.step(dt);
    const tone = pigment.dark ? mix(pigment.ink, pigment.sky[0], .35) : mix(pigment.ink, pigment.sky[2], .12);
    g.lineCap = "round";
    // Three depths, so the far side of the flock is finer and paler.
    for (let layer = 0; layer < 3; layer++) {
      g.beginPath();
      for (let i = 0; i < birds.count; i++) {
        if (floor(birds.z[i] * 2.999) !== layer) continue;
        const s = hypot(birds.vx[i], birds.vy[i]) || 1, l = (.3 + .13 * layer) * u;
        const ex = birds.vx[i] / s * l, ey = birds.vy[i] / s * l, px = birds.x[i] * u, py = birds.y[i] * u;
        g.moveTo(px - ex, py - ey); g.lineTo(px + ex, py + ey);
      }
      g.lineWidth = max(.7, (.15 + .07 * layer) * u);
      g.strokeStyle = rgba(tone, .5 + .22 * layer);
      g.stroke();
    }
    if (options.watch) look(g, u, pigment);
  });
  // One bird's view: the ring is how far it sees, and the lines reach the birds it is following.
  function look(g, u, pigment) {
    const {x, y, vx, vy} = birds, me = 0, s = hypot(vx[me], vy[me]) || 1;
    const tone = pigment.accent, X = x[me] * u, Y = y[me] * u;
    g.beginPath(); g.arc(X, Y, SIGHT * u, 0, 2 * PI);
    g.fillStyle = rgba(tone, .1); g.fill();
    g.lineWidth = 1.2; g.strokeStyle = rgba(tone, .9); g.stroke();
    g.beginPath();
    for (const j of birds.peers) { g.moveTo(X, Y); g.lineTo(x[j] * u, y[j] * u); }
    g.lineWidth = .9; g.strokeStyle = rgba(tone, .6); g.stroke();
    g.beginPath();
    g.moveTo(X - vx[me] / s * .62 * u, Y - vy[me] / s * .62 * u); g.lineTo(X + vx[me] / s * .62 * u, Y + vy[me] / s * .62 * u);
    g.lineWidth = .42 * u; g.strokeStyle = rgba(tone); g.stroke();
  }
  return {
    ...view, rules: birds.rules, startle,
    stop() { mine.abort(); view.stop(); },
    get running() { return running; },
    set running(on) { running = on; },
    step() { birds.step(1 / 20); view.redraw(); },
    restart() { birds.reset(); warm(); view.redraw(); }
  };
}
