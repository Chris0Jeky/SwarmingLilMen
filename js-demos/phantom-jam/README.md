# Phantom jam

A ring road at night with twenty cars and a traffic jam that nobody caused. Take one car, give it a
top speed, and drive a little slower than you like: the jam disappears. Let go and it comes back.

Open `index.html`. It is one file with no dependencies and no network use. It needs WebGL 2; without
it the page says so in words.

- **Model:** the optimal-velocity car-following model of Bando and others (1995) on a ring of 260 m.
  Each driver aims for the speed that suits the gap ahead and reacts to the car in front, and both
  take a moment. The page opens on a road that has already run 15 minutes, seed `ring road`, with two
  knots of crawling cars: on average 23 km/h and 29 cars a minute.
- **Your car:** it follows the same rules but never goes above the speed you set (8 to 36 km/h). It
  eases down to that speed at 1.5 m/s squared, so other cars have to match it.
- **The watch:** the page notices from numbers alone. A jam is gone when every car is within 1.5 m/s
  of every other and no brake light is lit, for 12 seconds. It says what it measured: the average
  speed over the last 5 seconds, the flow in cars a minute, and the same two numbers from the last
  minute of jam before you took the car. A flow one car a minute lower than before still reads as a
  win, two lower does not. A new top speed on a road that is still calm is reported as still calm,
  not as another win.
- **Curtain of light:** "Last minutes" stands the road's last two and a half minutes on the ring as a
  wall. Height is how long ago, colour is how fast the traffic was at that place (red slow, blue
  calm). It holds one row every half model second, with the speeds between two cars filled in. The
  jam shows as a red band that leans backwards against the traffic.
- **Time:** the road is shown four times faster than life (2.5 times in the ride view).
- **Controls:** tap or click a car to take it; drag up and down, or use the dial, to set your top
  speed. Keys: left and right choose a car, enter takes or lets go, up and down change the speed by
  1 (shift 4), `C` the curtain, `V` the ride view, `P` pause, escape lets go.
- **Reduced motion:** the page opens paused on a finished frame with a Play button, the camera does
  not drift, and a win brings no wave of light. Sound is off until turned on.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and
check each number the page states, with the seed fixed:

```sh
node --test js-demos/phantom-jam/tests/model.test.mjs
```

What the tests measured with this model, from the page's own opening road:

| top speed | result |
| --- | --- |
| 26 km/h | the jam stays, from every car |
| 24 km/h | the jam goes from some cars (9 of the 20 tried), 31 cars a minute against 29; the limit is near 23.5 to 24 |
| 22 km/h | the jam goes from every one of the 20 cars within about 100 seconds of road time, 28 a minute |
| 10 km/h | the jam goes, 13 a minute |

After you let go the jam is back within about 30 seconds of road time. That is faster than the
minutes a real road would take: the model has identical, perfectly attentive drivers.

This is a browser study with no native counterpart. The numbers are tuned to look like town traffic,
not fitted to it. In the real experiment of Stern and others (2018) the calm car was driven by a
computer; nobody has shown that one driver can do this on a motorway. Frame times were measured only
on one computer, in a headless browser. Sources: Bando, Hasebe, Nakayama, Shibata and Sugiyama,
Physical Review E 51, 1035 (1995), doi 10.1103/PhysRevE.51.1035; Sugiyama and others, New Journal of
Physics 10, 033001 (2008), doi 10.1088/1367-2630/10/3/033001; Stern and others, Transportation
Research Part C 89, 205 (2018), doi 10.1016/j.trc.2018.02.005.
