// One clock for every drawing on a page. A plate moves only while it is on screen, the tab is
// visible and motion is allowed. Otherwise it keeps one finished frame. Nothing depends on it:
// a page without this file still has its words, layout and controls.
//
// Every drawing moves by itself and also answers the visitor. The clock does the listening, once for the
// page, and passes each drawing a hand with a place, a speed and a strength that swells and dies away.
// Nothing snaps, and a hand that rests lets go, so the drawing returns to its own motion.

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const plates = new Map();
const pointer = {x: 0, y: 0, aimX: 0, aimY: 0};
/** A hand in a drawing's own units, where one unit is u CSS pixels. Nothing while nobody is there. */
export const within = (hand, u) => hand.k < .01 ? null : {x: hand.x / u, y: hand.y / u, vx: hand.vx / u, vy: hand.vy / u, k: hand.k};
const finger = {x: 0, y: 0, at: -1e9, here: false};   // where the pointer really is, in the window
let wind = 0, gust = 0, scrolled = 0;
let wanted = true, time = 0, before, frame = 0, relight = 0;

export const moving = () => wanted && !reduced.matches;

/** Turn all motion on or off. Wire this to a visible control. */
export function setMotion(on) { wanted = on; settle(); }

/** Register a canvas, which must have its size set in CSS. draw(g, env) gets CSS-pixel coordinates and
    env = {w, h, t, dt, x, y, hand, wind, pigment, moving}. hand = {x, y, vx, vy, k}: the pointer over this
    canvas, in its pixels and pixels a second, with k from 0 (nobody) to 1. It is felt through anything that
    lies on top. wind is how fast the page is being scrolled, from -1 to 1. `pose` offsets the plate's own time,
    so its first and still frame can be a good one. `every` is the shortest time between two pictures, in seconds, for a drawing that
    moves slowly. */
export function plate(canvas, draw, {pose = 0, density = 2, limit = 2.6e6, every = 0} = {}) {
  // A second drawing on the same canvas replaces the first. Unobserving makes both observers report again.
  sight.unobserve(canvas);
  screen.unobserve(canvas);
  size.unobserve(canvas);
  const p = {canvas, draw, pose, density, limit, every, owed: 0, seen: false, shown: false, pigment: null, held: false, hand: {x: 0, y: 0, vx: 0, vy: 0, k: 0}};
  plates.set(canvas, p);
  sight.observe(canvas);
  screen.observe(canvas);
  size.observe(canvas);
  if (!idle) { idle = true; rest(early); }
  return {
    redraw() { if (plates.get(canvas) === p) render(p, 0); },
    stop() { if (plates.get(canvas) !== p) return; plates.delete(canvas); sight.unobserve(canvas); screen.unobserve(canvas); size.unobserve(canvas); }
  };
}

// A first frame can be slow, because many drawings run ahead to open on a good moment. So it is drawn while the
// page has nothing else to do, one drawing at a time, and not when the visitor scrolls to it.
let idle = false;
const rest = f => { if (typeof requestIdleCallback === "function") requestIdleCallback(f); };
function early() {
  idle = false;
  if (document.hidden) return;   // goes on when the visitor comes back
  for (const p of plates.values()) if (!p.opened) { p.opened = true; render(p, 0); idle = true; rest(early); return; }
}

const sight = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    const p = plates.get(target);
    if (!p) continue;
    p.seen = isIntersecting;
    if (isIntersecting && !moving()) render(p, 0);
  }
  wake();
}, {rootMargin: "240px"});
// A drawing gets its first frame a little before it comes into view, and moves only while some of it is really on screen.
const screen = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    const p = plates.get(target); if (!p) continue;
    p.shown = isIntersecting; p.owed = 0;
    if (isIntersecting && (!p.opened || !moving())) render(p, 0);
  }
  wake();
});
const size = new ResizeObserver(entries => {
  for (const {target} of entries) { const p = plates.get(target); if (p?.seen) render(p, 0); }
});

