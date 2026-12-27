# SwarmingLilMen

> [`PROJECT_STATUS.md`](PROJECT_STATUS.md) is the live source of truth for verified implementation,
> test, and performance state; older plans and milestone prose are context only.

SwarmingLilMen explores the smallest reusable contracts for a generalized experimental engine for
emergent systems in C#/.NET 8.0. Six native engines are selectable: legacy and canonical
boids, Vicsek particles, scalar-field ant foraging, a bounded Firefly oscillator model, and
field-only Gray–Scott reaction diffusion. Shared
phase execution and typed current/next buffers now complement the experiment spine; a universal
world, topology or observation model remains open. The scale figures below are goals, not achieved
throughput claims.

![Status](https://img.shields.io/badge/status-early%20development-orange)
![.NET](https://img.shields.io/badge/.NET-8.0-blue)
![License: GPL v3](https://img.shields.io/badge/license-GPLv3-blue)

## 🎯 Project Goals

- **Emergence over scripts**: Few simple, composable rules → rich macro patterns
- **Performance target (unmet)**: 50k-100k agents at 60 FPS interactive; 1M+ headless
- **Determinism**: Fixed-timestep legacy and canonical paths reproduce ordered agent positions and
  velocities for a matching .NET 8 binary, platform, supported seed, configuration, timestep, and
  ordered input sequence. Experiment manifests verify the final kinematic state and complete
  deterministic CSV on replay. ACO, Vicsek, Firefly and reaction diffusion additionally verify versioned native
  model-state fingerprints, including state that motion cannot reveal. Checkpoint restoration is
  not implemented, and arbitrary cross-platform identity remains unproven; see
  [measured determinism scope](docs/DETERMINISM.md) and [profile coverage](docs/MODEL_STATE_HASHES.md)
- **Observability**: Metrics, snapshots, profiling, property tests, benchmarks
- **Extensibility**: Small public API, Structure-of-Arrays internals, modular systems

## 📝 Implementation Note

This project is undergoing an architectural transition from an aggregate-driven systems approach
to independently testable, Reynolds-style steering rules. Two boids implementations coexist:
- **Legacy** (default renderer): Aggregate-driven SoA steering systems architecture
- **Canonical** (`--canonical` flag): Three steering rules, an equivalence-tested spatial contract,
  reusable researcher telemetry, and named force policies with bounded observations. The default
  enhanced composition preserves its shared force budget; a public classic-Reynolds configuration
  uses independent rule clamps. Instrumentation UX and multi-group semantics remain incomplete

For developers: See [`docs/archive/IMPLEMENTATION_EVOLUTION.md`](docs/archive/IMPLEMENTATION_EVOLUTION.md)
for the preserved story of the pivot and `PROJECT_STATUS.md` for current evidence. New boids
behavior targets the canonical implementation. Models with different state or update equations
belong in their own `Core/<Model>/` foundation and reuse the shared mechanisms where they fit.

## ✨ Current Capabilities

- ✅ Data-oriented design with Structure of Arrays (SoA) layout
- ✅ Fixed-timestep seeded legacy and canonical paths have exact 500-tick ordered-kinematic-hash
  coverage, including wander-enabled and two-process headless checks on the same platform/runtime
- ✅ Agent-genome data structures and mutation API
- ✅ Configurable simulation parameters with presets
- ✅ Strict native JSON configurations and layered scenario resolution
- ✅ Radius-complete legacy grid sensing with periodic seam handling
- ✅ Canonical zero-allocation warm-tick regressions and a dedicated BenchmarkDotNet route
- ✅ Raylib-free experiments with native configurations, versioned manifests and exact CSV replay
- ✅ Registered analysis channels, periodic centroids and opt-in exact nearest-neighbor statistics
- ✅ Sequential seed/parameter sweeps with stable summary rows and replayable cell manifests
- ✅ Vicsek particles, a scalar-field ant colony, global Firefly oscillators and field-only reaction diffusion
- ✅ Shared ordered phases for four distinct model families, with typed buffers for particles, oscillators and U/V fields
- ✅ Engine discovery with native defaults, state, metrics and replay capabilities
- ✅ Schema 3 native model-state verification alongside unchanged v1 kinematic hashes
- ✅ Display-free filmstrips, run reports and a one-command behaviour gallery
- ✅ Explicit zero-agent field models, native concentration metrics and fixed-scale heatmap reports
- ✅ Named deterministic random streams and bounded, injectable force-policy compositions
- ✅ Public classic-Reynolds configuration with independent rule clamps and named enable controls
- ✅ Four-model headless comparison with five data recipes, five fixed seeds and locked metric bands
- ✅ Legacy uniform-grid boids pipeline and interactive Raylib renderer
- ✅ Opt-in canonical single-group renderer with steering instrumentation
- ✅ xUnit inventory whose non-performance subset forms the hosted CI gate; see the verified-state
  block at the top of `PROJECT_STATUS.md` for the current measured counts

### Remaining Direction

[Epic #10](https://github.com/Chris0Jeky/SwarmingLilMen/issues/10) defines the execution order.

- **Composition:** preserve the exact default traces while addressing the measured small-population
  cost of the new bounded policy API (#27). See [composition and its limits](docs/CANONICAL_COMPOSITION.md).
- **Proof of generality:** [Vicsek](docs/VICSEK.md), [scalar-field ACO](docs/ACO.md), the bounded
  [Firefly port](docs/FIREFLY.md) and [reaction diffusion](docs/REACTION_DIFFUSION.md) reuse the experiment spine and
  [shared phase mechanisms](docs/SIMULATION_KERNEL.md). Firefly adds phase/frequency state without
  encoding phase as physical velocity. Gray–Scott adds two evolving fields and
  [field-only observations](docs/FIELD_OBSERVATIONS.md). Richer topology, lifecycle and
  remaining browser-study ports still need concrete contracts; see the
  [integration map](docs/SIMULATION_CATALOG.md).
- **Behavioral parity:** the [comparison harness](docs/BEHAVIORAL_PARITY.md) and
  [legacy retirement checklist](docs/LEGACY_RETIREMENT.md) are implemented. Full scientific
  qualification passes on the recorded platforms, while the measured primary matrix remains
  above the 60-second goal (#28).
- **Renderer readiness:** qualify native input/human acceptance for the new
  [rule-control inspection visuals](docs/CANONICAL_INSPECTION.md) and define the remaining faster/slower
  overtaking scenario (#40/#41). Nineteen quantitative canonical cases now cover integrated and
  named-rule behavior. Controls and configuration have
  [native Linux verification](docs/NATIVE_UI_VERIFICATION.md); the historical allocation
  observation remains tracked in #20.
- **Longer-term research:** multi-group behavior, lifecycle/evolution and performance approaches
  such as SIMD or parallel execution remain proposals, not shipped engine capabilities. The
  [vision](docs/ROADMAP-VISION.md) records the deferral boundary.

## 🚀 Quick Start

### Prerequisites
- [.NET 8.0 SDK](https://dotnet.microsoft.com/download/dotnet/8.0), as selected by `global.json`
- Windows, Linux, or macOS
- (Recommended) [JetBrains Rider](https://www.jetbrains.com/rider/) or Visual Studio 2022

### Building
```bash
# Clone the repository
git clone https://github.com/Chris0Jeky/SwarmingLilMen.git
cd SwarmingLilMen

# Restore and build the solution in the configuration used by CI
dotnet restore SwarmingLilMen.sln
dotnet build SwarmingLilMen.sln -c Release --no-restore

# CI gate. Rebuild after source changes before using --no-build.
# Category=Performance measurements run separately and are excluded from the ordinary gate.
dotnet test SwarmingLilMen.sln -c Release --no-build --filter "Category!=Performance" -- RunConfiguration.TreatNoTestsAsError=true
```

### Running the Simulation
```bash
# Discover native models and inspect a model's configuration/state/metrics
dotnet run --project SwarmSim.Cli -c Release -- --list-engines
dotnet run --project SwarmSim.Cli -c Release -- --engine aco --describe-engine --json

# Run the bounded global oscillator model; report colours show phase at fixed positions
dotnet run --project SwarmSim.Cli -c Release -- --engine firefly --config scenarios/firefly/base.json --ticks 1000 --agents 128 --seed 21 --visual --out runs/

# Run the field-only Gray–Scott model; dimensions come from config and colours show V concentration
dotnet run --project SwarmSim.Cli -c Release -- --engine reaction-diffusion --config scenarios/reaction-diffusion/base.json --ticks 1000 --agents 0 --seed 7 --visual --out runs/

# Launch the interactive renderer
dotnet run --project SwarmSim.Render

# Display options, interactive controls and presets without opening the simulation window
dotnet run --project SwarmSim.Render -- --help

# Show only the registered presets
dotnet run --project SwarmSim.Render -- --list-presets

# Run a headless canonical experiment and write manifest/metrics/log artifacts
dotnet run --project SwarmSim.Cli -c Release -- --scenario balanced --seed 7 --ticks 600 --agents 400 --out runs/

# Use a native legacy configuration
dotnet run --project SwarmSim.Cli -c Release -- --engine legacy --config configs/balanced.json --seed 7 --ticks 600 --out runs/

# Run the bounded 3-seed × 4-value example (12 experiment cells)
dotnet run --project SwarmSim.Cli -c Release -- --sweep configs/sweep-example.json --out sweeps/

# Run one of the fixed behavioral comparison cases across all four models and five seeds
dotnet run --project SwarmSim.Parity -c Release -- run --scenario S2_RING_16 --out runs/parity-ring

# Run the BenchmarkDotNet suite
dotnet run --project SwarmSim.Benchmarks -c Release

# Measure complete canonical ticks and allocations
dotnet run --project SwarmSim.Benchmarks -c Release -- --canonical
```

For reusable configuration and telemetry APIs, see the
[experiment foundation guide](docs/EXPERIMENT_FOUNDATION.md).
For every browser study's native integration status and machine-readable engine discovery, see
the [simulation catalog](docs/SIMULATION_CATALOG.md).

While the renderer is running:
- Press **H** to toggle the engine-specific help panel; input, help, HUD labels and printed controls
  share one inventory. See [`docs/CONTROLS.md`](docs/CONTROLS.md) and the
  [native Linux verification](docs/NATIVE_UI_VERIFICATION.md).
- Legacy renderer: press **F12** to toggle the snapshot/debug overlay (shows interpolation details).
- Canonical renderer: press **O** to toggle the interaction overlay and **Tab** to cycle the tracked
  boid.
- See [`docs/CONTROLS.md`](docs/CONTROLS.md) for a printable list of every mouse/keyboard shortcut.

### Command-Line Options
SwarmSim.Render now accepts a lightweight CLI so you can start with presets or external configs without modifying code:

```text
Usage: SwarmSim.Render [OPTIONS]

Options:
  -h, --help                Show this help message and exit
  -v, --version             Show version information
  -l, --list-presets        List built-in presets and exit
  -p, --preset NAME         Load a registered preset (e.g., balanced, strong-separation)
  -c, --config FILE         Load configuration from JSON file (e.g., configs/peaceful.json)
  -n, --agent-count N       Override initial agent count (default: 400)
  -b, --benchmark           Print migration guidance for SwarmSim.Cli (deprecated)
      --canonical           Launch the single-group canonical boids renderer
      --minimal             Launch the minimal debugging harness

Examples:
  SwarmSim.Render
  SwarmSim.Render --preset balanced
  SwarmSim.Render --config configs/warbands.json -n 5000
  dotnet run --project SwarmSim.Cli -- --engine canonical --ticks 600

Legacy interactive controls (default renderer):
PARAMETERS (1-8 to select)
  1: Select Separation weight
  2: Select Alignment weight
  3: Select Cohesion weight
  4: Select Separation radius
  5: Select Sense radius
  6: Select Max speed
  7: Select Max force
  8: Select Friction (Damped only)
  Up/+/KP+: Increase selected parameter
  Down/-/KP-: Decrease selected parameter
  Shift: Hold for fine adjustment with any adjust key
  Friction is inactive with ConstantSpeed (Damped only).
PRESETS
  F1: Load Balanced (Recommended)
  F2: Load Strong Separation
  F3: Load Tight Flocking
  F4: Load Fast & Loose
  F5: Load Slow & Cohesive
WORLD
  P: Print current parameters to the console
  R: Reset/respawn the world
  Esc: Quit
  Left click: Spawn up to 50 agents at cursor (group 0)
  Right click: Spawn up to 50 agents at cursor (group 1)
  Space: Spawn up to 100 random agents across groups
  X: Shake (add random velocity)
  C: Export CSV snapshot
VISUALIZATION
  H: Toggle this help overlay
  V: Toggle velocity vectors
  S: Toggle sense radius circles (below 100 agents)
  N: Toggle tracked-agent neighbor connections
  F12: Toggle snapshot/debug overlay

Canonical interactive controls (--canonical):
PARAMETERS (1-8 to select)
  1: Select Separation weight
  2: Select Alignment weight
  3: Select Cohesion weight
  4: Select Separation radius
  5: Select Sense radius
  6: Select Target speed
  7: Select Max force
  8: Select Field of view
  Up/+/KP+: Increase selected parameter
  Down/-/KP-: Decrease selected parameter
  Shift: Hold for fine adjustment with any adjust key
PRESETS
  F1: Load Balanced (Recommended)
  F2: Load Strong Separation
  F3: Load Tight Flocking
  F4: Load Fast & Loose
  F5: Load Slow & Cohesive
WORLD
  P: Print current parameters to the console
  R: Reset/respawn the world
  Esc: Quit
VISUALIZATION
  H: Toggle this help overlay
  S: Toggle named separation rule
  A: Toggle named alignment rule
  C: Toggle named cohesion rule
  O: Toggle interaction overlay
  Tab: Cycle inspected boid

Available presets:
  balanced        - Balanced (Recommended) :: Canonical boids tuning with smooth flocking
  strong-separation - Strong Separation :: Agents prioritize personal space, useful for dense scenes
  tight-flocking  - Tight Flocking :: Emphasizes cohesion/alignment for ribbon-like formations
  fast-loose      - Fast & Loose :: Higher speed ceiling with lighter cohesion
  slow-cohesive   - Slow & Cohesive :: Lower speed with high cohesion for schooling behavior
```

`SwarmSim.Render --benchmark` now prints migration guidance and exits successfully without
starting a simulation, including when combined with `--canonical`. Use `SwarmSim.Cli` for
headless runs and replay, or `SwarmSim.Benchmarks` for throughput/allocation measurements.
See [headless experiments](docs/HEADLESS_EXPERIMENTS.md) for configuration, artifact, and replay contracts.

Use `SwarmSim.Cli --list-metrics` to discover channels, and `--metrics population,centroidX,centroidY`
to select their CSV order. Deterministic selections support exact manifest replay; explicit runtime
channels record operational costs and disable exact replay. Definitions and analysis costs are in
[the metrics contract](docs/METRICS.md).

Renderer startup applies `--preset` before `--config`, so omitted file fields retain the selected
preset's values. Both renderer modes use `SimConfig` files (use `MaxSpeed`, not `TargetSpeed`).
Native canonical files with `TargetSpeed` belong to the headless CLI. The existing five-entry F-key menu and default renderer profile are preserved.
See [renderer configuration](docs/RENDERER_CONFIGURATION.md) and
[canonical telemetry](docs/CANONICAL_RENDER_TELEMETRY.md) for the tested contracts and manual-check scope.

Exit codes: `0` success; `1` the `--config` file failed to load; `2` usage error — an unknown
`--preset`, an unrecognised option or unexpected argument (for example a mistyped `--agnet-count`),
or a missing, empty or malformed option value (for example `-n abc`, `-n 0`, `--preset ""`, or
`--config` with no path or followed by another option), reported on stderr with the option and
value. A usage error takes precedence over `--help`, `--version` and `--list-presets`. Agent counts
accept surrounding whitespace and a leading `+` (`-n +5`).

Both renderer modes use the shared [control inventory](docs/CONTROLS.md#executable-inventory-and-verification)
for input and help. [Native verification](docs/NATIVE_UI_VERIFICATION.md) records automated Linux UI
checks; human sign-off, Windows/macOS GUI coverage and renderer FPS remain unverified.

Example:
```bash
dotnet run --project SwarmSim.Render -- --preset fast-loose --agent-count 5000
dotnet run --project SwarmSim.Render -- --config configs/warbands.json
```

Sample configuration files live in the [`configs/`](configs) directory and demonstrate how to tweak `SimConfig` via JSON.
For recipes see [`docs/CONFIGURATION_COOKBOOK.md`](docs/CONFIGURATION_COOKBOOK.md) and for parameter
effects see [`docs/PARAMETER_GUIDE.md`](docs/PARAMETER_GUIDE.md).

### Understanding Parameters
- [`docs/PARAMETER_GUIDE.md`](docs/PARAMETER_GUIDE.md) explains every major field (vision, weights, collision avoidance, etc.) and how changing it affects behaviour.
- [`docs/CONFIGURATION_COOKBOOK.md`](docs/CONFIGURATION_COOKBOOK.md) provides ready-made recipes (balanced, peaceful, warbands) you can copy and modify.

## 🌐 JavaScript Demos

For quick prototyping, demonstrations, and learning, we provide standalone browser-based implementations:

These studies are independent browser implementations. Native foundations cover boids,
Vicsek, bounded ant foraging, the global/noiseless Firefly subset and periodic Gray–Scott fields;
shared names do not imply matching controls or trajectories. Avalanche Lab, Ecogenesis, Particle
Swarm Optimization, Crossing crowds, Phantom jam and Snowflake remain browser-only. See the [integration map](docs/SIMULATION_CATALOG.md).

### [Snowflake](js-demos/snowflake/)

A snow crystal you grow with one finger: a gust makes ferns, still air makes plates. Its arms look alike because they
share the weather, not because they know of each other. After Gravner and Griffeath (2008). A finished one can be sent as
a link.

### [Fireflies](js-demos/fireflies/)

Hundreds of fireflies in the trees along a dark river, each on its own beat. Show them one with a lamp and they keep
it. The clocks nudge each other after Winfree (1967).

### [Rose window](js-demos/rose-window/)

A dark chapel with a round window. Pour light in and the Abelian sandpile rule (Bak, Tang and Wiesenfeld, 1987) draws a
rose. Break it, and the same grains in shuffled order make the same window again.

### [Firefly Synchrony](js-demos/firefly-synchrony/)

Phase-coupled oscillators with global, spatial and ring coupling in the browser. The native
[`firefly` engine](docs/FIREFLY.md) implements global, noiseless coupling with stationary positions,
uniform natural frequencies, phase metrics and display-free reports. Spatial/ring coupling and
the browser's other controls are outside that native subset.

### [Living skin](js-demos/living-skin/)

A reef fish whose stripes are a live two-chemical pattern. Rub them off and they grow back. Feed the fish and new stripes
open between the old ones, as Kondo and Asai saw in a growing angelfish (1995).

### [Turing Morphogenesis](js-demos/turing-morphogenesis/)

Gray–Scott reaction–diffusion fields with editable chemistry and boundaries. The native
[`reaction-diffusion` engine](docs/REACTION_DIFFUSION.md) supplies periodic five-point U/V evolution,
zero-agent experiments, complete field-state replay and fixed-scale heatmaps. Browser brushes,
alternate boundaries and nine-point/frame cadence are outside the native subset.

### [Avalanche Lab](js-demos/avalanche-lab/)

Integer sandpiles with threshold cascades, sinks and mass accounting. A native port needs bounded
relaxation work and explicit unfinished-event state rather than treating topplings as physical time.

### [Ecogenesis](js-demos/ecogenesis/)

Synthetic ecology with inherited controllers, resources, disease, reproduction and lineage
clustering. Legacy configuration names do not implement this browser model's lifecycle.

### [Crossing crowds](js-demos/crossing-crowds/)

Two crowds walk through each other and form lanes by themselves, in a corridor, at a crossroads,
through a doorway and round a pillar.

### [Phantom jam](js-demos/phantom-jam/)

Cars on a ring road. One car too many, and a jam appears by itself and rolls backwards.

### [Starlings](js-demos/boids-basic/)
A flock over a lake at dusk, held together by Reynolds' three rules. Take a rule away and see what it was for,
then ride along with one bird and see the seven it copies.

### [Marching locusts](js-demos/self-propelled-particles/)
A few locusts wander on desert sand, each its own way. Add more until they set off one way, though none of them
leads. The rule is Vicsek's (1995), the question from Buhl and others (2006).

### [Night market](js-demos/ant-colony-optimization/)
An ant colony that finds its way by scent. Draw a wall across the trail, watch the ants find a way round,
then lift it and see most of them keep to the long way.

### [Under the fog](js-demos/particle-swarm-optimization/)
Particle swarm optimisation as a search for the lowest valley of a country hidden in fog. Look for it
yourself with eight lanterns, then send 30 searchers.

### [Night roads](js-demos/night-roads/)
Tap to light a town in a dark country and watch a road grow to it. Then see who built it: a slime mould model
after Jones (2010).

**Quick start:**
```bash
# Just open in your browser
open js-demos/boids-basic/index.html
open js-demos/self-propelled-particles/index.html
open js-demos/ant-colony-optimization/index.html
open js-demos/particle-swarm-optimization/index.html

# Or serve with a local server
cd js-demos/particle-swarm-optimization  # or any other demo
python3 -m http.server 8000
# Visit http://localhost:8000
```

These demos are perfect for:
- **Quick iteration**: Test parameters without recompiling C#
- **Demonstrations**: Easy to share, no installation needed
- **Learning**: Clean, commented code showing core algorithms
- **Prototyping**: Experiment before implementing in C#

See [`js-demos/README.md`](js-demos/README.md) for all available demos and details.

## 📁 Project Structure

```
SwarmingLilMen/
├── SwarmSim.Core/          # Core simulation library
│   ├── Genome.cs           # Agent genetics
│   ├── AgentState.cs       # Behavioral state flags
│   ├── SimConfig.cs        # Configuration system
│   ├── World.cs            # Main simulation with SoA data
│   ├── Systems/            # Legacy per-tick sense, behavior, wander, and integrate
│   ├── Spatial/            # Uniform grid for neighbor queries
│   ├── Diagnostics/        # Kinematic v1 and versioned native model-state hashes
│   ├── Simulation/         # Ordered phases and typed current/next buffers
│   ├── Configuration/      # JSON round-trip and layered scenario resolution
│   ├── Metrics/            # Registered analysis probes and invariant writers
│   ├── Canonical/          # New canonical boids implementation
│   ├── Vicsek/             # Synchronous self-propelled particles
│   ├── Aco/                # Ant foraging with a scalar pheromone field
│   ├── Firefly/            # Global phase-coupled oscillators
│   ├── ReactionDiffusion/  # Field-only Gray–Scott U/V concentrations
│   └── Utils/              # Math and RNG utilities
├── SwarmSim.Cli/           # Display-free experiments, artifacts and manifest replay
├── SwarmSim.Parity/        # Fixed four-model comparisons and metric envelopes
├── SwarmSim.Render/        # Raylib-cs visualization
├── SwarmSim.Tests/         # xUnit test suite
├── SwarmSim.Benchmarks/    # BenchmarkDotNet performance tests
├── js-demos/               # Browser-based standalone demos
│   ├── boids-basic/        # Interactive boids simulation
│   ├── self-propelled-particles/  # Vicsek model (phase transitions)
│   ├── ant-colony-optimization/   # ACO pathfinding (stigmergy)
│   ├── fireflies/         # Fireflies that find one beat (browser-only)
│   ├── firefly-synchrony/  # Phase-coupled oscillators
│   ├── turing-morphogenesis/ # Independent Gray–Scott demo; periodic native subset available
│   ├── living-skin/       # A fish with a live Turing pattern for a skin (browser-only)
│   ├── rose-window/       # The sandpile rule as stained glass (browser-only)
│   ├── snowflake/         # Snow crystals shaped by your weather (browser-only)
│   ├── avalanche-lab/     # Integer sandpiles (browser-only)
│   ├── ecogenesis/        # Synthetic ecology (browser-only)
│   ├── crossing-crowds/   # Two crowds forming lanes (browser-only)
│   ├── phantom-jam/       # Traffic jams on a ring road (browser-only)
│   ├── night-roads/       # Slime mould roads between towns (browser-only)
│   └── particle-swarm-optimization/ # PSO (continuous optimization)
├── docs/                  # Live guides, roadmap vision, and dated archive
│   ├── CONFIGURATION_COOKBOOK.md
│   ├── CONTROLS.md
│   ├── PARAMETER_GUIDE.md
│   ├── PHASE_3_READINESS_CHECKLIST.md
│   ├── QUICKSTART.md
│   ├── README.md             # Documentation index
│   ├── RENDERER_GUIDE.md
│   ├── ROADMAP-VISION.md
│   ├── SIMULATION_MECHANICS_EXPLAINED.md
│   └── archive/            # Historical plans and narratives
├── configs/                # JSON configuration presets
├── AGENTS.md                # Thin Codex adapter (points at CLAUDE.md)
├── CLAUDE.md               # Shared agent contract: tier, commands, seam checks, pitfalls
├── CONTRIBUTING.md          # Developer setup and workflow
├── LICENSE                  # GNU GPL v3 license
├── PROJECT_STATUS.md       # Implementation tracker
└── README.md               # This file
```

## 🎮 How to Use

### Creating a Simulation

```csharp
using SwarmSim.Core;

// Create a configuration (or use a preset)
var config = SimConfig.PeacefulFlocks(); // or new SimConfig()

// SimConfig is the preferred seed source
var world = new World(config);

// Spawn some agents
world.SpawnAgentsInCircle(
    centerX: 500f,
    centerY: 500f,
    radius: 100f,
    count: 1000,
    group: 0
);

// Run the simulation
while (true)
{
    world.Tick();

    // Access agent data for rendering
    var positionsX = world.GetPositionsX();
    var positionsY = world.GetPositionsY();
    var groups = world.GetGroups();

    // Get statistics
    var stats = world.GetStats();
    Console.WriteLine($"Agents: {stats.AliveAgents}, Avg Energy: {stats.AverageEnergy:F1}");
}
```

### Configuration Presets

```csharp
// Peaceful flocking behavior
var peaceful = SimConfig.PeacefulFlocks();

// Warbands-flavoured group settings; combat remains future Phase 3 behavior
var combat = SimConfig.Warbands();

// High mutation settings; reproduction/evolution remains future Phase 4 behavior
var evolution = SimConfig.RapidEvolution();

// Or customize everything
var custom = new SimConfig
{
    WorldWidth = 1920f,
    WorldHeight = 1080f,
    MaxSpeed = 10f,  // world-position units per second
    MaxForce = 2.5f,
    SenseRadius = 60f,
    // ... 30+ parameters available
};
```

## 🧪 Testing

```bash
# CI gate (same commands as Quick Start). Category=Performance timing facts run Release-only and are reported-only evidence.
dotnet build SwarmingLilMen.sln -c Release
dotnet test SwarmingLilMen.sln -c Release --no-build --filter "Category!=Performance" -- RunConfiguration.TreatNoTestsAsError=true

# Run with detailed output
dotnet test SwarmingLilMen.sln -c Release --no-build --filter "Category!=Performance" --logger "console;verbosity=detailed" -- RunConfiguration.TreatNoTestsAsError=true

# Run specific test class
dotnet test SwarmSim.Tests/SwarmSim.Tests.csproj -c Release --no-build --filter "FullyQualifiedName~RngTests" -- RunConfiguration.TreatNoTestsAsError=true

# Run the same gate with coverage (coverlet.collector is already referenced)
dotnet test SwarmingLilMen.sln -c Release --no-build --filter "Category!=Performance" --collect:"XPlat Code Coverage" -- RunConfiguration.TreatNoTestsAsError=true
```

For the fastest check of every foundation, with no display, run:

```bash
dotnet run --project SwarmSim.Cli -c Release -- --gallery scenarios/gallery.json --out runs
```

It prints one pass or fail line per scenario and writes an `index.html` of filmstrips. Add `--visual` to any run, replay or
sweep for the same pictures. See [visual reports and the gallery](docs/HEADLESS_EXPERIMENTS.md#visual-reports).

For quick native visual feedback, run:

```bash
dotnet run --project tools/RendererProbe -c Release
```

It prints a local HTML gallery and returns pass/fail for eight deterministic captures and 112
native-input/pixel checks. The JSON report records observed forces, counts and build hashes.
Linux CI runs it under Mesa/Xvfb and retains the images for both the integration ref and exact
PR head. See [the probe guide and acceptance limits](docs/CANONICAL_INSPECTION.md#fast-visual-feedback).

## 📊 Benchmarking

```bash
# Canonical complete-tick throughput and allocation measurements
dotnet run --project SwarmSim.Benchmarks -c Release -- --canonical

# Legacy tick and grid suites (always use Release configuration)
dotnet run --project SwarmSim.Benchmarks -c Release

# Results will be in BenchmarkDotNet.Artifacts/
```

## 🎨 Architecture Highlights

### Structure of Arrays (SoA)
Agents are stored in parallel arrays for cache efficiency and SIMD potential:
```csharp
float[] X, Y;              // Position
float[] Vx, Vy;            // Velocity
float[] Energy, Health;    // Resources
Genome[] Genomes;          // Genetics
```

### Systems Pipeline
The active legacy path rebuilds the uniform grid, then runs these systems in sequence each tick
(`SwarmSim.Core/World.cs` (`World.Tick`)):
1. **SenseSystem** - Query same-group neighbors and aggregate boids inputs
2. **BehaviorSystem** - Convert separation, alignment, and cohesion inputs to steering
3. **WanderSystem** - Optional wander contribution
4. **IntegrateSystem** - Apply steering, speed constraints, and boundary behavior

Combat, forage, reproduction, metabolism, and lifecycle systems remain future Phase 3+ work.

### Performance Principles
- Allocation-conscious hot paths; canonical warm-step and reusable-capture allocation tests run in CI
- No LINQ, delegates, or boxing in hot paths
- Tight `for` loops with hoisted invariants
- Direct/static calls over virtual in inner loops

## 📈 Performance Targets and Evidence

The interactive objective is **50k-100k agents at 60 FPS** and the headless objective is **1M+
agents**. Both are targets; neither is currently verified. Measured canonical ticks at 50k still
exceed the 16.67 ms/tick budget before renderer work is counted.

Run the legacy timing probes and the separate canonical benchmark:

```bash
dotnet build SwarmingLilMen.sln --configuration Release
dotnet test SwarmSim.Tests/SwarmSim.Tests.csproj --configuration Release --no-build --filter "Category=Performance" --logger "console;verbosity=detailed" -- RunConfiguration.TreatNoTestsAsError=true
dotnet run --project SwarmSim.Benchmarks -c Release --no-build -- --canonical
```

| Evidence | State |
|----------|-------|
| Legacy tick at 1k / 10k / 50k agents | Historical measurements; see the dated [status archive](docs/archive/PROJECT_STATUS_BEFORE_2026-10-29.md) |
| Legacy 50k grid rebuild | Measured; grid-only, not full simulation cost |
| Canonical throughput | BenchmarkDotNet measurements at 1k/10k/50k, with workload and host caveats in [`PROJECT_STATUS.md`](PROJECT_STATUS.md) |
| Renderer FPS | Unmeasured — the timing tests open no window |
| Allocations per tick | Zero current-thread allocations in 1,000-warm-tick regressions, with capture off or reused; benchmark observations and limits in [`PROJECT_STATUS.md`](PROJECT_STATUS.md) |

The measured numbers, distributions, workload and machine details are maintained in
`PROJECT_STATUS.md`; historical samples remain dated in its archive. Results from different engines,
densities or machines are not interchangeable.

The bounded headless canonical experiment compares complete observable trajectories against the
naive spatial index, reports allocations and replays dense neighbor selection with operation counts:

```bash
dotnet run --project SwarmSim.Benchmarks -c Release -- --canonical-experiment
```

It uses at most 256 agents and does not launch BenchmarkDotNet or a renderer. See
[method, counterexamples and measured limits](docs/CANONICAL_EXPERIMENT.md). General experiments
use the separate [headless runner](docs/HEADLESS_EXPERIMENTS.md), which supports all six native engines.

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup, IDE configuration, and workflow guidelines.

Quick checklist:
- Follow the architecture principles in `CLAUDE.md`
- Write tests for new features
- Keep the hot path allocation-free
- Update `PROJECT_STATUS.md` when completing milestones
- Profile performance regularly with dotTrace/dotMemory

## 📋 Development Status

Legacy Phases 0-2, fixed-timestep running, snapshot interpolation, and the renderer are implemented.
The experiment foundation now includes headless runs, registered metrics, exact manifest replay
and sequential sweeps. Seeded same-platform reproducibility, spatial-index equivalence,
force-budget enforcement and explicit telemetry are covered. Bounded named force composition and
public classic mode now preserve the default traces and old manifests; their measured performance
cost is recorded. The four-model parity harness now records reproducible inputs, per-tick
metrics and locked multi-seed bands; remaining qualification and runtime work is explicit.
The six native engines now share discovery and the experiment spine. Vicsek, ACO, Firefly and
reaction diffusion also reuse ordered phase execution; particles, oscillators and U/V fields
share typed double-buffer publication.
Their schema 3 fingerprints cover native state beyond motion and preserve older replay contracts.
Field-only capture is implemented; remaining browser-study ports, instrumentation UX and multi-group semantics
remain open. No checkpoint restoration or general cross-model interaction protocol is implied. See
[PROJECT_STATUS.md](PROJECT_STATUS.md) for the verified queue.

## 🔧 Troubleshooting

### Build Issues
```bash
# Clean and rebuild
dotnet clean SwarmingLilMen.sln -c Release
dotnet restore SwarmingLilMen.sln
dotnet build SwarmingLilMen.sln -c Release --no-restore
```

### Test Failures
- Ensure you're using .NET 8.0 SDK
- Tests require deterministic behavior - avoid time-based randomness
- Exact golden fixtures currently cover .NET 8 on Ubuntu 24.04 and Windows x64. A new runtime/architecture
  needs a reviewed reference; see [the fixture policy](docs/DETERMINISM.md).

### Performance Issues
- Always benchmark in Release mode: `dotnet run --project SwarmSim.Benchmarks --configuration Release`
- Use Rider's profiling tools (CPU/Memory) for analysis
- Check allocations with `dotnet-counters` or dotMemory

## 📚 Documentation

- [CLAUDE.md](CLAUDE.md) - Guidelines for AI assistants
- [PROJECT_STATUS.md](PROJECT_STATUS.md) - Implementation tracker and roadmap
- [Roadmap vision](docs/ROADMAP-VISION.md) - Aspirational reference; epic #10 is the executable plan
- [Documentation index](docs/README.md) - Live guides, security non-goal, extension posture, and archive routing
- [Historical publishing reference](docs/archive/PublishScript.md) - Superseded distribution examples

## 🛠️ Technology Stack

- **Language**: C# 12 (.NET 8.0)
- **Rendering**: [Raylib-cs](https://github.com/ChrisDill/Raylib-cs) 7.0.2
- **Testing**: [xUnit](https://xunit.net/) 2.9.3
- **Benchmarking**: [BenchmarkDotNet](https://benchmarkdotnet.org/) 0.15.6
- **IDE**: JetBrains Rider (recommended) or Visual Studio 2022

## 📝 License

[GNU GPL v3](LICENSE) (`GPL-3.0-only`) - modified distributions must remain under GPLv3; see [RELICENSING.md](RELICENSING.md).

## 🙏 Acknowledgments

- Inspired by boids algorithms, Conway's Game of Life, and emergence theory
- Built with performance lessons from data-oriented design principles
- Architecture influenced by ECS (Entity Component System) patterns

---

**Note**: This project is under active development. Features and APIs may change. Check [PROJECT_STATUS.md](PROJECT_STATUS.md) for the latest progress.
