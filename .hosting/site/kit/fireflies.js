// Fireflies over tall grass at dusk: Kuramoto oscillators with slightly different natural
// rates. Each is pulled towards the meadow's mean phase by `coupling`: uncoupled lights flash
// at random, coupled lights fall into step. When drawn, a long synchronized spell is broken by
// gently scattering the phases so the story can begin again; the bare state never scatters.
import {plate, within, mix, rgba, seeded} from "./clock.js";

const {sin, cos, exp, hypot, floor, min, max, round, PI} = Math, TAU = 2 * PI, H = 1 / 80;
const TALL = 100, KMAX = 3.2, SPREAD = .6, OMEGA = 1.9, SCATTER = 2.4;

export function createFireflies({count = 80, seed = "dusk", wide = 150, coupling = .6} = {}) {
  const x = new Float32Array(count), y = new Float32Array(count), phase = new Float32Array(count);
  const omega = new Float32Array(count), z = new Float32Array(count);
  const hx = new Float32Array(count), hy = new Float32Array(count), amp = new Float32Array(count);
  const ph0 = new Float32Array(count), rate = new Float32Array(count);
  const ox = new Float32Array(count), oy = new Float32Array(count);   // how far each has left its path to look at a hand
  let rng = seeded(seed), acc = 0, time = 0, W = wide;
  function place() {
    for (let i = 0; i < count; i++) {
      const p = time * rate[i] + ph0[i];
      x[i] = W * (hx[i] + amp[i] * sin(p)) + ox[i];
      y[i] = hy[i] + amp[i] * 70 * sin(p * 1.37 + 1.1) + oy[i];
    }
  }
  function substep(h) {
    const ph = phase, link = min(1, max(0, flies.coupling)) * KMAX;
    let C = 0, S = 0;
    for (let i = 0; i < count; i++) { C += cos(ph[i]); S += sin(ph[i]); }
    C /= count; S /= count;
    let c2 = 0, s2 = 0;
    for (let i = 0; i < count; i++) {
      const p = ph[i], q = flies.hand;
      let stir = 0;
      if (q) {
        const ex = q.x - x[i], ey = q.y - y[i], d = hypot(ex, ey), near = max(0, 1 - d / 34) * q.k;
        // Curious, but never close enough to be caught: they circle it, and flash faster.
        const go = near * h * 4 * (d - 7) / (d + 1); ox[i] += ex * go - ey * near * h; oy[i] += ey * go + ex * near * h; stir = near * 3.2;
      }
      const home = exp(-.55 * h); ox[i] *= home; oy[i] *= home;
      let np = p + h * (omega[i] + stir + link * (S * cos(p) - C * sin(p)));
      np -= TAU * floor(np / TAU);
      ph[i] = np; c2 += cos(np); s2 += sin(np);
    }
    flies.order = hypot(c2, s2) / count;
    time += h; place();
  }
  const flies = {
    count, x, y, phase, omega, z, hand: null, order: 0, coupling: min(1, max(0, coupling)),
    get wide() { return W; },
    set wide(v) { W = v; place(); },
    reset() {
      rng = seeded(seed); acc = 0; time = 0; ox.fill(0); oy.fill(0);
      let C = 0, S = 0;
      for (let i = 0; i < count; i++) {
        phase[i] = rng() * TAU; C += cos(phase[i]); S += sin(phase[i]);
        omega[i] = OMEGA + (rng() - .5) * 2 * SPREAD; z[i] = rng();
        hx[i] = .07 + .86 * rng(); hy[i] = 31 + 50 * rng();
        amp[i] = .011 + .022 * rng(); ph0[i] = rng() * TAU; rate[i] = .2 + .32 * rng();
      }
      flies.order = hypot(C, S) / count;
      place();
    },
    step(dt) {
      acc = min(acc + dt, .2);
      while (acc >= H) { acc -= H; substep(H); }
    }
  };
  flies.reset();
  return flies;
}

