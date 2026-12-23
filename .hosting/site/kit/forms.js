// One crowd, many shapes. Every grain has a place in each shape and is pulled there by a spring, so the
// crowd pours from one form into the next. The forms are solid: they turn and breathe, and nearer
// grains are brighter. A hand parts the crowd and sweeps it along, and scrolling spins it.
import {dust, seeded} from "./clock.js";

const {sin, cos, PI, hypot, floor, min, max, sqrt, exp} = Math, TAU = 2 * PI;
const GOLD = PI * (3 - sqrt(5));

/** Each shape turns a share of the crowd (k from 0 to 1) and two fixed random numbers into a place. */
export const SHAPES = {
  globe(k, r) { const y = 1 - 2 * k, q = sqrt(1 - y * y), t = k * 1e4 * GOLD, s = r < .12 ? .55 : .94; return [cos(t) * q * s, y * s, sin(t) * q * s]; },
  knot(k, r, q) {
    const t = k * TAU, R = .62 + .25 * cos(3 * t), f = r * TAU, d = .1 * sqrt(q);
    return [R * cos(2 * t) + d * cos(f) * cos(2 * t), .36 * sin(3 * t) * 1.4 + d * sin(f), R * sin(2 * t) + d * cos(f) * sin(2 * t)];
  },
  bloom(k, r) { const t = k * 1e4 * GOLD, d = sqrt(k), lift = .42 * sin(5 * (t % TAU)) * d * d; return [cos(t) * d, -.35 + .7 * d * d + lift * .5 + (r - .5) * .03, sin(t) * d]; },
  galaxy(k, r, q) { const arm = floor(r * 3) / 3 * TAU, d = .06 + .98 * k ** .75, t = arm + d * 4.6 + (q - .5) * 1.7 * (1.2 - d); return [cos(t) * d, (r * 3 % 1 - .5) * .2 * exp(-d * 2.4), sin(t) * d]; },
  shell(k, r) { const t = k ** .8 * TAU * 2.6, d = .07 * exp(k ** .8 * 2.2), f = r * TAU, o = d * (1 + .45 * cos(f)); return [o * cos(t) + .08, o * sin(t) + .1, d * .5 * sin(f)]; },
  wave(k, r) { const X = 2.3 * (k - .5), Z = 2 * (r - .5); return [X, .2 * sin(X * 4.2 + Z * 1.6) + .12 * sin(Z * 5 - X * 2), Z * .8]; }
};

export function createForms({seed = "crowd", count = 12000, order = Object.keys(SHAPES), hold = 9} = {}) {
  const at = new Float32Array(count * 3), go = new Float32Array(count * 3), luck = new Float32Array(count);
  const places = order.map(name => {
    const r = seeded(seed + name), out = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) out.set(SHAPES[name]((i + .5) / count, r(), r()), i * 3);
    return out;
  });
  const forms = {
    count, at, go, order, time: 0, shape: 0, spin: 0,
    reset() { const r = seeded(seed); at.set(places[0]); go.fill(0); for (let i = 0; i < count; i++) luck[i] = r(); forms.time = forms.spin = forms.shape = 0; },
    /** push(x, y, z) may return a nudge for a grain, as [dx, dy, dz]. */
    step(dt, push) {
      forms.time += dt;
      const turn = floor(forms.time / hold), into = forms.time - turn * hold;
      forms.shape = turn % order.length;
      const to = places[forms.shape], from = places[(turn + order.length - 1) % order.length], drag = exp(-3.1 * dt);
      for (let i = 0, p = 0; i < count; i++, p += 3) {
        // Grains leave one after another, so a shape pours instead of jumping.
        const goal = turn && into < luck[i] * 1.9 ? from : to;
        for (let a = 0; a < 3; a++) go[p + a] = (go[p + a] + (goal[p + a] - at[p + a]) * (5 + 5 * luck[i]) * dt) * drag;
        // A slow swirl while they travel.
        const far = min(1, hypot(goal[p] - at[p], goal[p + 2] - at[p + 2]));
        go[p] += -at[p + 2] * far * 1.7 * dt; go[p + 2] += at[p] * far * 1.7 * dt; go[p + 1] += sin(at[p] * 5 + i) * far * .5 * dt;
        // It never quite holds still, even at rest.
        go[p] += sin(forms.time * 1.1 + at[p + 1] * 4) * .05 * dt; go[p + 1] += sin(forms.time * .9 + at[p] * 4) * .07 * dt;
        const n = push?.(at[p], at[p + 1], at[p + 2]);
        if (n) { go[p] += n[0] * dt; go[p + 1] += n[1] * dt; go[p + 2] += n[2] * dt; }
        at[p] += go[p] * dt; at[p + 1] += go[p + 1] * dt; at[p + 2] += go[p + 2] * dt;
      }
    }
  };
  forms.reset();
  return forms;
}

/** `centre` places the crowd, as shares of the width and height; `size` is its radius as a share of the shorter side. */
export function forms(canvas, options = {}) {
  const crowd = createForms(options), {centre = [.5, .5], size = .42} = options, TILT = .36, st = sin(TILT), ct = cos(TILT);
  let whirl = 0;
  return dust(canvas, {
    settle: 14,
    reset() { crowd.reset(); whirl = 0; },
    step(dt, {w, h, hand, wind}, sheet) {
      whirl += (wind * 3.5 - whirl) * min(1, 2.5 * dt); crowd.spin += (.24 + whirl) * dt;
      const R = min(w, h) * size, cx = w * centre[0], cy = h * centre[1], s = sin(crowd.spin), c = cos(crowd.spin);
      const hx = (hand.x - cx) / R, hy = (hand.y - cy) / R, wx = max(-5, min(5, hand.vx / R)) * 1.5, wy = max(-5, min(5, hand.vy / R)) * 1.5;
      let X, Y, D, k;
      const place = (x, y, z) => { const X0 = x * c - z * s, Z = x * s + z * c, Y0 = y * ct - Z * st; D = y * st + Z * ct; k = 2.9 / (2.9 + D); X = X0 * k; Y = -Y0 * k; };
      const push = [0, 0, 0];
      crowd.step(dt, hand.k < .01 ? null : (x, y, z) => {
        place(x, y, z);
        const ex = X - hx, ey = Y - hy, d = hypot(ex, ey);
        if (d > .5) return null;
        const near = (.5 - d) * 2 * hand.k, f = near * near * 11 / (d + .08), ox = ex * f + wx * near * 2, oy = ey * f + wy * near * 2;
        push[0] = ox * c; push[1] = -oy; push[2] = -ox * s;
        return push;
      });
      sheet.grain(max(1.2, R / 150));
      sheet.fade(.76 ** (dt * 60));
      const {at, count} = crowd, much = 60 * dt * .8;
      for (let i = 0, p = 0; i < count; i++, p += 3) {
        place(at[p], at[p + 1], at[p + 2]);
        const near = max(.12, .66 - D * .5), b = near * near * much, hue = i / count * 2;
        sheet.mark(cx + X * R, cy + Y * R, b * max(0, 1 - hue), b * (1 - Math.abs(1 - hue)), b * max(0, hue - 1));
      }
    }
  });
}
