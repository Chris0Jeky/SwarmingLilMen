# Simulation catalog and integration map

The browser collection contains more studies than the native engine currently runs. A shared
name does not promise identical algorithms, controls or trajectories. This map records actual
integration; it is a dependency map, not a second roadmap. [Epic #10](https://github.com/Chris0Jeky/SwarmingLilMen/issues/10)
owns execution order.

## Discover the native engine

```sh
dotnet run --project SwarmSim.Cli -c Release -- --list-engines
dotnet run --project SwarmSim.Cli -c Release -- --engine aco --describe-engine
dotnet run --project SwarmSim.Cli -c Release -- --list-engines --json
dotnet run --project SwarmSim.Cli -c Release -- --engine aco --describe-engine --json
```

Discovery reads the same registry that creates experiments. It starts no simulation and creates
no run directory. Text is intended for quick use; JSON has discovery `schemaVersion: 1` and is
intended for scripts and agents. `--describe-engine` defaults to canonical unless `--engine` is
given. It reports principal state, native default configuration, spawn model, minimum manifest
schema, available metric names and their determinism/cost, and renderer availability.

The configuration object is a set of defaults, **not a JSON Schema or a promise that every
combination is valid**. Native validation remains authoritative. Metric names are case-sensitive.
Selecting runtime metrics disables exact replay; discovery makes that distinction available before
a run. Replay reruns a recorded initialization and verifies results; checkpoint restore is not
implemented. Both discovery commands accept `--json` and `--help`. The description also accepts
`--engine`. Run options are rejected so inspection cannot accidentally launch work.

For example, an agent can discover an engine, read its defaults and deterministic channels, write
a strict native overlay, then run:

```sh
dotnet run --project SwarmSim.Cli -c Release -- --engine aco --config scenarios/aco/base.json --seed 7 --agents 300 --ticks 2000 --metrics population,aco.foodReturned,aco.fieldTotal --visual --out runs
```

Use the emitted `manifest.json` with `--manifest` to replay. Use `--gallery scenarios/gallery.json`
for the existing short behavior tour. Reports are display-free; only legacy/canonical currently
have interactive Raylib renderers.

## Browser study → native model

| Browser study | Native integration at this checkpoint | Reusable capability still needed |
| --- | --- | --- |
| [Starlings](../js-demos/boids-basic/) (boids) | `legacy` and `canonical` are native boids implementations; no browser trace-equivalence claim. | Shared topology/state improvements must preserve canonical policy and historical replay contracts. |
| [Marching locusts](../js-demos/self-propelled-particles/) (Vicsek) | `vicsek` runs through CLI/configuration, metrics, sweeps, manifests and reports. Native updates are synchronous; the browser page has locusts that look round at different moments, on a walled track, with an error that grows when neighbours disagree. | Broader topology can be evaluated against the existing fixed model and exact platform references. |
| [Ant Colony Optimization](../js-demos/ant-colony-optimization/) | `aco` is a bounded foraging model with a scalar pheromone field, carried food and separate agent/field phases. | Obstacles, multiple resources and optimization-quality criteria are absent; do not infer them from the demo title. |
| [Fireflies](../js-demos/fireflies/) | Browser-only: clocks that nudge each other by flashes, each seen only nearby. | Pulse coupling and a fixed neighbour list; the native `firefly` engine has neither. |
| [Firefly Synchrony](../js-demos/firefly-synchrony/) | `firefly` is a global, noiseless Kuramoto subset using typed phase/frequency state, shared synchronous phases/buffers, named initialization streams, schema-3 replay, phase metrics, sweeps and phase-colored reports. | Spatial/ring coupling, phase lag, ongoing noise, interventions and restore remain absent; see the [exact native scope](FIREFLY.md). |
| [Turing Morphogenesis](../js-demos/turing-morphogenesis/) | `reaction-diffusion` is a field-only Gray–Scott subset with typed U/V concentrations, periodic five-point updates, native metrics, schema-3 replay, sweeps and fixed-scale heatmaps. | Browser nine-point/frame cadence, alternate boundaries, brushes, morphology classification and checkpoint restore remain separate; see the [native numerical contract](REACTION_DIFFUSION.md). |
| [Living skin](../js-demos/living-skin/) | Browser-only: a two-field activator and inhibitor (FitzHugh-Nagumo type) on a growing, fish-shaped grid. | Not the Gray-Scott rule of `reaction-diffusion`. The tests prove that stripes return after rubbing and that growth adds stripes of the same width. It is not fitted to any fish. |
| [Rose window](../js-demos/rose-window/) | Browser-only: the Abelian sandpile on a round grid, in stained glass. | Shares its rule, not its code, with Avalanche Lab. The tests prove that order does not matter; the page has no sinks but the rim. |
| [Snowflake](../js-demos/snowflake/) | Browser-only: Gravner and Griffeath's snow crystal rule on a honeycomb, with two kinds of air. | Four numbers a cell, a hexagonal grid and an attachment rule that counts icy neighbours; no native field has these. |
| [Avalanche Lab](../js-demos/avalanche-lab/) | Browser-only; [native slice #235](https://github.com/Chris0Jeky/SwarmingLilMen/issues/235). | Integer fields, deterministic work queues, explicit unfinished relaxation and exact mass accounting. |
| [Ecogenesis](../js-demos/ecogenesis/) | Browser-only; [native slice #237](https://github.com/Chris0Jeky/SwarmingLilMen/issues/237). Existing legacy configuration names do not implement its ecology. | Stable lifecycle IDs, birth/death publication and a minimal resource ledger before broader traits/genomes and lineage metrics. |
| [Particle Swarm Optimization](../js-demos/particle-swarm-optimization/) | Browser-only; [native slice #236](https://github.com/Chris0Jeky/SwarmingLilMen/issues/236). | One defined objective, personal/shared best memory, stable tie rules, explicit publication order and fitness metrics. |
| [Crossing crowds](../js-demos/crossing-crowds/) | Browser-only; no native slice is planned. | Pairwise avoidance by time to contact, walls and changing targets. |
| [Phantom jam](../js-demos/phantom-jam/) | Browser-only; no native slice is planned. | One ordered lane with a follower rule; spawn and removal keep the order. |

The demos remain independently usable. The goal of native integration is to extract mechanisms
that multiple models can share while retaining their different state and equations. Copying each
browser environment into a new isolated application would not establish that reuse.

## What counts as integrated

A native foundation needs an engine registration, strict configuration, named random streams,
deterministic stepping, honest capture/metrics, repeat and manifest replay, a sweep/example,
and analytical tests with explicit controls. It must document which common mechanisms it uses,
what representation it adds and where the abstraction still fails. Visual output must explain
its projection: an oscillator's phase is not a velocity, and a field is not a population of agents.

Models do not need the same agent struct or the same equations. Generalization should share
phase execution, state publication, topology, fields, interactions and observation where the
models provide concrete evidence for the contract. More foundation directories alone do not
prove a universal engine.

The first extracted [simulation mechanisms](SIMULATION_KERNEL.md) are now used by distinct
models: `SimulationSchedule` orders Vicsek, ACO, Firefly and reaction–diffusion phases;
`DoubleBufferedState<T>` publishes Vicsek kinematics, Firefly oscillator state and typed U/V
fields synchronously. Model-owned equations
and [versioned state profiles](MODEL_STATE_HASHES.md) retain their meaning. These contracts do
not yet supply generic topology, lifecycle/event publication or checkpoint restore. The optional
[field observation](FIELD_OBSERVATIONS.md) capability and explicit zero-agent engine semantics
let Gray–Scott run on the same experiment path without inventing a particle representation.
Six selectable engines now cover five distinct model families; Avalanche, Ecogenesis and PSO
still need native foundations. Crossing crowds and Phantom jam are browser studies only.

[#225](https://github.com/Chris0Jeky/SwarmingLilMen/issues/225) tracks those remaining integrations
under the epic. The linked slices define their acceptance rather than treating the browser names
as complete native requirements.
