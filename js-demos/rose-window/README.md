# Rose window

A dark chapel with a round window. Hold the glass and pour light in. One rule passes it from pane to pane, and a rose
appears that nobody drew. Then break it.

Open `index.html`. It is one file with one library-free script. It uses WebGL 2 and no network.

- **The rule:** a pane holds up to three grains of light, and the number is its colour: dark, blue, red, gold. A pane
  with four or more gives one to each of its four neighbours. Light that reaches the stone rim is lost. This is the
  Abelian sandpile of Bak, Tang and Wiesenfeld (1987).
- **The finger** is repeated eight times round the window, as in a kaleidoscope. The rest of the pattern is the rule's own.
  Once the window is filled up, a tap is one grain in one pane.
- **Break it:** the order in which grains go in does not change where they end (Dhar, 1990). The page keeps a count of the
  grains given at each pane, shuffles them, pours them back while the light is still running, and compares the two windows
  pane by pane. The number it shows is that comparison.
- **Fill it up:** three grains in every pane. One more grain then moves most of the window. After that a grain may move
  nothing or thousands of panes. The page counts the panes that passed light on.
- **Drawn, not modelled:** the colours, the lead (it runs only where two colours meet), the light on the floor and in the
  air, the falling glass, the candles and the cat.
- **Controls:** hold or drag on the glass. Keyboard: arrow keys move a cursor, Space or Enter pours. Sound is off until
  you turn it on.
- **Reduced motion:** the page opens paused on a finished window, the glass goes out without falling, and running
  light glows less.
- **Battery:** at most sixty pictures a second while light runs and about thirty when only the candles move; none when
  paused or hidden.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and check what the page
states. During “Fill it up” each row remembers where its wave reached on the previous frame. A new wave starts from
the centre; the ordinary one-shot fill remains available. The tests compare the two at individual radii as well as
after the next avalanche has settled.

```sh
node --test js-demos/rose-window/tests/model.test.mjs
```

This is a browser study with no native engine behind it. The [Avalanche lab](../avalanche-lab/README.md) has the same rule
as a workbench. Its speed on any given computer has not been benchmarked.
