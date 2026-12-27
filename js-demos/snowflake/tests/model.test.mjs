// The ice inside index.html, run on its own. Run: node --test js-demos/snowflake/tests/model.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const code = html.slice(html.indexOf("// MODEL START"), html.indexOf("// MODEL END"));
const {createCrystal, writeStory, readStory, cleanName, writeLink, readLink, far, AROUND, HEART, FINGER, FULL_SIZE, GRID, LONGEST, MOST, MELTS, STILL, GUST} = new Function(`"use strict"; ${code}; return {createCrystal, writeStory, readStory, cleanName, writeLink, readLink, far, AROUND, HEART, FINGER, FULL_SIZE, GRID, LONGEST, MOST, MELTS, STILL, GUST};`)();

const run = (C, steps, gust) => { for (let i = 0; i < steps; i++) C.step(gust); return C; };
test("the boundary pass preserves all four fields across changing air and a melt", () => {
  // Words from the original full-grid diffusion and attachment passes, in little-endian order.
  const C = createCrystal(35), wanted = new Map([
    [45, "9a189a8c2b0ef1980fbf9a3d5848311efce5b6495a18a3677b493eda30183d08"],
    [138, "2d39b714dd406babdee15de72c416b5755058247ee2c8b429c9538fdc09d1851"],
    [240, "22e0abb1f4f291652e177f633c9903e5ff1a3ffa34bb2da13fa5db11c98f4cf4"]
  ]);
  for (let j = 0; j < 240; j++) {
    if (j === 157) C.melt(21, -6);
    C.step(j >= 45 && j < 173);
    if (!wanted.has(C.steps)) continue;
    const hash = createHash("sha256");
    for (const field of [C.ice, C.film, C.thick, C.damp]) {
      const bytes = Buffer.alloc(field.length * 4);
      for (let i = 0; i < field.length; i++) bytes.writeFloatLE(field[i], i * 4);
      hash.update(bytes);
    }
    assert.equal(hash.digest("hex"), wanted.get(C.steps), 'step ' + C.steps);
  }
});
const cells = C => { const out = []; for (let r = -C.half + 1; r < C.half; r++) for (let q = -C.half + 1; q < C.half; q++) if (C.ice[C.at(q, r)]) out.push([q, r]); return out; };
/** Ice as a share of the hexagon that just holds it: near 1 for a plate, low for ferns. */
const filled = C => { const R = C.reach(); return cells(C).length / (3 * R * (R + 1) + 1); };
const turned = ([q, r]) => [-r, q + r];
const alike = C => { const all = cells(C); return all.filter(p => { const [q, r] = turned(p); return C.ice[C.at(q, r)]; }).length / all.length; };

test("it starts as one cell of ice in damp air", () => {
  const C = createCrystal(40);
  assert.deepEqual(cells(C), [[0, 0]]);
  assert.equal(C.damp[C.at(5, 5)], STILL.damp);
});

test("the ice stays in one piece and never shrinks by itself", () => {
  const C = createCrystal(60); let before = 0;
  for (let k = 0; k < 8; k++) {
    run(C, 60, k % 2 === 1); const all = cells(C); assert.ok(all.length >= before); before = all.length;
    for (const [q, r] of all) if (q || r) assert.ok(AROUND.some(([a, b]) => C.ice[C.at(q + a, r + b)]), `cell ${q},${r} hangs in the air`);
  }
  assert.ok(before > 200);
});

test("still air makes a plate and a gust makes ferns", () => {
  const plate = createCrystal(110), fern = createCrystal(110);
  while (plate.reach() < 60) run(plate, 20, false);
  while (fern.reach() < 60) run(fern, 20, true);
  assert.ok(filled(plate) > .85, `plate ${filled(plate)}`);
  assert.ok(filled(fern) < .65, `fern ${filled(fern)}`);
  assert.ok(cells(plate).every(([q, r]) => q || r ? plate.ice[plate.at(q, r)] === 1 : true));
  assert.ok(cells(fern).filter(([q, r]) => q || r).every(([q, r]) => fern.ice[fern.at(q, r)] === 2), "each cell remembers the air it froze in");
});

test("the six arms are alike though no cell looks further than its neighbours", () => {
  const C = createCrystal(100); run(C, 500, false); run(C, 200, true); run(C, 200, false);
  assert.ok(alike(C) > .97, `alike ${alike(C)}`);
});

test("water is neither made nor lost while nothing comes in from outside", () => {
  const C = createCrystal(70), all = () => C.damp.reduce((s, d, i) => s + (inside(i) ? d + C.film[i] + C.thick[i] : 0), 0), n = C.half * 2;
  const inside = i => far(i % n - C.half, Math.floor(i / n) - C.half) <= C.half - 3;
  const before = all(); run(C, 120, false);
  assert.ok(Math.abs(all() - before) / before < .002, `${before} became ${all()}`);
});

