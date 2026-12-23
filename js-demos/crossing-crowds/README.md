# Crossing crowds

Two crowds of umbrellas cross a rainy street seen from above. The warm crowd is light and the cool
crowd is dark. Nobody is told about stripes, and stripes form anyway. The page opens on crowds that
are already sorted; "Start again" mixes everyone up, and they sort themselves. Turn the cool crowd with a
finger and the stripes turn with it.

Open `index.html`. It is one file with no dependencies and no network use. The two fonts in
`../type/` are the only outside files.

- **Model:** each person walks the way their crowd goes at their own speed and steers away from the
  bumps they see coming. The push follows Karamouzas, Skinner and Guy (2014): it depends on the time
  left until two people would touch. The floor wraps round, so there are no walls.
- **The rule:** the stripes stand at right angles to the line halfway between the two walking
  directions (Mullick and others, 2022). The page does not draw that rule. It measures the stripes
  in the crowd, lights the ground along the measured stripes, and says the angle it measured.
- **Turning:** the dial is on the ground. Drag anywhere to turn the cool crowd, or use the round
  handle. The angle changes while people walk, nobody is replaced, and new stripes stand within
  about 15 seconds. The dial stops at 60 degrees, where narrower stripes are too faint to see.
- **Standing in the crowd:** press and hold to put your own red umbrella where you are. People step
  round it, and the page counts how many did.
- **Rain stops:** a button closes the umbrellas in a wave and brings out a low sun. This is drawing
  only. The walking does not change.
- **Keys:** Left and Right turn by 10 degrees. Enter puts the red umbrella in the crowd, the arrows
  then walk it, and Escape puts it away. Sound is off until you turn it on.
- **Reduced motion:** the page opens paused on a crowd that has already found stripes, with no
  flashing, and Play starts it.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and
check each number the page states, including the stripe angles and the turning time:

```sh
node --test js-demos/crossing-crowds/tests/model.test.mjs
```

The tests take about a minute. This is a browser study with no native counterpart. It is not fitted
to data and must not be used to plan real buildings or events. Its speed on any given computer has
not been benchmarked beyond comparing before and after a change.
