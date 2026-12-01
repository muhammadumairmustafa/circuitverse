# CIRCUITVERSE — Antigravity Build Kit

CIRCUITVERSE is an interactive electronics learning and simulation platform: a browser-based electronics universe where users can freely experiment, follow guided practice projects, and complete structured build challenges.

## Product experience

The platform has three equally important destinations:

1. **Playground** — an open-ended circuit canvas where users can build anything, simulate it, inspect live voltage/current, view waveforms, debug circuits, and save/export designs.
2. **Practice** — five guided, beginner-friendly projects with step-by-step instructions, component explanations, checkpoints, and automatic verification.
3. **Challenges** — ten structured build challenges with a clear brief, learning objectives, component requirements, build hints, success criteria, and a completion state when the user's circuit passes validation.

The circuit engine is a serious engineering component. Do not fake simulation results or use hard-coded waveforms to make the UI look alive.

## Suggested repository structure

```text
circuitverse/
  apps/
    web/                 # React + TypeScript + Vite learning platform
    desktop/             # Optional future Tauri shell; not required for MVP
  crates/
    circuit-core/        # Rust circuit model, netlist, validation
    circuit-solver/      # DC operating point and transient simulation
    circuit-io/          # Save/load and schematic import/export
    circuit-wasm/        # Optional WASM bindings for browser execution
  packages/
    circuit-ui/          # Shared frontend components and canvas primitives
    content/             # Practice and challenge definitions
  docs/
  tests/
```

Adapt this structure to the existing repository rather than blindly replacing it.

## Recommended implementation sequence

1. Build the design system, app shell, routing and learning progress model.
2. Build the circuit document model and canvas editor.
3. Implement electrical connectivity and netlist generation.
4. Implement and test the Rust solver independently.
5. Connect solver output to the frontend using WASM or a local service boundary.
6. Build Playground workflows.
7. Build the five guided Practice projects.
8. Build the ten Challenges and deterministic completion validators.
9. Add persistence, exports, accessibility, performance and QA.

## Non-negotiable quality rules

- Real circuit topology and solver output; no decorative-only wires or fake live values.
- Never mark a project complete from a button click alone. Completion must follow a validated circuit and successful simulation.
- Every challenge must have explicit, testable success criteria.
- Provide useful solver errors for floating nodes, shorts, singular matrices, invalid values and unsupported configurations.
- Explain idealizations and limitations. Do not present the simulator as a replacement for certified engineering tools.
- Preserve user work with autosave and recoverable documents.
- Keep the learning experience encouraging, precise and understandable.

See the remaining files for the complete product, design, architecture, content, implementation and QA specifications.

## Required technical direction

CIRCUITVERSE is a 3D-first browser electronics lab. Its main editor must be a real interactive 3D workspace, while keeping the surrounding interface clean and usable. Use React + TypeScript for the application, Three.js for 3D rendering, and Rust compiled to WebAssembly for authoritative circuit simulation and validation. Run simulation in a Web Worker.

The product must target ordinary laptops and integrated graphics. Optimize geometry, draw calls, lighting and animation; offer adaptive quality and reduced-effects settings. Do not require a dedicated GPU. The experience should look polished through strong composition, materials and interaction design—not expensive visual effects.

Read `3D_RENDERING_SPEC.md` and `PERFORMANCE_BUDGET.md` before implementation.
