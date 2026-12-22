# Bait ball

You are a dolphin beside a shoal of sardines. Go round them and they press themselves into a ball.
Hold the ball together and see what comes up from below.

Open `index.html`. It uses the two typefaces in `../type/`, WebGL 2 and no network. The link home works
only on the built site, which is where the landing page is made.

- **Model:** a three-dimensional shoal after Couzin and others (2002). Each fish keeps clear of the
  ones beside it, points the way its neighbours point and swims toward the rest. Fish further off are
  read as groups, a stray turns for the middle of the whole shoal, and each leans back to the depth it
  came from. The fright rule is ours: a frightened fish turns away, hurries, stands closer, and frightens the fish next to it.
- **Controls:** a finger, a mouse or the arrow keys steer the dolphin. C, or the hidden "Circle the shoal" button that Tab reaches, makes it circle by itself. Sound is off until you turn it on.
- **Left alone:** the fish settle into a wheeling ring or a travelling stream. Which one depends on
  how the last fright left them.
- **How many fish:** 2,200 where a finger is the main pointer and 4,000 elsewhere. The page lowers the number and the detail when
  frames take too long, and never goes below about 500.
- **Reduced motion:** the page opens paused on a shoal that has already been swimming.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and
check what the page says about it:

```sh
node --test js-demos/bait-ball/tests/model.test.mjs
```

The birds are only for show, and the whale swims a path we gave it. How many fish it takes is counted.
This is a browser study with no native counterpart, and it is not fitted to real sardines. Its speed on
any given phone or computer has not been benchmarked.