function render(p, dt) {
  const w = p.canvas.clientWidth, h = p.canvas.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(devicePixelRatio || 1, p.density, Math.sqrt(p.limit / (w * h)));
  const W = Math.round(w * ratio), H = Math.round(h * ratio);
  if (p.canvas.width !== W || p.canvas.height !== H) { p.canvas.width = W; p.canvas.height = H; }
  if (!p.pigment || relight) p.pigment = pigments(p.canvas);
  const g = p.canvas.getContext("2d");
  g.setTransform(W / w, 0, 0, H / h, 0, 0);
  g.globalAlpha = 1;
  g.clearRect(0, 0, w, h);
  if (dt) feel(p, w, h, dt);
  p.opened = true;
  p.draw(g, {w, h, t: time + p.pose, dt, x: pointer.x, y: pointer.y, hand: p.hand, wind, pigment: p.pigment, moving: moving()});
}

/** Bring a plate's hand closer to the real pointer. */
function feel(p, w, h, dt) {
  const {canvas, hand} = p, box = canvas.getBoundingClientRect(), x = finger.x - box.left, y = finger.y - box.top;
  const on = finger.here && before - finger.at < 2600 && x > -40 && y > -40 && x < w + 40 && y < h + 40;
  // A hand that comes back somewhere else arrives there as a new one; it does not fly over from where it left.
  if (on && (hand.k < .01 || !p.held && Math.hypot(x - hand.x, y - hand.y) > 60)) { hand.x = x; hand.y = y; hand.vx = hand.vy = hand.k = 0; }
  p.held = on;
  const near = 1 - Math.exp(-14 * dt), dx = on ? (x - hand.x) * near : 0, dy = on ? (y - hand.y) * near : 0, calm = 1 - Math.exp(-9 * dt);
  hand.x += dx; hand.y += dy;
  hand.vx += (dx / dt - hand.vx) * calm; hand.vy += (dy / dt - hand.vy) * calm;
  hand.k += ((on ? 1 : 0) - hand.k) * (1 - Math.exp((on ? -6 : -1.8) * dt));
}

// When pictures take too long, the drawings take turns: every second or third picture each, with the time in between made up.
// If that does not bring the pictures faster, the wait has another cause, such as a phone saving power. They then stop taking
// turns, and each new try comes much later than the last.
let turns = 1, turn = 0, pace = 16.7, was = 0, sure = false, hold = 0, patience = 20000, due = 0;
function watch(ms) {
  if (ms > 400) return;                       // the page was away
  pace += (Math.min(ms, 120) - pace) * .1; hold -= ms;
  if (hold > 0) return;
  const tried = was > 0, helped = pace < was * .92; was = 0;
  if (tried && !helped) { turns--; sure = false; hold = patience; patience *= 4; }
  else if (pace > 25 && turns < 3) { if (sure) { turns++; was = pace; } sure = !sure; hold = 900; }   // looks twice, so that the first look has settled
  else { sure = false; if (pace < 18.5 && turns > 1) { turns--; hold = 5000; } }
}
function tick(now) {
  frame = 0;
  if (now < due - 3) { wake(); return; }      // sixty pictures a second at most on any screen
  due = Math.max(due + 1000 / 60, now + 8);
  if (before !== undefined) watch(now - before);
  const dt = before === undefined ? 0 : Math.min(.06, (now - before) / 1000);
  before = now;
  if (moving()) {
    time += dt;
    const ease = 1 - Math.exp(-2.4 * dt);
    pointer.x += (pointer.aimX - pointer.x) * ease;
    pointer.y += (pointer.aimY - pointer.y) * ease;
    wind += (Math.max(-1, Math.min(1, gust / Math.max(dt, .008) / 2400)) - wind) * (1 - Math.exp(-5 * dt)); gust = 0;
  }
  let k = turn++;
  for (const p of plates.values()) {
    if (!p.shown) continue;
    p.owed = Math.min(.06 + p.every, p.owed + dt);
    if (moving() && (k++ % turns || p.owed < p.every - .004)) continue;
    render(p, moving() ? p.owed : 0); p.owed = 0;
  }
  if (relight && now > relight) { relight = 0; for (const p of plates.values()) p.pigment = null; }
  wake();
}
function wake() {
  const busy = relight || moving() && [...plates.values()].some(p => p.shown);
  if (!frame && busy && !document.hidden) frame = requestAnimationFrame(tick);
}
function settle() {
  cancelAnimationFrame(frame);
  frame = 0; before = undefined;
  document.documentElement.toggleAttribute("data-still", !moving());
  for (const p of plates.values()) if (p.seen) render(p, 0);
  wake();
}

