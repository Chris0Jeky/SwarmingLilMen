// Lanes. Two crowds walk through each other. Nobody is told to keep to a side: each person looks a few seconds
// ahead and leans away from the bumps that are about to happen. Following someone who walks your way brings the
// fewest bumps, so lanes form, and nobody painted them. A hand is someone standing in the way.
import {dust, plate, within, mix, rgba, seeded} from "./clock.js";

const {sqrt, exp, min, max, floor, ceil, hypot, sin, PI, abs} = Math, TAU = 2 * PI;
const TICK = 1 / 30, REACH = 4.5, AHEAD = 3, BODY = .27;

/** A walkway in metres, `tall` from side to side. It has no ends: who leaves on the right comes back on the left. */
export function createLanes({seed = "concourse", wide = 18, tall = 12, crowd = .46, hurry = 1.3} = {}) {
  const people = w => min(900, max(8, ceil(crowd * w * tall))), most = people(wide);
  const x = new Float32Array(most), y = new Float32Array(most), vx = new Float32Array(most), vy = new Float32Array(most);
  const fx = new Float32Array(most), fy = new Float32Array(most), way = new Int8Array(most), pace = new Float32Array(most), next = new Int32Array(most);
  let heads = new Int32Array(1), r, owed = 0, time = 0;
  const lanes = {
    count: most, x, y, vx, vy, way, wide, tall, hand: null, hurry,
    /** How far people walk among their own kind: 0 when mixed at random, 1 when every lane is pure. */
    get order() {
      let sum = 0;
      for (let i = 0; i < most; i++) {
        let same = 0, all = 0;
        for (let j = 0; j < most; j++) if (j !== i && abs(y[j] - y[i]) < .45) { all++; same += way[j] === way[i]; }
        sum += all ? ((2 * same - all) / all) ** 2 - 1 / all : 0;
      }
      return max(0, sum / most);
    },
    reset() {
      r = seeded(seed); owed = time = 0;
      // Spread evenly with a little disorder, so that nobody starts inside anybody.
      const cols = ceil(sqrt(most * lanes.wide / tall)), rows = ceil(most / cols);
      for (let i = 0; i < most; i++) {
        x[i] = ((i % cols) + .5 + (r() - .5) * .5) / cols * lanes.wide; y[i] = .5 + (floor(i / cols) + .5 + (r() - .5) * .5) / rows * (tall - 1);
        way[i] = i % 2 ? 1 : -1; pace[i] = .85 + r() * .3; vx[i] = way[i] * hurry * pace[i]; vy[i] = 0;
      }
      for (let i = most - 1; i > 0; i--) { const j = floor(r() * (i + 1)), k = way[i]; way[i] = way[j]; way[j] = k; }
      for (let i = 0; i < most; i++) vx[i] = way[i] * hurry * pace[i];
    },
    /** Whether this many people still suit a walkway of another length. If not, make a new crowd. */
    suits: w => abs(people(w) / most - 1) < .25,
    fit(w) { const k = w / lanes.wide; lanes.wide = w; if (k !== 1) for (let i = 0; i < most; i++) x[i] = min(x[i] * k, w * .99999); },
    step(dt) { for (owed = min(owed + dt, TICK * 4); owed >= TICK; owed -= TICK) tick(); }
  };
  // The push on someone who will bump into a body of size R, at (ex, ey) from them, coming closer at (ux, uy).
  // It grows steeply as the moment of the bump comes nearer.
  let px = 0, py = 0;
  function push(ex, ey, ux, uy, R) {
    px = py = 0;
    const d = ex * ex + ey * ey;
    if (d < R * R) { const q = sqrt(d) + 1e-4, k = (R - q) * 60 / q; px = -ex * k; py = -ey * k; R = q * .99; }
    const a = ux * ux + uy * uy, b = ex * ux + ey * uy, c = d - R * R, under = b * b - a * c;
    if (under <= 0 || a < 1e-4) return;
    const root = sqrt(under), t = (b - root) / a;
    if (t <= 0 || t > 8) return;
    const s = max(t, .12), k = 1.5 * exp(-s / AHEAD) / (a * s * s) * (2 / s + 1 / AHEAD);
    px -= k * (ux - (b * ux - a * ex) / root); py -= k * (uy - (b * uy - a * ey) / root);
  }
  function tick() {
    time += TICK;
    const W = lanes.wide, cols = max(1, floor(W / REACH)), rows = max(1, floor(tall / REACH)), cw = W / cols, ch = tall / rows, h = lanes.hand;
    if (heads.length < cols * rows) heads = new Int32Array(cols * rows);
    heads.fill(-1);
    for (let i = 0; i < most; i++) { const c = min(cols - 1, floor(x[i] / cw)) + cols * min(rows - 1, max(0, floor(y[i] / ch))); next[i] = heads[c]; heads[c] = i; }
    for (let i = 0; i < most; i++) {
      const X = x[i], Y = y[i], U = vx[i], V = vy[i], cx = min(cols - 1, floor(X / cw)), cy = min(rows - 1, max(0, floor(Y / ch)));
      // Everyone means to walk straight on at their own pace, and sways a little.
      let ax = (way[i] * lanes.hurry * pace[i] - U) / .54, ay = (.09 * sin(time * 1.1 + i * 2.4) - V) / .54;
      for (let dy = max(0, cy - 1); dy <= min(rows - 1, cy + 1); dy++) for (let dx = cols > 2 ? -1 : 0; dx < min(2, cols); dx++)
        for (let j = heads[dy * cols + (cx + dx + cols) % cols]; j >= 0; j = next[j]) {
          if (j === i) continue;
          let ex = x[j] - X; const ey = y[j] - Y;
          if (ex > W / 2) ex -= W; else if (ex < -W / 2) ex += W;
          if (ex * ex + ey * ey > REACH * REACH) continue;
          push(ex, ey, U - vx[j], V - vy[j], 2 * BODY); ax += px; ay += py;
        }
      if (h && h.k > .02) { push(h.x - X, h.y - Y, U - h.vx, V - h.vy, BODY + .9 * h.k); ax += px; ay += py; }
      // The sides of the walkway.
      if (Y < .7) ay += (.7 - Y) * 16; else if (Y > tall - .7) ay -= (Y - tall + .7) * 16;
      const hard = hypot(ax, ay), k = hard > 14 ? 14 / hard : 1;
      fx[i] = ax * k; fy[i] = ay * k;
    }
    for (let i = 0; i < most; i++) {
      vx[i] += fx[i] * TICK; vy[i] += fy[i] * TICK;
      const s = hypot(vx[i], vy[i]), k = s > 2.4 ? 2.4 / s : 1;
      vx[i] *= k; vy[i] *= k;
      x[i] = (((x[i] + vx[i] * TICK) % W) + W) % W; if (x[i] >= W) x[i] = 0;
      y[i] = min(tall - .1, max(.1, y[i] + vy[i] * TICK));
    }
  }
  lanes.reset();
  return lanes;
}

