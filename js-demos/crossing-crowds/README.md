# Crossing crowds

Two crowds walk through each other. Nobody is told about lanes, and lanes form anyway.

Open `index.html`. It is one file with no dependencies and no network use.

- **Model:** each person heads for their side at their own walking speed and steers away from the
  bumps they see coming. The avoidance force follows Karamouzas, Skinner and Guy (2014), in which
  the push depends on the time left until two people would touch.
- **Scenes:** a corridor, a crossroads, a doorway and a pillar you can drag.
- **Controls:** how crowded it is, walking speed and door width. Press and hold to stand in the way.
- **Reduced motion:** the page opens paused on a crowd that has already been walking.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and
check each number the page states:

```sh
node --test js-demos/crossing-crowds/tests/model.test.mjs
```

This is a browser study with no native counterpart. It is not fitted to data and must not be used
to plan real buildings or events. Its speed on any given computer has not been benchmarked.