/** Read the colours again, for as long as a palette cross-fade may take. */
export function recolour() { relight = performance.now() + 900; wake(); }

document.documentElement.toggleAttribute("data-still", !moving());
reduced.addEventListener("change", settle);
/** Call back with true or false now, and whenever the visitor's reduced-motion setting changes. */
export function onReduced(tell) { tell(reduced.matches); reduced.addEventListener("change", () => tell(reduced.matches)); }
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", recolour);
new MutationObserver(recolour).observe(document.documentElement, {attributeFilter: ["data-palette"]});
document.addEventListener("visibilitychange", () => { before = undefined; wake(); if (!document.hidden && !idle) { idle = true; rest(early); } });
const notice = e => { finger.x = e.clientX; finger.y = e.clientY; finger.at = performance.now(); finger.here = true; };
for (const kind of ["pointermove", "pointerdown"]) addEventListener(kind, notice, {passive: true});
// A lifted finger is gone; a mouse stays where it is.
for (const kind of ["pointerup", "pointercancel"]) addEventListener(kind, e => { if (e.pointerType !== "mouse") finger.here = false; }, {passive: true});
addEventListener("scroll", () => { gust += scrollY - scrolled; scrolled = scrollY; }, {passive: true});
addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return;
  pointer.aimX = 2 * e.clientX / innerWidth - 1;
  pointer.aimY = 2 * e.clientY / innerHeight - 1;
}, {passive: true});
document.documentElement.addEventListener("pointerleave", () => { pointer.aimX = pointer.aimY = 0; finger.here = false; });

// ---- Colour -------------------------------------------------------------------------------

const names = ["ground", "paper", "ink", "muted", "accent", "link", "good", "bad",
  "art0", "art1", "art2", "sky0", "sky1", "sky2"];
