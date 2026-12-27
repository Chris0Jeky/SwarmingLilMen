# Snowflake

A snow crystal grows in damp air, and you are the weather. Hold for a gust and its six arms run into ferns. Let go and
they widen into plates. When it is done you can send it as a link, and it grows again for whoever opens it.

Open `index.html`. It is one file with one library-free script, and the two typefaces in `../type/`. It
uses WebGL 2 and no other site.

- **The rule** is Gravner and Griffeath's (2008), on a honeycomb of 512 by 512 cells of which a hexagon of about 200,000 is
  used. Each cell holds ice or not, and three amounts of water: vapour, a film on the edge, and ice. Vapour spreads to the
  six neighbours. At the edge a part of it freezes into the film, and a cell joins the crystal when its film is thick
  enough. How thick depends on how many of its neighbours are ice, so hollows fill sooner than flat edges.
- **The weather** is two sets of numbers. Still air gives plates; a gust makes it easier for ice to take hold on an edge,
  thins the air a little, and gives ferns. Both sets were chosen by eye. They are not measured conditions in a cloud.
- **Six arms alike:** no arm looks at another. They meet the same weather at the same step. The warm finger melts a patch.
  Rub one arm out and the three far from it grow on exactly as they would have, cell for cell. The two beside it widen a
  little into the gap.
- **The link** holds the steps at which gusts began and ended, where the warm finger was, and when it was finished. The
  model has no random numbers, so the page grows the same crystal again. Nothing is sent or stored by the page.
- **A name and a picture:** a name can go with the link, after a `~`. Only letters, spaces, points, hyphens and
  apostrophes are kept, 24 at most, both when it is written and when it is read. "Save a picture" makes a PNG of 1200 by
  1200 with the name under the crystal.
- **The colours at the end:** blue ice froze in a gust, gold ice in still air.
- **Controls:** hold anywhere, or the button. "Warm finger" melts where you drag. Keyboard: hold Space for a gust, W for
  the warm finger, arrow keys to move it (Shift for longer steps), Enter to melt, P to pause. A press on the button by
  keyboard or switch starts a gust and the next ends it. Sound is off until you turn it on.
- **Reduced motion:** the page opens paused, and the light and the drifting background stand still.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and check what the page
states. The CPU model diffuses vapour over the whole domain, then tests for attachment only at cells identified as
touching ice in that diffusion pass. The page itself runs the same rule on the graphics card; its shader is unchanged.
There is no automatic test of that part. By hand, on
2026-12-23: after 600 steps with gusts and melts, card and model had the same 2,129 cells of ice, none different. A flake
of 78,514 cells, grown with a rough hand and sent, came out the same cell for cell in Chrome on an AMD card, in Chrome's
software renderer and in Firefox 162. Other makes of graphics card have not been tried.

```sh
node --test js-demos/snowflake/tests/model.test.mjs
```

They take between twenty seconds and a minute and a half.

This is a browser study with no native engine in `SwarmSim.Core`. It is not fitted to measurements of real crystals, and
its speed on any given computer has not been benchmarked.
