# Implementation Roadmap

## Milestone 0 — Repository and design foundation
- Inspect repository and available skills.
- Confirm package manager and build system.
- Establish visual tokens and typography.
- Add routing and responsive app shell.
- Add lint, typecheck and test scripts.
- Deliverable: polished navigable shell with Home, Playground, Practice, Challenges and Projects.

## Milestone 1 — Circuit document and editor
- Define schema and stable IDs.
- Component palette and placement.
- Canvas pan, zoom, select, move, rotate and delete.
- Pin rendering and wire creation.
- Snap-to-grid.
- Properties inspector.
- Undo/redo.
- Autosave and document recovery.
- Deliverable: user can build and save a circuit document.

## Milestone 2 — Rust core and DC solver
- Circuit model and netlist graph.
- Connectivity and junction behavior.
- MNA assembly.
- Resistor and DC voltage source.
- Ground.
- Solver diagnostics.
- WASM/worker integration.
- Deliverable: a battery-resistor circuit produces real voltage/current values.

## Milestone 3 — Playground simulation
- Simulation toolbar.
- DC results overlays.
- Voltage/current probes.
- Measurement panel.
- Error and warning panel.
- JSON/SVG export.
- Deliverable: freeform circuit building and real DC simulation.

## Milestone 4 — Practice system
- Content schema.
- Guided step rail.
- Checkpoints and hints.
- Five practice projects.
- Automated validators.
- Progress persistence.
- Deliverable: all five guided practices are completable.

## Milestone 5 — Challenge system
- Ten challenge detail pages.
- Challenge workspaces.
- Deterministic validators.
- Completion records and progress view.
- Coming-soon states for unimplemented models.
- Deliverable: every published challenge can be completed honestly.

## Milestone 6 — Transient and digital simulation
- RC transient solver.
- Waveform storage and oscilloscope.
- Logic gates and truth table checks.
- Clock/pulse source.
- Deliverable: Practice 04, Practice 05 and relevant challenges work.

## Milestone 7 — Polish and release readiness
- Accessibility and keyboard support.
- Responsive panel behavior.
- Performance profiling.
- Error recovery.
- Tutorial copy review.
- Browser compatibility.
- E2E tests.
- Build and deployment documentation.
- Deliverable: release candidate with known limitations documented.

## Vertical-slice priority

If time is constrained, first ship this complete vertical slice:
1. Create a circuit.
2. Place source, resistor and ground.
3. Wire them into a valid loop.
4. Run real DC simulation.
5. See node voltage and branch current.
6. Save and reload.
7. Complete Practice 01 using a real validator.

Only after that slice works should the team broaden the component library and curriculum.

## Required 3D + WASM delivery gates

### Gate A — 3D editor foundation
- Deliver a real Three.js 3D viewport with orbit, pan, zoom and camera presets.
- Place, move, rotate, select and delete at least the initial supported components.
- Implement terminal picking, wire creation and grid snapping.
- Verify the editor remains responsive with a representative medium-sized circuit.
- Do not proceed with curriculum polish until core 3D editing works.

### Gate B — Rust/WASM simulation
- Implement the initial supported electrical models in Rust.
- Compile to WASM and invoke from a Web Worker.
- Verify the same test circuits produce matching results in native Rust and browser WASM builds within defined tolerances.
- Ensure simulation never blocks the main UI thread.

### Gate C — Simulation-driven visuals
- Drive LED state, current-flow direction, voltage labels and waveform plots from actual engine output.
- Provide a static/reduced-effects mode with the same information.
- Confirm stopping or resetting simulation clears stale visual states.

### Gate D — low-end hardware pass
- Test using integrated graphics or a representative constrained browser profile.
- Profile frame time, memory, scene draw calls and simulation latency.
- Add adaptive quality settings and verify reduced-effects mode.
- Do not ship expensive effects as the default.
