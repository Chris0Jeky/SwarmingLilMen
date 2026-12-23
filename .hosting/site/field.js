// Starts the drawings. Without it the page still has all its words, links and layout.
import {setMotion, moving, onReduced} from "./kit/clock.js";
import {horizon} from "./kit/horizon.js";
import {flock} from "./kit/flock.js";
import {order} from "./kit/order.js";
import {ants} from "./kit/ants.js";
import {search} from "./kit/search.js";
import {fireflies} from "./kit/fireflies.js";
import {sandpile} from "./kit/sandpile.js";
import {reaction} from "./kit/reaction.js";
import {drift} from "./kit/drift.js";
import {slime} from "./kit/slime.js";
import {life} from "./kit/life.js";
import {forms} from "./kit/forms.js";
import {lanes} from "./kit/lanes.js";
import {streams} from "./kit/lanes.js";
import {jam} from "./kit/jam.js";
import {shoal} from "./kit/shoal.js";
import {snow} from "./kit/shoal.js";
import {roads} from "./kit/roads.js";
import {flake} from "./flake.js";

// A few browsers have no OffscreenCanvas. The drawings use it only as a canvas nobody sees.
globalThis.OffscreenCanvas ??= function (width, height) { return Object.assign(document.createElement("canvas"), {width, height}); };

const $ = id => document.getElementById(id);
const small = matchMedia("(max-width: 52rem)").matches;
const every = matchMedia("(pointer: coarse)").matches ? 1 / 15 : 0;   // the hills drift slowly; only a mouse makes them lean

horizon($("sky"), {seed: "roost", sun: small ? [.7, .74] : [.8, .4], ridges: 5, every});
horizon($("sunrise"), {seed: "morning", sun: [.3, .5], ridges: 5, pose: 40, every});
flock($("flock"), {count: small ? 700 : 2000, roost: small ? [.5, .42] : [.6, .38]});

// Each chapter opens on a drawing of its own light: a current of air, a searching mould, two crowds as streams of light, and grains that arrange themselves.
const back = {sea: canvas => snow(canvas), air: canvas => drift(canvas, {crowd: 4600, glow: 1.15}), earth: canvas => slime(canvas, {meals: 14}), town: canvas => streams(canvas, {tall: small ? 18 : 26}), deep: canvas => life(canvas, {crowd: 1300})};
for (const canvas of document.querySelectorAll("canvas[data-back]")) back[canvas.dataset.back]?.(canvas);
const beside = matchMedia("(min-width: 70rem)").matches;   // the crowd stands beside the words, or above them
forms($("told"), {count: small ? 9000 : 15000, centre: beside ? [.7, .5] : [.5, .34], size: beside ? .4 : small ? .44 : .3, hold: 10});

const draw = {flock: canvas => flock(canvas, {count: small ? 360 : 640, seed: "card", tall: 46, roost: [.5, .55], roam: .1, watch: true}), order, ants, search, fireflies, sandpile, reaction, flake, lanes, jam, shoal: canvas => shoal(canvas, {count: small ? 900 : 1700}), roads};
for (const canvas of document.querySelectorAll("canvas[data-sim]")) draw[canvas.dataset.sim]?.(canvas);

const button = $("motion");
button.addEventListener("click", () => {
  setMotion(!moving());
  button.setAttribute("aria-label", moving() ? "Pause all motion" : "Play all motion");
  button.querySelector("path").setAttribute("d", moving() ? "M9 6v12M15 6v12" : "M9 6l9 6-9 6z");
});
// With reduced motion every drawing rests on one finished frame, so there is nothing to pause.
onReduced(still => { button.hidden = $("flock-note").hidden = still; });
