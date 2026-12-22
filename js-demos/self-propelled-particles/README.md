# Marching locusts

A few locusts wander on desert sand, each its own way. Add more and at some number they set off one way, though none
of them leads.

Open `index.html`. It is one file with one library-free script. It uses WebGL 2 and no network.

- **The rule:** about three times a second each locust takes the average heading of all within twelve centimetres,
  itself included, and turns that way with some error (Vicsek and others, 1995).
- **The question:** how many does it take? Buhl and others (2006) watched young desert locusts in a round arena. Few
  of them did not agree, a middling number marched and now and then all turned round, many kept to one way. The model
  on this page does the same.
- **What is added:** the error is larger when the neighbours disagree (a rule Yates and others tried in 2009) and when few are
  near (this page's own). Walls turn the locusts along the track, and they keep a little elbow room. The number it
  takes depends on the size of the track and on how far they look, which were chosen for this page.
- **What the page says** about the march it has measured in the locusts on the screen: that they set off one way, that
  they go the other way now, that they no longer agree.
- **At 250** they take wing and eight remain. Real marching locusts are too young to fly; the page says so.
- **Controls:** hold the sand to add locusts, "Add ten", "Send half off". Keyboard: Enter or plus adds one, minus
  sends half off, Space pauses. Sound is off until you turn it on.
- **Reduced motion:** the page opens paused, locusts appear and leave without hopping, and at 250 they are simply gone.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and check what the page
states.

```sh
node --test js-demos/self-propelled-particles/tests/model.test.mjs
```

This is a browser study, separate from the native `vicsek` engine in `SwarmSim.Core`, whose particles all update at
once on a plain with no walls. It is not fitted to the published measurements, and its speed on any given computer has
not been benchmarked.
