# Night market

An ant colony at night, finding its way to fruit by scent. Draw a line across the trail and watch it find another way.

Open `index.html`. It is one file with one library-free script. It uses WebGL2 and no network.

- **Model:** each ant feels the scent a little way ahead and turns toward it with a chance that grows
  with its strength (the choice function of Deneubourg et al., 1990). Two scents, one for the way to
  fruit and one for the way home, evaporate and spread over a grid. No ant holds a map. The one
  cheat is a rough sense of where home is, as if counting steps: ants carrying a crumb, or giving up a
  search, lean that way and turn that way at a wall. The tests measure what the lean adds. Ants walk round walls and are never inside one: they follow a wall they meet for a while,
  turn back from the edge of the floor, and a mark never weakens below half of what it started as.
- **Before you arrive:** the colony has already run for 76 seconds with a calmer choice and slower
  evaporation, which make one straight trail. From the first frame on it uses the settings in `ANT`,
  which find a way round a wall sooner.
- **The finding:** after a long detour has settled and the wall is lifted, the ants mostly keep to the
  long way, because its scent is strong and the reopened short way has none. The page measures this
  from the trips ants really make against the shortest open way (which only the page looks at, never
  an ant) and says so. "Let the scent fade" makes scent evaporate 60 times faster for 30 seconds,
  after which they find the short way again.
- **Controls:** drag to draw a wall of pebbles, tap a wall to lift it, tap bare ground for a crumb.
  Keyboard: arrow keys move a ring (Shift for bigger steps), Enter starts and ends a line, Space taps,
  Escape takes back the line you are drawing. Buttons for sound, pause and starting again. Sound is off until you turn it on.
- **Reduced motion:** the page opens paused on a colony that has already been walking, with a Play button.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own
(about a minute) and check what the page states: a trail forms, food keeps arriving after a wall,
the short of two gaps wins, the lock-in and the fade, no ant inside a wall, no pile-up, the home lean,
fruit that shrinks and the same seed repeating exactly.

```sh
node --test js-demos/ant-colony-optimization/tests/model.test.mjs
```

This is a browser study with no native counterpart. It is not fitted to data on real ants. Its speed on
any given computer has not been benchmarked.
