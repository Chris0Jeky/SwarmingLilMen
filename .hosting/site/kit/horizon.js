// A horizon at first or last light. Ridges, sun and air are all mixed from the page's palette,
// so one drawing gives every palette its own weather. Small enough to use as a swatch.
import {plate, mix, rgba, seeded} from "./clock.js";

const {sin, cos, PI, min, max, round} = Math, TAU = 2 * PI;

/** options: seed (a different range of hills), sun [x, y] as shares, ridges, detail 0..1. */
export function horizon(canvas, options = {}) {
  const o = {seed: "evening", sun: [.68, .46], ridges: 5, detail: 1, ...options};
  const land = survey(o.seed, o.ridges);
  return plate(canvas, (g, env) => drawHorizon(g, env, o, land), {pose: o.pose ?? 4, density: o.density ?? 2, every: o.every ?? 0});
}

export function survey(seed, ridges) {
  const r = seeded(seed);
  return Array.from({length: ridges}, () => Array.from({length: 7}, (_, k) =>
    ({f: (1.3 + r() * .8) * 1.95 ** k, p: r() * TAU, a: 1 / 1.9 ** k * (.65 + r() * .7)})));
}

export function drawHorizon(g, {w, h, t, x, y, pigment}, o, land) {
  const {ground, ink, sky, dark} = pigment;
  const sx = w * o.sun[0] + x * 6, sy = h * o.sun[1] + y * 4, s = min(w * .9, h * 1.5);
  const R = s * .062;

  const air = g.createLinearGradient(0, 0, 0, h * .9);
  const zenith = dark ? mix(ground, sky[2], .2) : mix(ground, sky[2], .42);
  air.addColorStop(0, rgba(zenith));
  air.addColorStop(.45, rgba(mix(ground, sky[1], dark ? .3 : .42)));
  air.addColorStop(.78, rgba(mix(ground, sky[0], dark ? .42 : .72)));
  g.fillStyle = air;
  g.fillRect(0, 0, w, h);
  const glow = g.createRadialGradient(sx, sy, R * .5, sx, sy, s * .95);
  glow.addColorStop(0, rgba(sky[0], dark ? .75 : .95));
  glow.addColorStop(.16, rgba(mix(sky[0], sky[1], .6), dark ? .46 : .55));
  glow.addColorStop(.5, rgba(sky[1], dark ? .17 : .2));
  glow.addColorStop(1, rgba(sky[2], 0));
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);

  if (dark && o.detail > .3) {
    g.fillStyle = rgba(ink);
    for (let i = 0; i < 110; i++) {
      const u = i * .61803 % 1, v = i * .7548 % 1;
      g.globalAlpha = max(0, .25 + .3 * sin(t * .7 + i * 7)) * (1 - v) ** 1.5;
      if (g.globalAlpha > .02) g.fillRect(u * w + x * 3, v * h * .55, i % 9 ? 1 : 1.8, i % 9 ? 1 : 1.8);
    }
    g.globalAlpha = 1;
  }
  // The sun: a fine dial round a plain disc. In the dark it is an eclipse.
  if (o.detail > .3) {
    g.save();
    g.translate(sx, sy);
    g.rotate(t * .03);
    g.beginPath();
    for (let i = 0; i < 120; i++) {
      const a = TAU * i / 120, from = R * 1.22, to = i % 5 ? R * 1.32 : R * 1.5 + R * .12 * sin(t * .6 + i);
      g.moveTo(from * cos(a), from * sin(a)); g.lineTo(to * cos(a), to * sin(a));
    }
    g.lineWidth = .7;
    g.strokeStyle = rgba(dark ? sky[0] : mix(sky[0], [255, 255, 255], .7), .75);
    g.stroke();
    g.restore();
  }
  g.beginPath(); g.arc(sx, sy, R, 0, TAU);
  g.fillStyle = rgba(mix(sky[0], [255, 255, 255], .72));
  g.fill();
  if (dark) {
    g.beginPath(); g.arc(sx - R * .2, sy - R * .16, R * .94, 0, TAU);
    g.fillStyle = rgba(mix(ground, sky[2], .18));
    g.fill();
  }

  const n = land.length, step = max(1.2, w / 620);
  for (let j = 0; j < n; j++) {
    const k = (j + 1) / n, base = h * (o.sun[1] + .1 + .4 * (j / n) ** 1.15), lift = h * (.085 + .055 * k);
    const path = new Path2D(), drift = t * .004 * (j + 1) + x * .012 * (j + 1);
    const crest = px => {
      const u = px / w * min(1.6, w / h / 1.4) + drift;
      let a = 0;
      for (const c of land[j]) a += c.a * sin(u * c.f * 2.4 + c.p);
      return base - lift * (.35 + a * .62) + y * (j + 1) * .8;
    };
    path.moveTo(-4, crest(-4));
    for (let px = -4 + step; px < w + step * 2; px += step) path.lineTo(px, crest(px));
    const body = new Path2D(path);
    body.lineTo(w + 6, h + 4); body.lineTo(-6, h + 4); body.closePath();
    // Air between the ridges: far ones take the sky's colour, near ones the palette's ground or ink.
    const near = dark ? mix(ground, sky[2], .05) : mix(sky[2], ink, .62);
    const farTone = dark ? mix(sky[2], ground, .5) : mix(sky[2], sky[1], .45);
    const tone = mix(mix(farTone, sky[0], .16 * (1 - k)), near, (j / max(1, n - 1)) ** .85);
    const fade = g.createLinearGradient(0, base - lift, 0, base + h * .34);
    fade.addColorStop(0, rgba(tone));
    fade.addColorStop(1, rgba(mix(tone, dark ? ground : sky[1], dark ? .5 : .28 * (1 - k))));
    g.fillStyle = fade;
    g.fill(body);
    if (o.detail > .3) {
      // Contour lines just under the crest, as on an engraved map.
      g.save();
      g.clip(body);
      g.lineWidth = .8;
      const lines = round(3 + 6 * o.detail);
      for (let i = 0; i < lines; i++) {
        g.strokeStyle = rgba(mix(sky[0], [255, 255, 255], dark ? .1 : .5), (i ? .2 : .6) * (1 - i / lines) * (dark ? .8 : 1));
        g.stroke(path);
        g.translate(-1.4, 2 + i * .7);
      }
      g.restore();
    }
  }
}
