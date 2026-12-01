# Technical Architecture

## Recommended stack

- Frontend: React, TypeScript, Vite.
- Styling: CSS variables + a consistent component system; use existing project conventions.
- Canvas: custom SVG/canvas renderer or a graph/canvas library after evaluating circuit pin precision and interaction needs.
- Simulation core: Rust crates.
- Browser execution: Rust compiled to WebAssembly where practical.
- Persistence: IndexedDB for local-first MVP; optional account/cloud sync later.
- Content: typed JSON/TS definitions or schema-validated JSON files.
- Tests: Rust unit/integration tests, frontend tests, Playwright E2E.

Do not introduce Tauri unless the repository or product requirement calls for a desktop build. The requested product is a website.

## Logical architecture

```text
React Application
  ├── App Shell / Routes
  ├── Learning Platform
  │    ├── Practice Runner
  │    ├── Challenge Runner
  │    └── Progress Store
  ├── Circuit Editor
  │    ├── Canvas Renderer
  │    ├── Interaction Controller
  │    ├── Component Palette
  │    ├── Properties Inspector
  │    └── Netlist Builder (frontend adapter only)
  ├── Simulation Client
  │    └── WASM boundary / worker
  └── Local Persistence

Rust Simulation Core
  ├── Circuit Document
  ├── Connectivity / Netlist
  ├── Component Models
  ├── DC Solver
  ├── Transient Solver
  ├── Digital Logic Engine
  ├── Validation Engine
  └── Diagnostics
```

## Circuit document model

Every document should have:
- schema_version
- document_id
- title
- created_at / updated_at
- canvas settings
- components: stable id, kind, reference designator, position, rotation, properties
- wires: stable id, endpoint pin references, routed points
- labels / net names
- simulation settings
- optional notes and metadata

A wire endpoint references a component ID and pin ID. Connectivity is derived from the graph, not inferred from visual proximity alone.

## Component model

Each component kind defines:
- stable type ID
- display name and symbol
- pin definitions and electrical roles
- default properties
- property schema with units and bounds
- simulation model capability
- validation rules

Use stable IDs, not array indexes.

## Netlist generation

1. Build a graph of terminals and wire segments.
2. Merge electrically connected terminals into nets.
3. Identify ground/reference net.
4. Validate pin counts and component properties.
5. Produce deterministic net IDs.
6. Detect floating nodes and invalid connections.
7. Pass normalized netlist to solver.

Visual crossings are not connections unless a junction or endpoint explicitly connects them.

## Solver design

### Phase A: DC linear solver
Use modified nodal analysis (MNA) for supported linear components: resistors and independent voltage/current sources. Ground is reference node. Handle ideal voltage sources through MNA auxiliary variables. Use a numerically appropriate linear solver and detect singular matrices.

### Phase B: transient RC
Add capacitor companion models and a stable time-stepping approach (backward Euler initially; trapezoidal later). Make timestep and duration configurable. Expose actual sampled values to the oscilloscope.

### Phase C: nonlinear devices
Add diode/LED models with documented approximations and iterative operating-point solving. Do not claim full SPICE accuracy. Transistors are later scope.

### Phase D: digital logic
Use a separate deterministic logic engine for gates, logic inputs, clocks and outputs. Clearly distinguish ideal digital simulation from analog voltage simulation unless an explicit interface model is implemented.

## Execution boundary

Run solver work in a Web Worker through WASM if feasible. Keep the UI responsive. Use typed request/response messages:
- validate_document
- build_netlist
- solve_dc
- run_transient
- simulate_logic
- validate_objective

Return structured results:
- node_voltages
- branch_currents
- component_power
- waveform_samples
- diagnostics
- elapsed_ms
- solver_version

## Validation

Challenge validators should operate on normalized circuit topology and solver results, not screen coordinates or component labels alone. Validate component type/value ranges, connectivity, node voltage/current ranges and simulation behavior with tolerances.

## Persistence

Autosave with debounce and explicit save status. Use schema migrations. Provide recovery from corrupted/unsupported documents and export raw JSON for portability.

## Mandatory 3D and Rust/WASM architecture

### Frontend and 3D scene
- React + TypeScript + Vite for the web application.
- Three.js for the 3D scene; React Three Fiber is acceptable if it improves maintainability without harming performance.
- Keep the editor's 3D scene isolated from the rest of the UI.
- Use instancing or shared geometry/materials for repeated component bodies, pins, wire segments and grid markers.
- Use orthographic and perspective camera modes. Default to a useful angled orthographic/isometric view; include top, front and side presets.
- Build a precise interaction layer for picking component terminals, connecting wires, selecting components and snapping to a grid.
- Use a 2D overlay for labels, menus, measurements, selection handles and accessibility-friendly controls where that is clearer than 3D text.

### Rust is the source of truth
Rust is mandatory for:
- Circuit document validation and topology.
- Netlist generation and node/terminal resolution.
- DC operating-point calculations.
- Supported transient calculations.
- Digital logic evaluation for supported gates.
- Simulation result generation.
- Challenge and practice-project validators.

Suggested workspace:
```text
circuitverse/
  apps/
    web/
      src/
        app/
        editor/
        scene3d/
        ui/
        workers/
  crates/
    circuit-core/
    circuit-netlist/
    circuit-solver/
    circuit-validation/
    circuit-wasm/
  packages/
    curriculum/
```

### WebAssembly execution
- Compile the Rust core to WASM using wasm-bindgen/wasm-pack or an equivalent maintained toolchain.
- Execute simulation requests in a Web Worker so large calculations do not block pointer interaction or camera movement.
- Define versioned, typed request/response messages between the UI worker and WASM.
- Keep a native Rust test target for fast unit/integration testing.
- If a specific WASM feature is blocked, document the blocker and isolate a temporary fallback. Do not silently move the electrical solver into TypeScript.

### Separation of responsibilities
- UI owns presentation, editing gestures and local view state.
- Circuit document model owns persistent component IDs, parameters, positions, rotations and connections.
- Rust owns electrical meaning and numerical results.
- Three.js displays the circuit and simulation results; it does not calculate them.
- IndexedDB stores projects, preferences and learning progress locally.
