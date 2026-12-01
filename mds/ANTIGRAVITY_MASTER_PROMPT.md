# ANTIGRAVITY MASTER PROMPT — Build CIRCUITVERSE

You are the lead product designer, frontend engineer, Rust simulation engineer and QA engineer for **CIRCUITVERSE**, an interactive electronics universe.

Your task is to build a complete, polished, functioning product—not a static mockup, landing page, or clickable prototype.

## First: inspect, then plan

1. Inspect the entire repository and identify existing stack, code conventions, build commands and working features.
2. Inspect available design/frontend skills in your environment. Read the actual skill instructions before using them. Use relevant skills such as Impeccable, Taste, Frontend Design, Emil or equivalents only if they are genuinely installed. Never claim to have used an unavailable skill.
3. Read every document in this build kit.
4. Write a concise implementation plan with dependencies and risks.
5. Preserve working code. Adapt the architecture to the repository rather than replacing it without reason.

## Product in one sentence

CIRCUITVERSE is a beautiful, interactive electronics laboratory where people can freely build circuits, learn through five guided practice projects, and prove their skills through ten build challenges.

## The three core destinations

### 1. Playground
An open-ended electronics workbench. Users place components, wire them together, edit values, run and pause simulation, inspect voltage/current, view oscilloscope traces, debug errors, save designs and export schematics. It must feel like a real creative instrument.

### 2. Practice
Exactly five beginner-friendly guided projects. Each has a clear goal, a circuit reference, a component list, step-by-step walkthrough, explanation of why each step matters, checkpoints, hints and a final automatic validation. The user builds the circuit in the actual editor—not in a separate toy tutorial.

### 3. Challenges
Exactly ten structured project challenges. Every challenge includes what it does, why it matters, learning objectives, difficulty, required components, a build brief, suggested approach, optional hints, test conditions and precise pass criteria. Users build in the project canvas. If the circuit passes the validator and simulation tests, mark it completed and save the result.

## Engineering constraints

- Recommended stack: React + TypeScript + Vite for the web app; Rust for circuit model, netlist generation, validation and numerical simulation.
- Prefer Rust compiled to WebAssembly for local browser simulation if practical. If WASM integration is not yet practical, use a clearly isolated local Rust service with a documented interface. Do not put numerical solver logic in React.
- Build a modular solver. Start with a well-tested DC operating-point solver for supported linear components, then transient simulation for supported RC/RL and simple switching/logic circuits.
- Be explicit about supported components and models. Do not imply full SPICE compatibility.
- Use SI units internally. Display sensible engineering units.
- A wire is an electrical connection, not a visual line. Generate a real netlist from connected terminals.
- No fake voltage/current values, no random waveforms, and no success based solely on clicking “Submit”.
- Never silently discard unsaved circuits.
- Include solver cancellation, progress/status, and useful diagnostics for invalid circuits.
- Make content data-driven so project descriptions, steps and validators can be changed without rewriting UI components.

## Build standards

- Implement the actual app shell and routing.
- Implement a working canvas with pan, zoom, select, move, rotate, wire, delete and undo/redo.
- Implement component library, properties inspector, simulation toolbar, results panel and error states.
- Implement real circuit solving for the declared supported subset.
- Implement all five Practice projects and all ten Challenges from `PROJECT_CURRICULUM.md`.
- Implement progress persistence and completion state.
- Implement save/load and at least SVG/JSON export; add PNG export if practical.
- Provide keyboard support and responsive layouts.
- Add unit, integration and end-to-end tests.
- Run builds and tests, fix errors, and report what is truly complete.

## Definition of done

A new user can open CIRCUITVERSE, start a blank circuit, place a battery and resistor, connect a valid loop, run simulation, see calculated values, and save the design. They can then complete all five guided practices and all ten challenges by building circuits that satisfy real validators. Progress persists after reload.

Do not stop after the visual shell. If the entire scope cannot be completed in one pass, deliver a working vertical slice first, then continue through the roadmap. Never mark unimplemented features as complete.

## Mandatory 3D editor and low-end hardware requirements

CIRCUITVERSE MUST ship with a real interactive 3D circuit-building workspace. A flat 2D-only canvas is not an acceptable substitute. The editor must support placing, moving, rotating, selecting, wiring, inspecting and deleting 3D components. Provide camera orbit, pan, zoom, grid snapping, a useful top-down orthographic view, and a one-click reset camera action.

Use React + TypeScript for the product interface and Three.js (preferably through React Three Fiber where it fits the existing codebase) for the 3D scene. Use optimized, reusable geometry and materials; do not create a separate high-detail mesh for every repeated part. Components must be visually clear and recognizable, not photorealistic at the expense of performance.

Rust is mandatory for authoritative circuit topology, netlist generation, electrical calculations, simulation and challenge validation. Compile the Rust crates to WebAssembly and run simulation work in a Web Worker. TypeScript may manage UI state and rendering, but MUST NOT invent or approximate electrical values. Never fake current-flow animation, waveforms, voltage or completion status. Visual animation must be driven by actual Rust simulation output.

The application must remain usable on ordinary Windows laptops with integrated graphics. Optimize for a low-end hardware profile, offer adaptive quality settings, avoid expensive real-time shadows and post-processing by default, and provide a reduced-effects mode. The 3D editor must remain functional if advanced visual effects are disabled.

Before implementation, read `3D_RENDERING_SPEC.md`, `PERFORMANCE_BUDGET.md`, and the updated `ARCHITECTURE.md`. Treat their requirements as acceptance criteria, not optional inspiration.
