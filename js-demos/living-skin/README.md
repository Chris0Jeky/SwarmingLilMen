# Living skin

A reef fish in the beam of a dive lamp. Its stripes are a live pattern made by two chemicals. Rub
them off and they grow back. Feed the fish and new stripes open between the old ones.

Open `index.html`. It is one file with no libraries and no network use beyond the site's two
typefaces. It needs WebGL 2 for the drawing.

- **Model:** a two-field Turing system (a FitzHugh-Nagumo type activator and inhibitor) on a
  body-shaped grid with no-flux edges. Explicit Euler on a five point Laplacian, fixed step, seeded.
  It runs on the processor; the graphics card only draws it. This is a simple stand-in, not the
  model of any of the papers below. In real fish the "chemicals" are thought to be mostly pigment
  cells acting on each other.
- **Growth:** a meal resamples both fields onto a larger grid in steps of under two per cent while
  diffusion stays the same. The young fish is itself grown from a smaller one, so that its stripes
  are already as wide as a grown fish's.
- **Skins:** Stripes, Spots, Maze and Rings. They differ in two numbers: a steady push on the first
  chemical, and how much more easily it spreads up and down than sideways.
- **Controls:** rub with a finger or the mouse. Arrow keys move a ring over the fish, holding Enter
  or Space rubs, F feeds, S changes the skin.
- **Reduced motion:** the page opens paused on a finished fish. Rubbing, feeding and changing the
  skin still work and show their result at once.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own, not
the drawing or the buttons, and check: the same seed gives the same skin, a rubbed patch is back within ten
seconds of model time and differs from before, three meals add stripes at about the same width, each
skin makes its kind of pattern, and the fields stay in range.

```sh
node --test js-demos/living-skin/tests/model.test.mjs
```

References: Turing (1952), doi 10.1098/rstb.1952.0012. Kondo and Asai (1995), Nature 376, 765,
doi 10.1038/376765a0. Yamaguchi, Yoshimoto and Kondo (2007), PNAS 104, 4790,
doi 10.1073/pnas.0607790104.

This is a browser study with no native counterpart. It is not fitted to any fish. Its speed on any
given phone has not been measured.
