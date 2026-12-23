# JavaScript Demos

> [`../PROJECT_STATUS.md`](../PROJECT_STATUS.md) is the live source of truth for verified
> implementation, test, and performance state.

Standalone browser-based demonstrations of swarm algorithms and steering behaviors. These demos are simpler, more interactive alternatives to the C# implementation, designed for quick prototyping, education, and demonstrations.

Native implementations cover boids, Vicsek, bounded ant foraging, a global/noiseless Firefly
subset and periodic Gray–Scott fields through six selectable engines. They are independent
implementations: shared names do not promise identical update order, controls, random streams
or trajectories. Avalanche Lab, Ecogenesis, Particle Swarm Optimization,
Crossing crowds, Phantom jam, Bait ball and Snowflake remain browser-only. The
[simulation catalog](../docs/SIMULATION_CATALOG.md) records the integration boundary and discovery
commands; [shared phases and typed buffers](../docs/SIMULATION_KERNEL.md) describe actual native reuse.

## Available Demos

### [Snowflake](./snowflake/)
A snow crystal grows in damp air, and you are the weather. Hold for a gust and its six arms run into ferns, let go and
they widen into plates. Rub one arm out and the others grow on without it. Send the finished one as a link, and it grows
again for whoever opens it.

**[Launch demo](./snowflake/index.html)** · [About the model](./snowflake/README.md)

### [Bait ball](./bait-ball/)
Steer a dolphin round a shoal of sardines in open water. Frightened fish close up, the shoal presses
itself into a ball, and something below notices. Works with a finger, a mouse or the arrow keys.

**[Launch demo](./bait-ball/index.html)** · [About the model](./bait-ball/README.md)

### [Crossing crowds](./crossing-crowds/)
Two crowds of umbrellas cross a rainy street seen from above and sort themselves into stripes.
Turn one crowd with a finger and the stripes turn with it. Press and hold to stand in the crowd
in red, or let the rain stop.

**[Launch demo](./crossing-crowds/index.html)** · [About the model](./crossing-crowds/README.md)

### [Phantom jam](./phantom-jam/)
A ring road at night with twenty cars and a jam nobody caused. Take one car and give it a top speed:
drive a little slower than you like and the jam disappears. Let go and it returns. A curtain of light
shows the road's last minutes, and the jam as a red band leaning against the traffic.

**[Launch demo](./phantom-jam/index.html)** · [About the model](./phantom-jam/README.md)

### [Fireflies](./fireflies/)
A dark river with fireflies in the trees, each on its own beat. Show the lamp about once a second and they take the
beat up, then hold most of it. Follow one to see its clock, and the flashes that move it.

**[Launch demo](./fireflies/index.html)** · [About the model](./fireflies/README.md)

### [Rose window](./rose-window/)
A dark chapel with a round window. Hold the glass and light runs from pane to pane until a rose appears that nobody
drew. Break it, and the same light poured back in shuffled order makes the same window.

**[Launch demo](./rose-window/index.html)** · [About the model](./rose-window/README.md)

### [Firefly Synchrony](./firefly-synchrony/)
Phase-coupled oscillators: global, spatial and ring coupling.

The native [`firefly` engine](../docs/FIREFLY.md) implements global coupling without dynamic noise,
stationary display positions and uniformly distributed natural frequencies. It records phase
metrics and colours report dots by phase; phase is never passed off as physical velocity. Spatial
and ring coupling and the browser's other controls are outside that native subset.

**[Launch demo](./firefly-synchrony/index.html)** · [Integration plan](./firefly-synchrony/docs/IMPLEMENTATION_PLAN.md) · [Verification](./firefly-synchrony/VERIFICATION.md)

### [Starlings](./boids-basic/)
Craig Reynolds' three rules as a flock over a lake at dusk. Take a rule away and see what it was for, startle the
birds, or ride along with one and see the seven it copies.

**[Launch Demo](./boids-basic/index.html)**

### [Living skin](./living-skin/)
A reef fish in the beam of a dive lamp. Its stripes are a live two-chemical pattern: rub them off and they grow back, feed
the fish and new ones open between the old. Four skins from the same two chemicals.

**[Launch demo](./living-skin/index.html)** · [About the model](./living-skin/README.md)

### [Turing Morphogenesis](./turing-morphogenesis/)
Gray–Scott reaction–diffusion fields with editable chemistry and boundaries.

The native [`reaction-diffusion` engine](../docs/REACTION_DIFFUSION.md) implements periodic
five-point U/V evolution with zero kinematic agents, a required field-state fingerprint and
fixed-scale heatmap reports. Browser brushes, alternate boundaries and its nine-point/frame
policy are outside that bounded native subset.

**[Launch demo](./turing-morphogenesis/index.html)** · [Integration plan](./turing-morphogenesis/docs/IMPLEMENTATION_PLAN.md) · [Verification](./turing-morphogenesis/VERIFICATION.md)

### [Marching locusts](./self-propelled-particles/)
A few locusts wander on desert sand, each its own way. Hold the sand to add more until they set off one way, though
none of them leads. The rule is Vicsek's (1995), the question from Buhl and others (2006).

**[Launch demo](./self-propelled-particles/index.html)** · [About the model](./self-propelled-particles/README.md)