/** Draw the meadow on a canvas. Returns pause, single-step and restart controls. */
export function fireflies(canvas, options = {}) {
  const flies = createFireflies(options), {x, y, phase, z} = flies, n = flies.count;
  let running = true, warmed = false, calm = 0, scatter = 0, sway = options.pose ?? 2;
  const dir = new Float32Array(n);
  for (let i = 0; i < n; i++) dir[i] = i & 1 ? -1 : 1;
  const warm = () => { flies.reset(); flies.hand = null; for (let i = 0; i < 46; i++) flies.step(1 / 30); warmed = true; };
  const advance = dt => {
    sway += dt;
    if (scatter > 0) {
      // The pull lets go while half the lights run ahead and half lag, so the spell dissolves gently.
      const pull = flies.coupling; flies.coupling = 0; flies.step(dt); flies.coupling = pull;
      const prog = 1 - scatter / SCATTER, push = .85 * sin(PI * min(1, prog + dt / SCATTER)) * dt;
      for (let i = 0; i < n; i++) {
        let p = phase[i] + dir[i] * push; p -= TAU * floor(p / TAU); phase[i] = p;
      }
      scatter -= dt; if (scatter <= 0) { scatter = 0; calm = 0; }
    } else {
      flies.step(dt);
      calm = flies.order > .9 ? calm + dt : max(0, calm - dt * .5);
      if (calm > 3.2) { calm = 0; scatter = SCATTER; }
    }
  };
  // Fixed blade data: back, middle and front rows of the meadow, so motion stays calm and seeded.
  const gr = seeded((options.seed ?? "dusk") + " grass"), grass = new Float32Array(300 * 5);
  for (let i = 0; i < grass.length; i++) grass[i] = gr();
  const SS = 64, soff = new OffscreenCanvas(SS, SS), sctx = soff.getContext("2d");
  const simg = new ImageData(new Uint8ClampedArray(SS * SS * 4), SS, SS), sd = simg.data;
  const CS = 24, coff = new OffscreenCanvas(CS, CS), cctx = coff.getContext("2d");
  const cimg = new ImageData(new Uint8ClampedArray(CS * CS * 4), CS, CS), cd = cimg.data;
  let spriteKey = "";
  const buildSprites = (glow, core) => {
    const key = glow.join() + "/" + core.join(); if (key === spriteKey) return; spriteKey = key;
    for (let yy = 0; yy < SS; yy++) for (let xx = 0; xx < SS; xx++) {
      const dx = (xx + .5) / SS * 2 - 1, dy = (yy + .5) / SS * 2 - 1, r = hypot(dx, dy);
      const a = r < 1 ? ((1 - r) ** 2.6 * .72 + (1 - r) ** 7 * .28) : 0, q = (yy * SS + xx) * 4;
      sd[q] = glow[0]; sd[q + 1] = glow[1]; sd[q + 2] = glow[2]; sd[q + 3] = 255 * a;
    }
    sctx.putImageData(simg, 0, 0);
    for (let yy = 0; yy < CS; yy++) for (let xx = 0; xx < CS; xx++) {
      const dx = (xx + .5) / CS * 2 - 1, dy = (yy + .5) / CS * 2 - 1, r = hypot(dx, dy);
      const a = r < 1 ? (1 - r) ** 1.25 : 0, q = (yy * CS + xx) * 4;
      cd[q] = core[0]; cd[q + 1] = core[1]; cd[q + 2] = core[2]; cd[q + 3] = 255 * a;
    }
    cctx.putImageData(cimg, 0, 0);
  };
  const view = plate(canvas, (g, {w, h, dt, hand, wind, pigment}) => {
    const u = h / TALL, dark = pigment.dark, {paper, ground, ink, muted, accent, art, sky} = pigment;
    flies.wide = w / u;
    if (!warmed) warm();
    flies.hand = within(hand, u);
    if (running && dt) { advance(dt); sway += wind * 3 * dt; }
    const top = dark ? mix(ground, sky[2], .24) : mix(sky[2], ink, .45);
    const mid = dark ? mix(ground, sky[2], .1) : mix(mix(sky[2], sky[1], .5), ink, .28);
    const low = dark ? mix(mix(ground, sky[1], .25), sky[2], .1) : mix(mix(sky[1], sky[0], .6), ink, .14);
    const meadow = dark ? mix(ground, ink, .07) : mix(ink, art[0], .25);
    const gd = g.createLinearGradient(0, 0, 0, h);
    gd.addColorStop(0, rgba(top)); gd.addColorStop(.34, rgba(mid)); gd.addColorStop(.56, rgba(low));
    gd.addColorStop(.68, rgba(mix(low, meadow, .62))); gd.addColorStop(.82, rgba(meadow));
    gd.addColorStop(1, rgba(mix(meadow, dark ? ground : ink, .45)));
    g.fillStyle = gd; g.fillRect(0, 0, w, h);
    // A low afterglow on the horizon and fine engraved bands across the dusk.
    const ax = w * .62, ay = h * .56, gl = g.createRadialGradient(ax, ay, 0, ax, ay, max(w, h) * .62);
    gl.addColorStop(0, rgba(mix(sky[1], sky[0], .5), dark ? .32 : .3));
    gl.addColorStop(.4, rgba(mix(sky[1], sky[0], .4), .11)); gl.addColorStop(1, rgba(mix(sky[1], sky[0], .3), 0));
    g.fillStyle = gl; g.fillRect(0, 0, w, h);
    g.beginPath();
    for (let yy = 3; yy < h * .7; yy += 6) { g.moveTo(0, yy); g.lineTo(w, yy); }
    g.lineWidth = .6; g.strokeStyle = rgba(dark ? mix(ink, low, .5) : mix(paper, low, .35), dark ? .06 : .1); g.stroke();
    // A far rise behind the meadow, then the back and middle grass.
    g.beginPath(); g.moveTo(0, h * .69);
    for (let px = 20; px <= w + 20; px += 20) g.lineTo(px, h * (.69 + .015 * sin(px * .006 + 1) + .008 * sin(px * .014 + 2)));
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = rgba(mix(low, meadow, .45)); g.fill();
    const back = dark ? mix(meadow, muted, .3) : mix(meadow, low, .46);
    const midC = dark ? mix(meadow, ink, .2) : mix(meadow, ink, .22);
    const frontC = dark ? mix(ground, meadow, .3) : mix(ink, meadow, .15);
    const blades = (from, to, lo, hi, tone, lw, alpha) => {
      g.beginPath();
      for (let k = from; k < to; k++) {
        const o = k * 5, bx = (grass[o] * 1.08 - .04) * w, ht = (lo + hi * grass[o + 1] ** 1.3) * h;
        const bend = (grass[o + 2] - .45) * .1 * w + sin(sway * .5 + grass[o + 4] * TAU) * .009 * h;
        g.moveTo(bx, h + 2); g.quadraticCurveTo(bx + bend * .35, h - ht * .58, bx + bend, h - ht);
      }
      g.lineWidth = lw; g.strokeStyle = rgba(tone, alpha); g.stroke();
    };
    blades(0, 150, .14, .4, back, max(.55, .16 * u), .58);
    blades(150, 225, .09, .28, midC, max(.75, .23 * u), .8);
    // Fireflies: far lights first, each a faint body with one short, soft flash per cycle.
    const glow = dark ? mix(accent, sky[0], .45) : mix(accent, sky[0], .5);
    const core = dark ? mix(ink, sky[0], .35) : mix(paper, sky[0], .55);
    buildSprites(glow, core);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      if ((z[i] >= .5) !== (pass === 1)) continue;
      let d = phase[i] - PI / 2; d -= TAU * round(d / TAU);
      const fl = exp(-d * d * 3), rad = (3 + 3.4 * z[i] + 1.9 * fl) * u, px = x[i] * u, py = y[i] * u;
      g.globalAlpha = min(1, fl * (.58 + .34 * (1 - z[i])) + .035 + .025 * (1 - z[i]));
      g.drawImage(soff, px - rad, py - rad, rad * 2, rad * 2);
      const cr = (.8 + .85 * z[i] + .55 * fl) * u;
      g.globalAlpha = min(1, .2 + .12 * (1 - z[i]) + .8 * fl);
      g.drawImage(coff, px - cr, py - cr, cr * 2, cr * 2);
    }
    g.globalAlpha = 1;
    // The nearest blades are inked last, so a few stand in front of the lights.
    blades(225, 300, .05, .2, frontC, max(.9, .3 * u), .96);
  });
  return {
    ...view,
    get running() { return running; },
    set running(on) { running = on; },
    /** How far the lights are in step, 0 to 1. */
    get order() { return flies.order; },
    get coupling() { return flies.coupling; },
    set coupling(v) { flies.coupling = min(1, max(0, v)); },
    step() { advance(1 / 30); view.redraw(); },
    restart() { calm = scatter = 0; sway = options.pose ?? 2; warm(); view.redraw(); }
  };
}