/** The crowd seen from above at night, as lights that leave trails: one colour for each way. */
export function streams(canvas, options = {}) {
  const tall = options.tall ?? 24;
  let crowd, u = 1;
  return dust(canvas, {
    settle: 900,
    begin(w, h) { u = h / tall; const late = crowd && !crowd.suits(w / u); if (!crowd || late) crowd = createLanes({crowd: .5, ...options, tall, wide: w / u}); crowd.fit(w / u); return !!late; },
    reset() { crowd.reset(); },
    step(dt, {hand}, sheet) {
      crowd.hand = within(hand, u); crowd.step(dt); sheet.fade(.988 ** (dt * 60));
      const {x, y, vx, vy, way, count} = crowd, k = .34 * dt * 60;
      sheet.grain(max(1.8, .13 * u));
      for (let i = 0; i < count; i++) {
        const n = 2, fast = min(1, hypot(vx[i], vy[i]) / 1.5);
        for (let j = 0; j < n; j++) {
          const X = (x[i] - vx[i] * dt * j / n) * u, Y = (y[i] - vy[i] * dt * j / n) * u;
          if (way[i] > 0) sheet.mark(X, Y, k * .5, 0, 0); else sheet.mark(X, Y, 0, k * .16 * (1 - fast), k * .5 * fast);
        }
      }
    }
  });
}