test("a warm finger takes one arm, the far three never change and the two beside it hardly do", () => {
  const A = createCrystal(110), B = createCrystal(110); run(A, 500, false); run(A, 150, true); run(B, 500, false); run(B, 150, true);
  const R = A.reach(); for (let k = HEART + 6; k < R + 4; k += 5) A.melt(k, 0);
  run(A, 150, false); run(B, 150, false);
  const arms = C => { const out = [0, 1, 2, 3, 4, 5].map(() => new Set()); for (const [q, r] of cells(C)) out[(Math.round(Math.atan2(r * Math.sqrt(3) / 2, q + r / 2) / (Math.PI / 3)) + 6) % 6].add(`${q},${r}`); return out; };
  const a = arms(A), b = arms(B);
  assert.ok(a[0].size < b[0].size * .6, `melted arm ${a[0].size} of ${b[0].size}`);
  for (const k of [2, 3, 4]) assert.deepEqual(a[k], b[k]);
  for (const k of [1, 5]) assert.ok(a[k].size >= b[k].size && a[k].size < b[k].size * 1.08, `arm ${k}: ${a[k].size} and ${b[k].size}`);
  assert.ok(A.ice[A.at(0, 0)] > 0);
});

test("a story survives the trip through a link", () => {
  const story = [{kind: "g", at: 300}, {kind: "s", at: 512}, {kind: "w", at: 512, q: 120, r: -30}, {kind: "w", at: 518, q: -200, r: 100}, {kind: "g", at: 900}, {kind: "s", at: 1300}, {kind: "e", at: 4343}];
  const text = writeStory(story); assert.match(text, /^[a-z0-9.-]+$/); assert.deepEqual(readStory(text), story);
});

test("a name travels with the story, and only as letters", () => {
  const story = [{kind: "g", at: 300}, {kind: "s", at: 512}, {kind: "e", at: 4343}], bare = writeStory(story);
  assert.equal(writeLink(story, "  "), bare); assert.deepEqual(readLink(bare), {plan: story, to: ""});
  for (const name of ["Anna", "Zoë", "Mary-Jane O'Neil", "Søren", "Łucja", "小雪", "नेहा", "\u0645\u0647\u200c\u0633\u0627"]) assert.deepEqual(readLink(writeLink(story, name)), {plan: story, to: name});
  assert.equal(cleanName("<b>Anna</b> http://x.y/?q=1 \u202e0800 123"), "bAnnab httpx.yq");
  for (const nothing of ["\u3164", "\uffa0\ufe0f", "\u034f", "...", "- '", "\u0301\u0301"]) assert.equal(cleanName(nothing), "", "no name one cannot see");
  assert.equal(cleanName("Zoe" + "\u0316".repeat(20)), "Zoe" + "\u0316".repeat(3)); assert.equal(cleanName("e\u0301"), "\u00e9");
  assert.equal([...cleanName("a".repeat(80))].length, 24); assert.equal(cleanName("  a   b  "), "a b");
  assert.deepEqual(readLink(bare + "~%E0%A4%A"), {plan: story, to: ""}, "a broken name is left out");
  assert.equal(readLink("hello~Anna"), null); assert.equal(readLink("~Anna"), null);
  assert.equal(readLink(bare + "~" + encodeURIComponent("<img onerror=x>")).to, "img onerrorx");
});

test("the longest story the page records still fits in a link", () => {
  const story = []; let at = 0;
  for (let i = 0; i < MELTS; i++) story.push({kind: "w", at: at += 10, q: -200, r: 53 + i % 200});
  while (story.length < MOST + 2) story.push({kind: story.length % 2 ? "s" : "g", at: at += 13});
  story.push({kind: "e", at: LONGEST}); assert.deepEqual(readStory(writeStory(story)), story);
});

test("anything else in a link is refused", () => {
  for (const bad of ["", "e1", "hello", "g8c", "s8c-e2s", "g8c-g8c-e2s", "e2s-g8c", "g8c-e2s-e2s", "gzzzz-e2s", "w8c-e2s", "g8c.1.1-e2s", "w8c.0.0-e2s", "w8c.999.999-e2s", "g8c-e2s<script>", "G8c-e2s", "g-1-e2s", " g8c-e2s", "g8c-e2s ", "x".repeat(10000), null, undefined, 7]) assert.equal(readStory(bad), null, JSON.stringify(bad));
  assert.equal(readStory(Array(1200).fill("w1.256.256").join("-") + "-e8c"), null, "too long");
  assert.ok(readStory("e5k")); assert.equal(readStory("e" + LONGEST.toString(36)).length, 1); assert.equal(readStory("e" + (LONGEST + 1).toString(36)), null);
});

test("the page's grid has room for a finished crystal", () => { assert.ok(FULL_SIZE < GRID / 2 - 3 - 40); assert.ok(FINGER < HEART); assert.ok(GUST.hold < STILL.hold); });
