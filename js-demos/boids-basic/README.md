# Starlings

A flock over a lake at dusk, held together by three rules after Craig Reynolds (1987). Take a rule away and see
what it was for. Then ride along with one bird.

Open `index.html`. It is one file with one library-free script. It uses WebGL 2 and no network.

- **The three rules:** keep apart (turn from a bird nearer than 1.7 metres), match (fly the way your seven nearest
  birds fly, after Ballerini et al., 2008) and stay close (lean toward the middle of the birds around you).
- **What is added:** a weak pull to the roost, a height and a speed to keep, and a little wandering of each bird's
  own. The page says so. In a tight crush a bird checks at most 24 birds in each grid cell round it, so its seven may
  not be the very nearest.
- **What you see when a rule goes:** without "keep apart" the flock crowds into a knot, without "match" it turns into
  a cloud with no common heading, without "stay close" it comes loose. The page says each of these only once it has
  measured it in the flock on the screen.
- **Fright:** a tap startles the birds along that line of sight. A frightened bird jinks one way and back, and its
  neighbours copy it a moment later, so a ripple crosses the flock (after Hemelrijk et al., 2015).
- **Controls:** three rule buttons, tap to startle, drag to look round, "Ride a bird". Keyboard: 1, 2 and 3 for the
  rules, arrow keys to look, Enter to startle, R to ride, Escape to come back, Space to pause. Sound is off until you
  turn it on.
- **Reduced motion:** the page opens paused, cuts to the bird instead of flying there, and keeps the horizon level.
- **Size of the flock:** 1,200 to 3,000 birds, set by the size of the window when the page opens or starts again. On a slow device the
  picture gets coarser, never the flock smaller.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own (two to three minutes) and
check what the page states, for 1,200 and 3,000 birds.

```sh
node --test js-demos/boids-basic/tests/model.test.mjs
```

This is a browser study. The native boids engines in `SwarmSim.Core` are separate implementations. It is not fitted
to data on real birds, and its speed on any given computer has not been benchmarked.