let probe;
function channels(text) {
  const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(text);
  if (m) return [+m[1], +m[2], +m[3]];
  // Any other colour space: let the browser convert one pixel.
  probe ??= new OffscreenCanvas(1, 1).getContext("2d", {willReadFrequently: true});
  probe.fillStyle = text;
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}
/** The colour roles in force on an element, as [r, g, b], plus `dark`. */
export function pigments(element) {
  const style = getComputedStyle(element), out = {};
  for (const n of names) out[n] = channels(style.getPropertyValue("--" + n).trim());
  out.art = [out.art0, out.art1, out.art2];
  out.sky = [out.sky0, out.sky1, out.sky2];
  out.dark = out.ground[0] + out.ground[1] + out.ground[2] < 300;
  return out;
}
export const rgba = (c, a = 1) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${a})`;
export const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** Walk smoothly round a list of colours; k may be any number. */
export function cycle(list, k) {
  const n = list.length, f = ((k % 1) + 1) % 1 * n, i = Math.floor(f);
  return mix(list[i % n], list[(i + 1) % n], f - i);
}
/** A small seeded random source (mulberry32), so a drawing can be repeated exactly. */
export function seeded(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return () => {
    h = h + 0x6d2b79f5 >>> 0;
    let z = Math.imul(h ^ h >>> 15, 1 | h);
    z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z;
    return ((z ^ z >>> 14) >>> 0) / 2 ** 32;
  };
}

// ---- Film --------------------------------------------------------------------------------

/** A sheet that grains of light leave marks on, so many thousands can be drawn at once and leave trails.
    It has three layers, each shown in its own colour. Positions are in CSS pixels, and so is `grain`, the
    width of a mark. The graphics card does the work where there is one; otherwise it is done here, coarser. */
export function film() {
  let sheet = glass() ? cardFilm() : plainFilm(), w = 0, h = 0;
  return {
    fit(nw, nh) {
      // A card can be lost at any time, for instance when a laptop sleeps.
      const gone = sheet.lost?.();
      if (gone) sheet = plainFilm();
      w = nw; h = nh; sheet.fit(w, h);
      return !gone;   // false when what was on the sheet went with the card
    },
    mark(x, y, a, b, c) { if (x > -9 && y > -9 && x < w + 9 && y < h + 9) sheet.mark(x, y, a, b, c); },
    grain(size) { if (size !== sheet.grain) { sheet.press?.(); sheet.grain = size; } },   // marks already made keep their own size
    fade(keep) { sheet.fade(keep); },
    clear() { sheet.fade(0); },
    drop() { sheet.drop?.(); },
    show(g, colours, hot) { sheet.show(g, w, h, colours, hot); }
  };
}

const sharpness = (w, h, limit) => Math.min(2, Math.max(1, devicePixelRatio || 1), Math.sqrt(limit / (w * h)));

function plainFilm() {
  let W = 0, H = 0, ratio = 1, light = new Float32Array(0), image, sheet, ink;
  const dot = (x, y, a, b, c) => {
    x = x * ratio - .5; y = y * ratio - .5;
    const i = Math.floor(x), j = Math.floor(y);
    if (!(i >= 0 && j >= 0 && i < W - 1 && j < H - 1)) return;
    // Shared between the four nearest pixels, so that slow movement stays smooth.
    const fx = x - i, fy = y - j;
    let p = 3 * (j * W + i), k = (1 - fx) * (1 - fy);
    light[p] += a * k; light[p + 1] += b * k; light[p + 2] += c * k;
    k = fx * (1 - fy); light[p + 3] += a * k; light[p + 4] += b * k; light[p + 5] += c * k;
    p += 3 * W; k = (1 - fx) * fy;
    light[p] += a * k; light[p + 1] += b * k; light[p + 2] += c * k;
    k = fx * fy; light[p + 3] += a * k; light[p + 4] += b * k; light[p + 5] += c * k;
  };
  return {
    grain: 1,
    fit(w, h) {
      const r = sharpness(w, h, 3.2e5), nw = Math.max(2, Math.round(w * r)), nh = Math.max(2, Math.round(h * r));
      if (nw === W && nh === H) return;
      // What is already on the sheet is stretched to fit.
      const fresh = new Float32Array(nw * nh * 3);
      if (W) for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
        const from = 3 * (Math.floor(y * H / nh) * W + Math.floor(x * W / nw)), to = 3 * (y * nw + x);
        fresh[to] = light[from]; fresh[to + 1] = light[from + 1]; fresh[to + 2] = light[from + 2];
      }
      W = nw; H = nh; ratio = nw / w; light = fresh;
      sheet = new OffscreenCanvas(W, H); ink = sheet.getContext("2d"); image = ink.createImageData(W, H);
    },
    mark(x, y, a, b, c) {
      dot(x, y, a, b, c);
      const r = this.grain * .33;
      if (r * ratio < .6) return;
      for (const [ex, ey] of [[1, 0], [.3, .95], [-.8, .6], [-.8, -.6], [.3, -.95]]) dot(x + ex * r, y + ey * r, a * .6, b * .6, c * .6);
    },
    fade(keep) { for (let i = 0; i < light.length; i++) if (light[i]) light[i] = light[i] < 3e-3 ? 0 : light[i] * keep; },
    show(g, w, h, [A, B, C], hot) {
      const out = image.data;
      for (let i = 0, p = 0; i < out.length; i += 4, p += 3) {
        const a = light[p], b = light[p + 1], c = light[p + 2], sum = a + b + c;
        if (sum < 4e-3) { out[i + 3] = 0; continue; }
        // More light always shows as more, and never clips. The card's version below does the same sums.
        const heat = sum / (sum + 5), k = (1 - heat) / sum;
        out[i] = (a * A[0] + b * B[0] + c * C[0]) * k + hot[0] * heat;
        out[i + 1] = (a * A[1] + b * B[1] + c * C[1]) * k + hot[1] * heat;
        out[i + 2] = (a * A[2] + b * B[2] + c * C[2]) * k + hot[2] * heat;
        out[i + 3] = 255 * sum / (sum + .55);
      }
      ink.putImageData(image, 0, 0);
      g.drawImage(sheet, 0, 0, w, h);
    }
  };
}

// One card context serves every drawing on the page, because browsers allow only a few.
let card;
function glass() {
  if (card !== undefined) return card;
  card = null;
  try {
    const canvas = new OffscreenCanvas(2, 2), gl = canvas.getContext("webgl2", {alpha: true, antialias: false, depth: false, failIfMajorPerformanceCaveat: true});
    if (!gl || !gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return card;
    const build = (vertex, fragment) => {
      const program = gl.createProgram();
      for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, "#version 300 es\nprecision highp float;\n" + text); gl.compileShader(shader); gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      const at = {};
      for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const {name} = gl.getActiveUniform(program, i); at[name] = gl.getUniformLocation(program, name); }
      return {program, at};
    };
    const whole = "void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }";
    const dots = build(
      "layout(location = 0) in vec2 at; layout(location = 1) in vec3 light; uniform vec2 size; uniform float grain; out vec3 tone;" +
      "void main() { gl_Position = vec4(at / size * 2. - 1., 0., 1.); gl_Position.y *= -1.; gl_PointSize = grain; tone = light; }",
      "in vec3 tone; out vec4 mark; void main() { float d = length(gl_PointCoord - .5) * 2.; mark = vec4(tone * (1. - smoothstep(.25, 1., d)) * 1.5, 0.); }");
    const print = build(whole,
      "uniform sampler2D sheet; uniform vec3 one, two, three, hot; out vec4 ink;" +
      "void main() { vec3 l = texelFetch(sheet, ivec2(gl_FragCoord.xy), 0).rgb; float sum = l.r + l.g + l.b; if (sum < .004) { ink = vec4(0.); return; }" +
      "float heat = sum / (sum + 5.), a = sum / (sum + .55); ink = vec4(mix((l.r * one + l.g * two + l.b * three) / sum, hot, heat) * a, a); }");
    const dim = build(whole, "out vec4 ink; void main() { ink = vec4(0.); }");
    const plain = gl.createVertexArray(), points = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(points); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
    gl.enable(gl.BLEND);
    card = {canvas, gl, dots, print, dim, plain, points, buffer};
  } catch { card = null; }
  return card;
}

const BATCH = 8192;
function cardFilm() {
  const {canvas, gl, dots, print, dim, plain, points, buffer} = card, marks = new Float32Array(BATCH * 5);
  let W = 0, H = 0, w = 1, h = 1, ratio = 1, count = 0, sheet, frame;
  const it = {
    grain: 1, press,
    lost: () => gl.isContextLost(),
    fit(nw, nh) {
      w = nw; h = nh;
      const r = sharpness(w, h, 2.6e6), X = Math.max(2, Math.round(w * r)), Y = Math.max(2, Math.round(h * r));
      ratio = X / w;
      if (X === W && Y === H) return;
      const fresh = gl.createTexture(), into = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, fresh); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, X, Y);
      gl.bindFramebuffer(gl.FRAMEBUFFER, into); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fresh, 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (W) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, frame); gl.blitFramebuffer(0, 0, W, H, 0, 0, X, Y, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.deleteFramebuffer(frame); gl.deleteTexture(sheet);
      }
      sheet = fresh; frame = into; W = X; H = Y;
    },
    drop() { if (W) { gl.deleteFramebuffer(frame); gl.deleteTexture(sheet); } W = H = count = 0; },
    mark(x, y, a, b, c) {
      let p = count * 5;
      marks[p++] = x; marks[p++] = y; marks[p++] = a; marks[p++] = b; marks[p] = c;
      if (++count === BATCH) press();
    },
    fade(keep) {
      press();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, W, H); gl.bindVertexArray(plain); gl.useProgram(dim.program);
      gl.blendColor(keep, keep, keep, keep); gl.blendFunc(gl.ZERO, gl.CONSTANT_COLOR); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    show(g, w, h, colours, hot) {
      press();
      // The shared canvas grows to hold each drawing in its lower left corner, unless a tall one and a wide one would make it huge.
      if (canvas.width < W || canvas.height < H) {
        const X = Math.max(canvas.width, W), Y = Math.max(canvas.height, H), huge = X * Y > 8e6;
        canvas.width = huge ? W : X; canvas.height = huge ? H : Y;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.bindVertexArray(plain); gl.useProgram(print.program);
      gl.bindTexture(gl.TEXTURE_2D, sheet); gl.blendFunc(gl.ONE, gl.ZERO);
      for (const [name, c] of [["one", colours[0]], ["two", colours[1]], ["three", colours[2]], ["hot", hot]]) gl.uniform3f(print.at[name], c[0] / 255, c[1] / 255, c[2] / 255);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!gl.isContextLost()) g.drawImage(canvas, 0, canvas.height - H, W, H, 0, 0, w, h);
    }
  };
  function press() {
    if (!count) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, W, H); gl.bindVertexArray(points); gl.useProgram(dots.program);
    gl.uniform2f(dots.at.size, w, h); gl.uniform1f(dots.at.grain, Math.max(1.7, it.grain * ratio));
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, marks.subarray(0, count * 5), gl.STREAM_DRAW);
    gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, count); count = 0;
  }
  return it;
}

/** A drawing made of grains. `begin(w, h)` makes or resizes its world and says true
    if it had to start a new one, `step(dt, env, sheet)` moves it and marks the
    sheet, and `reset()` puts it back to the start. With motion off it is first run on for `settle` steps.
    If the graphics card is lost the sheet is gone too, so it is filled again by a fifth of a second of motion, even when paused. */
export function dust(canvas, {begin, step, reset, settle = 60}) {
  const sheet = film(), nobody = {x: 0, y: 0, vx: 0, vy: 0, k: 0};
  let running = true, ready = false, lived = false, begun = false, skip = 0;
  const view = plate(canvas, (g, env) => {
    if (begin?.(env.w, env.h) === true) { sheet.clear(); ready = false; }
    begun = true;
    if (!sheet.fit(env.w, env.h)) ready = false;
    // An early frame is only a start. If motion is then turned off before anyone saw it move, it is run on like any other still.
    if (!ready || !lived && !env.moving) { ready = true; lived = !env.moving; for (let i = env.moving ? 10 : settle; i > 0; i--) step(1 / 50, {...env, hand: nobody, wind: 0}, sheet); }
    else if (skip || running && env.dt) { lived = true; step(skip || env.dt, env, sheet); }
    sheet.show(g, env.pigment.art, env.pigment.dark ? env.pigment.sky[0] : env.pigment.ink);
  });
  return {
    ...view,
    get running() { return running; },
    set running(on) { running = on; },
    step() { skip = 1 / 30; view.redraw(); skip = 0; },
    stop() { view.stop(); sheet.drop(); begun = ready = false; },
    restart() { if (begun) reset(); sheet.clear(); ready = false; view.redraw(); }
  };
}