/** The crowd as people: shoulders, a head, and a fading line behind each. Returns pause, single-step and restart controls. */
export function lanes(canvas, options = {}) {
  const tall = options.tall ?? 9, PAST = 26;
  let crowd, running = true, warmed = false, at = 0, beat = 0;
  let pastX, pastY;
  const remember = () => { at = (at + 1) % PAST; for (let i = 0; i < crowd.count; i++) { pastX[at * crowd.count + i] = crowd.x[i]; pastY[at * crowd.count + i] = crowd.y[i]; } };
  const go = dt => { crowd.step(dt); for (beat = min(.2, beat + dt); beat >= .07; beat -= .07) remember(); };
  const warm = () => { crowd.reset(); crowd.hand = null; at = beat = 0; for (let n = 0; n < PAST; n++) remember(); for (let n = 0; n < 700; n++) go(1 / 30); warmed = true; };
  const view = plate(canvas, (g, {w, h, dt, hand, pigment}) => {
    const u = h / tall, dark = pigment.dark, wide = w / u;
    if (!crowd?.suits(wide)) { crowd = createLanes({...options, tall, wide}); warmed = false; pastX = new Float32Array(crowd.count * PAST); pastY = new Float32Array(crowd.count * PAST); }
    if (wide !== crowd.wide) { const k = wide / crowd.wide; crowd.fit(wide); for (let i = 0; i < pastX.length; i++) pastX[i] *= k; }
    if (!warmed) warm();
    crowd.hand = within(hand, u);
    if (running && dt) go(dt);
    const {x, y, vx, vy, way, count} = crowd, W = crowd.wide;
    const bg = mix(pigment.ground, pigment.paper, dark ? .4 : .6);
    g.fillStyle = rgba(bg); g.fillRect(0, 0, w, h);
    // Paving: slabs set in courses.
    g.beginPath();
    for (let row = 0, yy = 0; yy <= h; yy += u * 1.5, row++) { g.moveTo(0, yy); g.lineTo(w, yy); for (let xx = (row % 2 ? .5 : 1.5) * u; xx < w; xx += u * 2) { g.moveTo(xx, yy); g.lineTo(xx, yy + u * 1.5); } }
    g.lineWidth = .7; g.strokeStyle = rgba(pigment.muted, dark ? .1 : .16); g.stroke();
    const coat = [mix(pigment.art[2], pigment.ink, dark ? .1 : .05), mix(pigment.art[0], pigment.ink, dark ? .1 : .05)];
    g.lineCap = "butt"; g.lineJoin = "round";
    // Where each has walked, fading in three steps.
    for (let part = 0; part < 3; part++) for (const side of [-1, 1]) {
      g.beginPath();
      const from = part * 8, to = from + 8;
      for (let i = 0; i < count; i++) if (way[i] === side) {
        let last = NaN;
        for (let n = from; n <= to; n++) {
          const p = ((at - n + PAST) % PAST) * count + i, X = pastX[p], Y = pastY[p];
          if (abs(X - last) < W / 2) g.lineTo(X * u, Y * u); else g.moveTo(X * u, Y * u);
          last = X;
        }
      }
      g.lineWidth = BODY * u * (.8 - part * .18); g.strokeStyle = rgba(coat[side > 0 ? 1 : 0], [.34, .2, .09][part]); g.stroke();
    }
    g.lineCap = "round";
    for (const side of [-1, 1]) {
      const body = coat[side > 0 ? 1 : 0];
      g.beginPath();
      for (let i = 0; i < count; i++) if (way[i] === side) {
        const s = hypot(vx[i], vy[i]) + 1e-6, c = s > .15 ? vx[i] / s : side, n = s > .15 ? vy[i] / s : 0, X = x[i] * u, Y = y[i] * u, wing = .17 * u;
        g.moveTo(X - n * wing, Y + c * wing); g.lineTo(X + n * wing, Y - c * wing);
      }
      g.lineWidth = .24 * u; g.strokeStyle = rgba(body); g.stroke();
      g.beginPath();
      for (let i = 0; i < count; i++) if (way[i] === side) { const X = x[i] * u, Y = y[i] * u, q = .105 * u; g.moveTo(X + q, Y); g.arc(X, Y, q, 0, TAU); }
      g.fillStyle = rgba(dark ? pigment.ground : pigment.paper); g.fill();
    }
    // Whoever stands in the way.
    if (running && dt && hand.k > .02) { g.beginPath(); g.arc(hand.x, hand.y, .9 * u * hand.k, 0, TAU); g.lineWidth = max(1, .05 * u); g.strokeStyle = rgba(pigment.accent, .8 * hand.k); g.stroke(); g.fillStyle = rgba(pigment.accent, .14 * hand.k); g.fill(); }
  }, {pose: options.pose ?? 1});
  return {
    ...view,
    get running() { return running; }, set running(on) { running = on; },
    step() { if (crowd) go(1 / 30); view.redraw(); },
    restart() { if (crowd) warm(); view.redraw(); }
  };
}
