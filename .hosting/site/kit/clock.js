// One clock for every drawing on a page. A plate draws only while it is on screen, the tab is
// visible and motion is allowed. Otherwise it keeps one finished frame. Nothing depends on it:
// a page without this file still has its words, layout and controls.

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const plates = new Map();
const pointer = {x: 0, y: 0, aimX: 0, aimY: 0};
let wanted = true, time = 0, before, frame = 0, relight = 0;

export const moving = () => wanted && !reduced.matches;

/** Turn all motion on or off. Wire this to a visible control. */
export function setMotion(on) { wanted = on; settle(); }

/** Register a canvas, which must have its size set in CSS. draw(g, env) gets CSS-pixel coordinates and
    env = {w, h, t, dt, x, y, pigment, moving}. `pose` offsets the plate's own time,
    so its first and still frame can be a good one. */
export function plate(canvas, draw, {pose = 0, density = 2, limit = 2.6e6} = {}) {
  // A second drawing on the same canvas replaces the first. Unobserving makes both observers report again.
  sight.unobserve(canvas);
  size.unobserve(canvas);
  const p = {canvas, draw, pose, density, limit, seen: false, pigment: null};
  plates.set(canvas, p);
  sight.observe(canvas);
  size.observe(canvas);
  return {
    redraw() { if (plates.get(canvas) === p) render(p, 0); },
    stop() { if (plates.get(canvas) !== p) return; plates.delete(canvas); sight.unobserve(canvas); size.unobserve(canvas); }
  };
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
  p.draw(g, {w, h, t: time + p.pose, dt, x: pointer.x, y: pointer.y, pigment: p.pigment, moving: moving()});
}

function tick(now) {
  frame = 0;
  const dt = before === undefined ? 0 : Math.min(.06, (now - before) / 1000);
  before = now;
  if (moving()) {
    time += dt;
    const ease = 1 - Math.exp(-2.4 * dt);
    pointer.x += (pointer.aimX - pointer.x) * ease;
    pointer.y += (pointer.aimY - pointer.y) * ease;
  }
  for (const p of plates.values()) if (p.seen) render(p, moving() ? dt : 0);
  if (relight && now > relight) { relight = 0; for (const p of plates.values()) p.pigment = null; }
  wake();
}
function wake() {
  const busy = relight || moving() && [...plates.values()].some(p => p.seen);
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
document.addEventListener("visibilitychange", () => { before = undefined; wake(); });
addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return;
  pointer.aimX = 2 * e.clientX / innerWidth - 1;
  pointer.aimY = 2 * e.clientY / innerHeight - 1;
}, {passive: true});
document.documentElement.addEventListener("pointerleave", () => { pointer.aimX = pointer.aimY = 0; });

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
