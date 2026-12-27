# Fireflies

A dark river with fireflies in the trees, each flashing to its own beat. Show them one beat with a lamp and they take
it up. Then look at the water.

Open `index.html`. It is one file with one library-free script. It uses WebGL 2 and no network.

- **The rule:** every firefly has a clock that comes round about once a second, and it flashes at the top. A flash it
  sees moves its clock a little toward that flash: just before its own it hurries, just after it waits. Clocks that
  nudge each other by a pulse are Winfree's idea (1967).
- **Who sees whom:** each firefly watches at most fourteen others within 0.9 metres. Left alone they agree in patches.
  The lamp is seen by all, strongly close by and faintly far off.
- **The real ones:** Buck and Buck (1968) described trees of fireflies in Thailand that flash together. In *Pteroptyx
  cribellata* of New Guinea, which flashes about once a second, a light sets the clock back to its start (Buck and
  others, 1981). Here it moves the clock only part of the way, and it can hurry it too. The page says so.
- **What the page says** about the beat it has measured in the clocks on the screen: how many are on one beat, that more
  than half are, that they keep one, that they are losing it.
- **The surprise** is drawn, not modelled.
- **Controls:** tap a tree, or "Shine". "Follow one" goes close to a single firefly and draws its clock, with a
  dot for each flash it sees. Keyboard: Enter shines the lamp, left and right choose the tree, F follows one, Escape
  goes back, Space pauses. Sound is off until you turn it on.
- **Flashing light:** each firefly flashes about once a second and the lamp works at most once in 0.6 seconds. Measured
  in Chrome over ten seconds at 390 and 1280 pixels, no part of the window made more than 1.5 flashes in a
  second with all on one beat, or 2.5 with the lamp as fast as it goes (a flash being a rise and fall of a tenth in relative luminance, as in
  WCAG 2.3.1, whose limit is three). It has not been through a dedicated photosensitivity tool.
- **Reduced motion:** the page opens paused, flashes are dimmer and fade more slowly, and the view changes without a fade.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and check what the page
states.

The watch graph is built once from the fixed positions. An x-strip index narrows each
search, then the original circular sight test and seeded draw decide the links. Candidate
IDs stay in the original order, so this changes setup work, not which neighbours flash
together. It does not change the per-frame simulation or rendering cost.

```sh
node --test js-demos/fireflies/tests/model.test.mjs
```

This is a browser study, separate from the native `firefly` engine in `SwarmSim.Core` and from the
[Firefly lab](../firefly-synchrony/README.md) beside it. It is not fitted to measurements of real fireflies, and its
speed on any given computer has not been benchmarked.
