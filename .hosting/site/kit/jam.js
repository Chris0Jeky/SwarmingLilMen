// Jam. One lane of cars on a road that joins up with itself. Every driver watches only the car in front and nobody
// does anything wrong, yet when there are enough of them a jam appears out of nothing and drifts backwards
// against the traffic. Each thread is one car: the road runs across, now is at the bottom and the past rises
// from it. Warm, bunched threads are cars that have almost stopped. A hand makes the cars under it brake.
import {plate, within, mix, rgba, seeded} from "./clock.js";

const {tanh, min, max, floor, round, abs} = Math;
const TICK = 1 / 20, LONG = 4.5, TOP = 9.75;
/** The speed a driver would like with `gap` metres free in front. */
export const wish = gap => TOP * (tanh(gap / 2.5 - 2) + tanh(2)) / (1 + tanh(2));

/** A ring road `long` metres round with `room` metres of it for each car. Drivers pull towards the speed their gap
    allows (`keen`), and towards the speed of the car in front, more strongly the closer it is (`watch`). */
export function createJam({seed = "ring road", long = 400, room = 11.2, keen = .5, watch = 9} = {}) {
  const count = max(3, round(long / room)), at = new Float64Array(count), v = new Float64Array(count), a = new Float64Array(count);
  let owed = 0;
  const jam = {
    count, at, v, long, top: TOP, hand: null,
    reset() {
      const r = seeded(seed); owed = 0;
      // All at one speed and evenly spread, but for half a step of disorder.
      for (let i = 0; i < count; i++) { at[i] = (i + r() * .1) * long / count; v[i] = wish(long / count - LONG); }
    },
    step(dt) { for (owed = min(owed + dt, TICK * 12); owed >= TICK; owed -= TICK) tick(); }
  };
  function tick() {
    const h = jam.hand;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count, gap = max(.5, ((at[j] - at[i]) % long + long) % long - LONG);
      a[i] = min(2.5, max(-6, keen * (wish(gap) - v[i]) + watch * (v[j] - v[i]) / (gap * gap)));
      if (h && abs(at[i] - h.x) < h.wide) a[i] = min(a[i], -2.6 * h.k * min(1, v[i] / 2));
    }
    for (let i = 0; i < count; i++) { v[i] = max(0, v[i] + a[i] * TICK); at[i] = (at[i] + v[i] * TICK) % long; }
  }
  jam.reset();
  return jam;
}

/** Draw the road and its past on a canvas. Returns pause, single-step and restart controls. */
export function jam(canvas, options = {}) {
  const PAST = 92, EVERY = .5, TIMES = options.pace ?? 4, TONES = 9;   // one line of the past for each half second; shown four times faster than life
  let road, pastAt, pastV, newest = 0, beat = 0, running = true;
  const keep = () => { newest = (newest + 1) % PAST; for (let i = 0; i < road.count; i++) { pastAt[newest * road.count + i] = road.at[i]; pastV[newest * road.count + i] = road.v[i]; } };
  const go = dt => { for (let left = dt; left > 1e-9; left -= .05) { const s = min(.05, left); road.step(s); beat += s; if (beat >= EVERY) { beat -= EVERY; keep(); } } };
  const warm = () => { road.reset(); road.hand = null; newest = beat = 0; for (let n = 0; n < 5000; n++) go(.05); };
  const build = long => {
    road = createJam({...options, long}); pastAt = new Float32Array(road.count * PAST); pastV = new Float32Array(road.count * PAST); warm();
  };
  const view = plate(canvas, (g, {w, h, dt, hand, pigment}) => {
    const long = min(1600, max(120, round(w / h * 10) * 22)), dark = pigment.dark;
    if (!road || road.long !== long) build(long);
    const s = w / long, foot = h - max(14, h * .075), gap = foot / (PAST - 3), q = within(hand, s);
    road.hand = q && {x: q.x, wide: 14, k: q.k};
    if (running && dt) go(dt * TIMES);
    const {at, v, count} = road, bg = mix(pigment.ground, pigment.paper, dark ? .3 : .55);
    g.fillStyle = rgba(bg); g.fillRect(0, 0, w, h);
    // From stopped to free: warm and bright to cool and quiet.
    const tone = k => k < .5 ? mix(pigment.art[2], pigment.art[1], k * 2) : mix(pigment.art[1], mix(pigment.art[0], bg, .35), k * 2 - 1);
    const wide = long / count * s;
    g.lineCap = "butt"; g.lineJoin = "round";
    const paths = Array.from({length: TONES}, () => new Path2D());
    for (let i = 0; i < count; i++) {
      let X = at[i], Y = foot, held = -1;
      for (let n = 0; n < PAST; n++) {
        const p = ((newest - n + PAST) % PAST) * count + i, y = foot - (n + beat / EVERY) * gap, t = min(TONES - 1, floor(pastV[p] / TOP * TONES));
        let nx = pastAt[p], jump = 0;
        // Round the join in the road, the thread leaves at one side and comes back at the other.
        if (nx - X > long / 2) jump = -long; else if (X - nx > long / 2) jump = long;
        if (t !== held || jump) paths[t].moveTo(X * s, Y);
        paths[t].lineTo((nx + jump) * s, y);
        if (jump) { paths[t].moveTo((X - jump) * s, Y); paths[t].lineTo(nx * s, y); }
        X = nx; Y = y; held = jump ? -1 : t;
      }
    }
    for (let t = TONES - 1; t >= 0; t--) { const k = (t + .5) / TONES; g.lineWidth = max(1.1, wide * (.4 - .26 * k)); g.strokeStyle = rgba(tone(k), 1 - .35 * k); g.stroke(paths[t]); }
    // The past fades as it rises.
    const haze = g.createLinearGradient(0, 0, 0, foot); haze.addColorStop(0, rgba(bg, .94)); haze.addColorStop(.75, rgba(bg, 0)); g.fillStyle = haze; g.fillRect(0, 0, w, foot);
    // The road as it is now.
    g.fillStyle = rgba(mix(bg, dark ? pigment.ground : pigment.ink, dark ? .75 : .88)); g.fillRect(0, foot, w, h - foot);
    const mid = (foot + h) / 2, body = LONG * s * .9, thick = min(body * .52, (h - foot) * .5);
    for (let i = 0; i < count; i++) {
      const k = min(1, v[i] / TOP), X = at[i] * s;
      g.fillStyle = rgba(mix(tone(k), dark ? pigment.ink : pigment.paper, .25));
      for (const x of X < body ? [X, X + w] : [X]) { g.beginPath(); g.roundRect(x - body, mid - thick / 2, body, thick, thick * .4); g.fill(); }
    }
    if (running && dt && hand.k > .02) { g.fillStyle = rgba(pigment.accent, .3 * hand.k); g.fillRect(hand.x - 14 * s, foot, 28 * s, h - foot); }
  }, {pose: options.pose ?? 1});
  return {
    ...view,
    get running() { return running; }, set running(on) { running = on; },
    step() { if (road) go(TIMES / 30); view.redraw(); },
    restart() { if (road) warm(); view.redraw(); }
  };
}
