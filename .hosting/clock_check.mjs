// Runs the landing page's clock against a made-up screen and counts the pictures. test_clock.py calls it.
// It fakes only what clock.js touches: canvases, observers and animation frames.
let now = 0, queue = [], observers = [];
globalThis.performance = {now: () => now};
globalThis.devicePixelRatio = 1; globalThis.innerWidth = 390; globalThis.innerHeight = 844; globalThis.scrollY = 0;
const motion = {matches: false, addEventListener() {}};
globalThis.matchMedia = () => motion;
globalThis.addEventListener = () => {};
globalThis.getComputedStyle = () => ({getPropertyValue: () => "rgb(1, 2, 3)"});
globalThis.requestAnimationFrame = f => { queue.push(f); return queue.length; };
globalThis.cancelAnimationFrame = () => { queue = []; };
globalThis.document = {hidden: false, addEventListener() {}, documentElement: {toggleAttribute() {}, addEventListener() {}}};
globalThis.MutationObserver = class { constructor(f) { globalThis.recolour = f; } observe() {} };
globalThis.ResizeObserver = class { observe() {} unobserve() {} };
globalThis.IntersectionObserver = class { constructor(f, o) { this.f = f; this.wide = !!o; observers.push(this); } observe() {} unobserve() {} };

const {plate, setMotion} = await import("./site/kit/clock.js");
const pen = {setTransform() {}, clearRect() {}};
function drawing(every) {
  const d = {count: 0, seconds: 0};
  d.canvas = {clientWidth: 100, clientHeight: 100, getContext: () => pen, getBoundingClientRect: () => ({left: 0, top: 0})};
  plate(d.canvas, (g, env) => { d.count++; d.seconds += env.dt; }, {every});
  return d;
}
const place = (d, near, on) => { for (const o of observers) o.f([{target: d.canvas, isIntersecting: o.wide ? near : on}]); };
/** Lets the screen ask for pictures this many times a second, or as often as cost(ms) allows. */
function run(seconds, hz, cost = () => 0) {
  for (const until = now + seconds * 1000; now < until;) { now += Math.max(1000 / hz, cost()); const due = queue; queue = []; for (const f of due) f(now); }
}
const say = {};
const fast = drawing(0), slow = drawing(1 / 15), near = drawing(0);
place(fast, true, true); place(slow, true, true); place(near, true, false);
const zero = () => { for (const d of [fast, slow, near]) { d.count = 0; d.seconds = 0; } };
for (const hz of [60, 75, 90, 120, 144]) { run(1, hz); zero(); run(4, hz); say[hz] = {fast: fast.count / 4, slow: slow.count / 4, near: near.count, fastTime: fast.seconds / 4, slowTime: slow.seconds / 4}; }
// A page whose drawings are the cost gets faster by taking turns.
now += 500; run(1, 60); let before = 0; const cost = () => { const drawn = fast.count + near.count; const ms = (drawn - before) * 30 + 6; before = drawn; return ms; };
let frames = 0; const ticks = () => { frames++; return cost(); };
place(near, true, true); place(slow, true, false); zero(); before = 0; run(1, 60, ticks); zero(); before = 0; run(6, 60, cost); zero(); before = 0; frames = 0; run(5, 60, ticks);
say.heavy = {near: near.count / 5, fast: fast.count / 5}; say.heavyFrames = frames / 5;
// A phone that saves power asks only thirty times a second: taking turns would not help, so it must not last.
place(near, true, false); run(20, 60); run(8, 30); zero(); run(60, 30); say.saving = {fast: fast.count / 60};
// With motion off, a drawing that comes on screen shows today's colours.
setMotion(false); place(near, true, false); zero(); for (const o of observers) if (!o.wide) o.f([{target: near.canvas, isIntersecting: true}]); say.still = {near: near.count > 0};
zero(); run(1, 60); say.off = {fast: fast.count};
console.log(JSON.stringify(say));
