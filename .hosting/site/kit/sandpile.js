// An Abelian sandpile: a grain dropped on the middle of an odd square grid topples to its four
// neighbours whenever four gather, and grains off the edge fall into `lost`. The stable pile
// forms a four-tone symmetric mosaic; in auto mode a grain lands only once the last avalanche is
// over, and the cells that are full topple together, so an avalanche is seen spreading as a lit wave.
import {plate, within, mix, rgba} from "./clock.js";

const {min, max, exp} = Math, TAU = 2 * Math.PI;
const GRAINS = 11000, POUR = 4, WAVE = 36;

export function createSandpile({size = 97, auto = true} = {}) {
  if (!(size % 2)) size++;
  const n = size, N = n * n, mid = n >> 1, grid = new Int32Array(N), heat = new Float32Array(N);
  const queue = new Int32Array(N), inq = new Uint8Array(N);
  let head = 0, tail = 0, count = 0, pour = 0, beat = 0;
  const enq = i => { if (!inq[i]) { inq[i] = 1; queue[tail] = i; tail = (tail + 1) % N; count++; } };
  const pop = () => { const i = queue[head]; head = (head + 1) % N; count--; inq[i] = 0; return i; };
  const topple = i => {
    const x = i % n, y = (i - x) / n;
    grid[i] -= 4; heat[i] = 1;
    if (x) { const j = i - 1; if (++grid[j] >= 4) enq(j); } else pile.lost++;
    if (x < n - 1) { const j = i + 1; if (++grid[j] >= 4) enq(j); } else pile.lost++;
    if (y) { const j = i - n; if (++grid[j] >= 4) enq(j); } else pile.lost++;
    if (y < n - 1) { const j = i + n; if (++grid[j] >= 4) enq(j); } else pile.lost++;
    if (grid[i] >= 4) enq(i);
  };
  const pile = {
    size: n, grid, heat, auto, lost: 0,
    /** Where the next grain lands, as [x, y], and how eagerly they come. Empty means the middle. */
    aim: null, haste: 1,
    /** Cells still waiting to topple. */
    get waiting() { return count; },
    drop(x, y, add = 1) {
      const i = min(n - 1, max(0, y | 0)) * n + min(n - 1, max(0, x | 0));
      grid[i] += add; if (grid[i] >= 4) enq(i);
    },
    settle() {
      head = tail = count = 0; inq.fill(0);
      for (let i = 0; i < N; i++) if (grid[i] >= 4) enq(i);
      while (count) topple(pop());
    },
    reset() {
      grid.fill(0); heat.fill(0); inq.fill(0); head = tail = count = pour = beat = 0; pile.lost = 0;
    },
    step(dt) {
      const fade = exp(-dt * 2.8);
      for (let i = 0; i < N; i++) heat[i] *= fade;
      if (!pile.auto) return;
      if (!count && (pour += dt * POUR * pile.haste) >= 1) { pour = 0; pile.drop(...pile.aim ?? [mid, mid]); }
      // Each beat topples the cells that were full when it began, so a wave keeps its speed at any size.
      for (beat = min(4, beat + dt * WAVE); beat >= 1; beat--) for (let k = count; k > 0; k--) topple(pop());
    }
  };
  return pile;
}

