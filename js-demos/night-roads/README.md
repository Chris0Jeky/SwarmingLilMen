# Night roads

A dark country seen from high up. Tap to light a town, and roads grow to it that nobody drew.

Open `index.html`. It is one file with no dependencies and no network use. It needs WebGL 2 to draw
and says so if the browser has none.

- **Model:** thousands of blind agents after Jones (2010). Each reads the trail at three points
  ahead, turns toward the strongest, steps and leaves trail. Trail spreads and fades. A lit town
  adds trail round itself, like food, and some agents restart there facing another town. Sea and
  storms are walls. The roads are the places where many agents follow each other.
- **Scenes:** a made-up country with a gulf, a cape and an island, opened with five towns already
  joined; and Tokyo Bay, with ten cities (eleven in a tall window) placed by hand and the bay as a wall. Under both, a second
  view that shows the same agents and the same places as a yellow slime mould on a dark dish.
- **Controls:** tap to light a town; tap a town to put it out; drag a town to move it; drag across
  a road to cut it with a storm that heals in 22 seconds. Keyboard: arrows move a cursor (Shift for
  big steps), Enter or Space acts, hold X while moving to cut, M to carry a town, Esc to cancel.
  Buttons turn the sound on, pause, start again, show who built it, switch to Tokyo and open the
  notes. Sound is off until asked for.
- **Reduced motion:** the page opens paused on a finished frame with a Play button, with no drift.
- **Phones:** a graphics card runs about nine times the agents on a finer grid. Without float
  render targets the page falls back to a plain JavaScript step and draws its trail. It lowers the
  picture size and the agent count by itself if frames run long, and stops when the tab is hidden.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and
check each number the page states: agents never enter the sea, an edge or a storm; every pair of
towns is joined and stays joined for ten simulated minutes; a new town far from the roads is joined
within 20 seconds; after a cut across the only road the towns are joined again within 30 seconds;
and the same seed gives the same run.

```sh
node --test js-demos/night-roads/tests/model.test.mjs
```

The model is Jeff Jones, "Characteristics of pattern formation and evolution in approximations of
Physarum transport networks", Artificial Life 16, 127 (2010). The Tokyo scene nods to Tero, Takagi,
Saigusa, Ito, Bebber, Fricker, Yumiki, Kobayashi and Nakagaki, "Rules for Biologically Inspired
Adaptive Network Design", Science 327, 439 (2010), which used a different model, of flow through
tubes, and real rail data. This page does not reproduce that map: the city positions and the coast
are approximate and drawn by hand, and the roads that grow are the roads of this simpler model. The
graphics card version is not step for step the same as the JavaScript one the tests run, so the
tests speak for the rules and the times, not for every pixel. Its speed on any given computer has
not been benchmarked here.
