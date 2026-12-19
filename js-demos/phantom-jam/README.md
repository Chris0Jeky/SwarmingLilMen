# Phantom jam

Cars follow each other round a 260 m ring. With 17 cars the traffic flows. With 18 a jam grows by
itself, rolls backwards, and fewer cars get past each minute.

Open `index.html`. It is one file with no dependencies and no network use.

- **Model:** the optimal-velocity model of Bando and colleagues (1995), with a term for matching the
  speed of the car ahead, and a last-resort braking rule so that no two cars touch.
- **View:** the ring from above, beside a chart of where every car has been over the last 4 minutes.
- **Controls:** the number of cars, how closely drivers match the car ahead, and the playback speed.
  Tap a car to make it brake.
- **Reduced motion:** the page opens paused on a road that has been busy for 4 minutes. Braking a car
  while paused shows the road two seconds later, still paused.

The model sits between `// MODEL START` and `// MODEL END`. The tests run that part on its own and
check each number the page states:

```sh
node --test js-demos/phantom-jam/tests/model.test.mjs
```

This is a browser study with no native counterpart. Its numbers are tuned to look like town
traffic, not fitted to it. Its speed on any given computer has not been benchmarked.