/** Draw the pile on a canvas. Returns pause, single-step and restart controls. */
export function sandpile(canvas, options = {}) {
  const pile = createSandpile(options), n = pile.size, m = n >> 1, W2 = n * 2;
  let running = true, warmed = false;
  const off = new OffscreenCanvas(W2, W2), octx = off.getContext("2d");
  const img = new ImageData(new Uint8ClampedArray(W2 * W2 * 4), W2, W2), d = img.data;
  const put = (q, r, g, b) => { d[q] = r; d[q + 1] = g; d[q + 2] = b; d[q + 3] = 255; };
  const warm = () => { pile.reset(); pile.drop(m, m, options.grains ?? GRAINS); pile.settle(); pile.heat.fill(0); warmed = true; };
  const view = plate(canvas, (g, {w, h, dt, hand, pigment}) => {
    if (!warmed) warm();
    const light = !pigment.dark, {paper, ground, ink, accent, art, muted, sky} = pigment;
    const bg = light ? mix(ground, paper, .5) : mix(ground, paper, .3);
    g.fillStyle = rgba(bg); g.fillRect(0, 0, w, h);
    // Ground: fine ruled engraving and faint guide rings under the inlaid panel.
    g.beginPath();
    for (let yy = 3; yy < h; yy += 6) { g.moveTo(0, yy); g.lineTo(w, yy); }
    g.lineWidth = .6; g.strokeStyle = rgba(mix(muted, bg, .35), light ? .15 : .12); g.stroke();
    const side = min(h * .94, w * .94), ox = (w - side) / 2, oy = (h - side) / 2, R = side / 2;
    // Grains fall in the middle, or faster wherever a hand is over the pile.
    const col = Math.floor((hand.x - ox) / side * n), row = Math.floor((hand.y - oy) / side * n);
    const over = hand.k > .2 && col >= 0 && row >= 0 && col < n && row < n;
    pile.aim = over ? [col, row] : null; pile.haste = over ? 1 + 9 * hand.k : 1;
    if (running && dt) pile.step(dt);
    g.beginPath();
    for (let k = 1; k <= 3; k++) { g.moveTo(w / 2 + R * (1 + k * .13), h / 2); g.arc(w / 2, h / 2, R * (1 + k * .13), 0, TAU); }
    g.lineWidth = .8; g.strokeStyle = rgba(mix(muted, bg, .25), light ? .3 : .26); g.stroke();
    // Four stone tones from the palette; lit cells are pulled towards the accent.
    const tone = [
      light ? mix(paper, ground, .25) : mix(ground, paper, .55),
      mix(ground, art[0], light ? .22 : .2),
      mix(ground, art[0], light ? .52 : .7),
      light ? mix(art[0], ink, .7) : mix(art[0], ink, .72)
    ];
    const hiK = light ? paper : ink, shK = light ? ink : ground;
    const hi = tone.map(c => mix(c, hiK, light ? .2 : .1)), sh = tone.map(c => mix(c, shK, light ? .14 : .34));
    const hot = light ? mix(accent, ink, .1) : mix(accent, sky[0], .15);
    const {grid, heat} = pile;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, k = min(3, grid[i]), l = min(1, heat[i]) * .78;
      const t = tone[k], b = hi[k], s = sh[k];
      const R0 = t[0] + (hot[0] - t[0]) * l, G0 = t[1] + (hot[1] - t[1]) * l, B0 = t[2] + (hot[2] - t[2]) * l;
      let q = (y * 2 * W2 + x * 2) * 4;
      if (!k) {   // an empty cell lies flat
        put(q, R0, G0, B0); put(q + 4, R0, G0, B0); q += W2 * 4; put(q, R0, G0, B0); put(q + 4, R0, G0, B0);
        continue;
      }
      const R1 = b[0] + (hot[0] - b[0]) * l, G1 = b[1] + (hot[1] - b[1]) * l, B1 = b[2] + (hot[2] - b[2]) * l;
      const R2 = s[0] + (hot[0] - s[0]) * l, G2 = s[1] + (hot[1] - s[1]) * l, B2 = s[2] + (hot[2] - s[2]) * l;
      // A two-by-two bevel per tessera: light at the top-left, shadow at the bottom-right.
      put(q, R1, G1, B1); put(q + 4, R0, G0, B0);
      q += W2 * 4; put(q, R0, G0, B0); put(q + 4, R2, G2, B2);
    }
    octx.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(off, ox, oy, side, side);
    // A hairline rule sets the panel off the ground like a plate mark.
    g.strokeStyle = rgba(mix(ink, bg, .25), light ? .5 : .42); g.lineWidth = 1;
    g.strokeRect(ox - 4, oy - 4, side + 8, side + 8);
  }, {pose: options.pose ?? 1});
  return {
    ...view,
    get running() { return running; },
    set running(on) { running = on; },
    step() { pile.step(1 / 40); view.redraw(); },
    restart() { warm(); view.redraw(); }
  };
}
