# Particle swarm optimisation: under the fog

A mountain country at blue hour lies under thick fog. Somewhere in it is the lowest valley, with a lake.
You get eight lanterns to find it. Then 30 searchers try, each knowing only the ground under its own feet.

Open `index.html`. It uses the two typefaces in `../type/`, WebGL 2 for the land and the fog, and no network.
The link home works only on the built site, which is where the landing page is made.

- **Play:** tap the fog to sound the depth there. A lantern burns a clear hole and shows the height in metres.
  After the eighth, or when you press "Send the swarm", the searchers go out. The first search takes 15 to 25 seconds; later ones run faster.
- **The surprise:** when the swarm settles the fog lifts and the whole country shows at sunrise: contours, the lake in the
  true lowest hollow, your lanterns and the swarm's path. Sometimes the swarm was fooled by a second valley, and the page says so.
- **Then:** "New country" makes another seeded landscape. On a revealed country, drag on the land to dig a valley or
  raise a hill. The swarm goes out again and answers for the changed land.
- **Keyboard:** arrow keys move a ring (hold Shift to move faster), Enter or Space sounds the ground or digs, `D` and `R`
  choose dig or raise. Everything else is a button.
- **Sound:** off until you turn it on. A soft low tone for each sounding, lower where the ground is lower, a chime when the
  swarm finds a new best place, a chord at sunrise, a little wind.
- **Reduced motion:** the page opens paused on a country a swarm has already searched. Play starts a country of your own
  with the fog held still.

## The model

Standard global-best particle swarm optimisation, as in Kennedy and Eberhart, "Particle swarm optimization", Proceedings of
ICNN'95, 1995, with the inertia weight of Shi and Eberhart, "A modified particle swarm optimizer", 1998:
`v = w v + c1 r1 (own best - x) + c2 r2 (shared best - x)`, with `w = 0.8`, `c1 = c2 = 1.5`, speed capped at 0.2 of the
country's short side per step and a fresh random number for each pull and each axis. Walls stop a searcher.
All 30 move, then all 30 sound their own ground once, then the shared best is updated. The page counts those soundings.

The swarm is shown honestly: it uses 1,500 or more soundings against your eight. The page says so and calls it not a fair race.

The country is invented: broad hills, craggy ridges on the high ground, one narrow deep hollow and a wider, shallower decoy.
It is generated from a seed. A swarm counts as settled when 24 of 30 searchers are within 0.03 of the country's short side
of the best place, or after 82 steps (24.6 seconds), whichever comes first. A swarm is "fooled" when it settles at least
40 m above the lowest ground and in another valley. In another valley but less than 40 m too high, the page says it came close. The tests measure how often that happens (about 1 country in 5,
with settings and window shapes the page can have) and fail if the figure the page states stops being true.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and check each number the
page states:

```sh
node --test js-demos/particle-swarm-optimization/tests/model.test.mjs
```

This is a browser study with no native counterpart. The landscape is not real terrain and the swarm's settings are not tuned
for anything. Its speed on any given phone or computer has not been benchmarked. It times
its own frames and lowers the drawing detail when they run long.