### [Night roads](./night-roads/)
A dark country seen from the air. Tap to light a town and a road grows to it, though nobody drew one. One
button shows who did: thousands of agents after Jones's slime mould model (2010). A second scene puts the
cities round Tokyo Bay, roughly, as a nod to the slime mould rail experiment. It is not that map.

**[Launch demo](./night-roads/index.html)** · [About the model](./night-roads/README.md)

### [Avalanche Lab](./avalanche-lab/)
Integer sandpiles with threshold cascades, dissipative sinks and exact mass accounting.

**[Launch demo](./avalanche-lab/index.html)** · [Integration plan](./avalanche-lab/docs/IMPLEMENTATION_PLAN.md) · [Verification](./avalanche-lab/VERIFICATION.md)

### [Night market](./ant-colony-optimization/)
An ant colony carrying fruit home at night by scent. Draw a wall across the trail and the ants find
a way round. Lift it again and most of them keep to the long way, because the short one has no scent, until
you let the scent fade.

**[Launch demo](./ant-colony-optimization/index.html)** · [About the model](./ant-colony-optimization/README.md)

### [Ecogenesis](./ecogenesis/)
Artificial life with inherited controllers, trophic niches, disease, reproduction and lineage clustering.

**[Launch demo](./ecogenesis/index.html)** · [Integration plan](./ecogenesis/docs/IMPLEMENTATION_PLAN.md) · [Verification](./ecogenesis/VERIFICATION.md)

### [Under the fog](./particle-swarm-optimization/)
Particle swarm optimisation as a search for the lowest valley of a country hidden in fog. You sound the
ground with eight lanterns, then 30 searchers look for the same valley. In about one country in five a
second valley fools them. Afterwards you can dig and raise the land and send them out again.

**[Launch demo](./particle-swarm-optimization/index.html)** · [About the model](./particle-swarm-optimization/README.md)

---

## Purpose

These JavaScript demos complement the main C# engine by providing:

1. **Quick Iteration**: Test parameter ranges and behaviors without recompiling
2. **Easy Sharing**: Send a link, no installation required
3. **Educational Value**: Clean, commented code for learning algorithms
4. **Prototyping**: Experiment with new features before C# implementation
5. **Demonstrations**: Show off during presentations and meetings

## Technical Notes

- Each demo is a single HTML file (HTML + CSS + JS). The newer ones also use the two typefaces in `type/`
- No build process or dependencies required
- Vanilla JavaScript (no frameworks)
- HTML5 Canvas for rendering; Bait ball, Starlings, Marching locusts, Fireflies, Living skin, Rose window, Snowflake, Under the fog, Night market and Night roads use WebGL 2
- Optimized for readability over performance

## Running Demos

### Option 1: Direct Open
Simply open any `index.html` file in your browser:
```bash
open js-demos/boids-basic/index.html
```

### Option 2: Local Server (Recommended)
For best results, serve via HTTP:
```bash
cd js-demos/boids-basic
python3 -m http.server 8000
# Visit http://localhost:8000
```

### Option 3: Live Server (VS Code)
If using VS Code with Live Server extension:
- Right-click `index.html` → "Open with Live Server"

## Future Demos

Planned standalone implementations:
- [ ] **Boids Advanced**: Multi-group, FOV filtering, spatial partitioning
- [ ] **Predator-Prey**: Two groups with chase/flee behaviors
- [ ] **Obstacle Avoidance**: Steering around static/dynamic obstacles
- [ ] **Flow Fields**: Following vector fields
- [ ] **Particle Life**: Chemistry-inspired attraction/repulsion matrix
- [x] **Kuramoto Model**: [Firefly Synchrony](./firefly-synchrony/)

## Contributing

When adding new demos:
1. Create a new subdirectory: `js-demos/demo-name/`
2. Include self-contained `index.html` and `README.md`
3. Update this index with a link and description
4. Keep demos simple and educational
5. Comment the code thoroughly
6. Include interactive controls where applicable

## Comparison to C# Engine

| Aspect | C# Engine | JS Demos |
|--------|-----------|----------|
| **Purpose** | Research simulation with explicit scale targets | Education & prototyping |
| **Scale** | Target: 50k-100k agents at 60 interactive FPS remains unmet; see [current core measurements and limits](../PROJECT_STATUS.md#performance-evidence-and-its-limits) | Unmeasured; no dated repository benchmark |
| **Model coverage** | Six native engines: legacy/canonical boids, Vicsek, ACO, bounded Firefly and periodic Gray–Scott | Twelve independent studies; seven still have no native foundation |
| **Shared mechanisms** | Ordered phases, typed double buffers, experiment registry and versioned native state profiles | Each study owns its simulation and UI; shared names do not imply native parity |
| **Optimization** | SoA/typed state and uniform grids where applicable; SIMD remains planned | Direct, readable browser implementations |
| **Platform** | .NET 8.0, desktop | Any modern browser |
| **Use Case** | Research & development | Demos & learning |

The JS demos prioritize **clarity** and **accessibility**. No cross-runtime performance conclusion
is justified until both paths have dated benchmarks under comparable conditions. Current C#
throughput and allocation evidence is centralized in
[PROJECT_STATUS.md](../PROJECT_STATUS.md#performance-evidence-and-its-limits); headless core
measurements do not establish renderer FPS. Earlier legacy samples remain in the
[historical status archive](../docs/archive/PROJECT_STATUS_BEFORE_2026-10-29.md).
