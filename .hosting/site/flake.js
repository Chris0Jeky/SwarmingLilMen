// A snow crystal on a small honeycomb, after Reiter's model (2005): a cell with ice in it or beside it keeps its water and
// gains a little, and all other water spreads from cell to cell. A hand over the drawing is a gust, which starves the flats
// so that the arms branch. A finished crystal rests a while, fades, and the next one grows in other weather.
import {plate, mix, rgba} from "./kit/clock.js";

const {min, max, sqrt, sin, cos} = Math, TAU = 2 * Math.PI;
const WAYS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const AIR = [[.7, .0001, 8], [.4, .01, 28], [.55, .00001, 17], [.45, .003, 26]];   // how damp the air is, how fast ice draws water in, steps a second

export function createFlake({radius = 44} = {}) {
  const n = 2 * radius + 3, half = radius + 1, N = n * n, water = new Float64Array(N), next = new Float64Array(N), near = new Uint8Array(N), born = new Int32Array(N);
  const cells = [], step1 = WAYS.map(([q, r]) => r * n + q);
  for (let r = -radius; r <= radius; r++) for (let q = -radius; q <= radius; q++) if ((q * q + q * r + r * r) <= radius * radius) cells.push({i: (r + half) * n + q + half, x: q + r / 2, y: r * sqrt(3) / 2});
  const flake = {
    cells, water, born, steps: 0, kind: 0, reach: 0,
    seed(kind) { flake.kind = kind % AIR.length; flake.steps = 0; flake.reach = 0; water.fill(AIR[flake.kind][0]); born.fill(0); water[half * n + half] = 1; born[half * n + half] = 1; },
    /** One step. `gust` from 0 to 1 cuts off the slow supply that fills the gaps. */
    step(gust = 0) {
      const gain = AIR[flake.kind][1] * (1 - gust); flake.steps++;
      for (const {i} of cells) { near[i] = water[i] >= 1 ? 1 : 0; for (const k of step1) if (water[i + k] >= 1) near[i] = 1; }
      for (const {i} of cells) {
        let sum = 0; for (const k of step1) if (!near[i + k]) sum += water[i + k];
        next[i] = near[i] ? water[i] + gain + sum / 12 : water[i] / 2 + sum / 12;
      }
      for (const {i, x, y} of cells) { water[i] = next[i]; if (!born[i] && next[i] >= 1) { born[i] = flake.steps; flake.reach = max(flake.reach, sqrt(x * x + y * y)); } }
    }
  };
  flake.seed(0); return flake;
}

/** Draw it on a canvas. The first crystal is nearly grown when the page opens. */
export function flake(canvas, {radius = 44} = {}) {
  const ice = createFlake({radius}), full = radius * .86; let rest = 0, owed = 0, turn = 0, first = true;
  return plate(canvas, (g, {w, h, dt, hand, pigment}) => {
    if (first) { first = false; while (ice.reach < full * .8 && ice.steps < 4000) ice.step(); }
    owed = min(6, owed + dt * AIR[ice.kind][2]); turn += dt * .02;
    for (; owed >= 1; owed--) if (ice.reach < full && ice.steps < 4000) ice.step(min(1, hand.k)); else if ((rest += 1 / AIR[ice.kind][2]) > 7) { rest = 0; ice.seed(ice.kind + 1); }
    const {ground, paper, ink, art, dark} = pigment, back = mix(ground, paper, dark ? .1 : .4), size = min(w, h) * .47 / full, fade = rest > 5.5 ? max(0, (7 - rest) / 1.5) : 1;
    g.fillStyle = rgba(back); g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, max(w, h) * .6); glow.addColorStop(0, rgba(art[0], .28)); glow.addColorStop(1, rgba(art[0], 0)); g.fillStyle = glow; g.fillRect(0, 0, w, h);
    // four tones of ice: brighter where it is older, or has drawn in more water
    const tones = [.35, .6, .82, 1].map(k => mix(mix(art[0], back, .35), ink, dark ? k : k * .75)), paths = tones.map(() => new Path2D()), c = cos(turn), s = sin(turn), R = size * .61;
    for (const {i, x, y} of ice.cells) {
      if (!ice.born[i]) continue;
      const p = paths[min(3, max((ice.water[i] - 1) * 4, 3.4 * (1 - ice.born[i] / ice.steps)) | 0)], cx = w / 2 + (x * c - y * s) * size, cy = h / 2 + (x * s + y * c) * size;
      for (let k = 0; k < 6; k++) { const a = turn + (k + .5) * TAU / 6, px = cx + cos(a) * R, py = cy + sin(a) * R; if (k) p.lineTo(px, py); else p.moveTo(px, py); }
      p.closePath();
    }
    paths.forEach((p, k) => { g.fillStyle = rgba(tones[k], fade * (.62 + k * .12)); g.fill(p); });
  }, {every: 1 / 20});
}
