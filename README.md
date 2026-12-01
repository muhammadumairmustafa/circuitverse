<div align="center">

# CIRCUITVERSE

**Interactive 3D & 2D Electronics Laboratory powered by Rust + WebAssembly**

Build real circuits and microcontroller prototypes in 3D, inspect live voltages, currents, and oscilloscope traces computed by a real MNA + Backward Euler solver in Rust/WASM, master 5 guided Practice builds, and pass 10 deterministic Engineering Challenges.

[![Rust + WASM](https://img.shields.io/badge/Solver-Rust%20%E2%86%92%20WebAssembly-orange?style=flat-square&logo=rust)](crates/circuit-solver)
[![React 19 + TypeScript](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-0891b2?style=flat-square&logo=react)](apps/web)
[![Three.js 3D](https://img.shields.io/badge/Viewport-Three.js%20WebGL%20%2B%202D%20SVG-111827?style=flat-square&logo=threedotjs)](apps/web/src/scene3d/CircuitScene3D.tsx)
[![License: MIT](https://img.shields.io/badge/License-MIT-16a34a?style=flat-square)](Cargo.toml)

[Demo](#live-demo) · [Core Destinations](#the-three-core-destinations) · [Supported Hardware](#supported-hardware--solver-scope) · [Architecture](#architecture) · [Getting Started](#getting-started) · [Testing](#verification--tests)

<br />

<img src="asset/vid.gif" alt="CIRCUITVERSE 3D Circuit Simulation Demo" width="900" />

</div>

---

## Live Demo

<a id="live-demo"></a>

Everything simulated in the viewport — resistor currents, Shockley diode/LED illumination, MCU GPIO square/ramp outputs, motor rotor speed, buzzer activation, node potentials, and oscilloscope traces — is solved numerically inside a dedicated **Web Worker** running compiled **Rust WebAssembly** (`circuit_wasm.wasm`). There are no placeholder waveforms or synthetic readouts.

---

## Highlights

- **Studio 3D Workbench & 2D Schematic View:** Orbitable WebGL 3D lab bench (`ACESFilmicToneMapping`, `PCFShadowMap` shadows, EIA resistor color bands, glowing LEDs/RGB LEDs, spinning DC motor rotor, pulsing buzzer rings, live projected probe callouts, smooth current flow indicators) with a deterministic 2D SVG schematic toggle (`3D` / `2D`) for precision pin wiring.
- **Authoritative Rust/WASM Engine:** Union-find terminal netlist builder, linear **Modified Nodal Analysis (MNA)** DC operating point solver, damped **Newton-Raphson** non-linear semiconductor iteration, **Backward Euler** RC/RL transient integration, and Boolean logic evaluator.
- **Boards & Breadboard Prototyping:** Built-in models for **Arduino Uno R3**, **ESP32 DevKit v1**, **Raspberry Pi Pico**, and a **Solderless Breadboard** with internal power/ground/signal bus continuity (`vcc_1/2`, `gnd_1/2`, `bus1..4`).
- **One-Click Lab Starters:** Open pre-wired **Arduino Uno D13 Blink**, **ESP32 DAC & Potentiometer**, **Pi Pico Common-Cathode RGB**, **Breadboard + DC Motor Bench**, **Voltage Divider**, **RC Transient**, or **AND Logic Gate** templates directly from Home or Playground.
- **Save, Recover & Export:** IndexedDB project persistence + debounced `localStorage` crash/autosave recovery, unsaved-changes guard, unlimited Undo/Redo history, and **JSON** + **SVG** export.

---

## The Three Core Destinations

### 1. Playground (`/playground`)
An open-ended 3D/2D electronics instrument with real-time component search, rotation, explicit wire junctions, DC/Transient/Logic solver modes, multi-channel **Oscilloscope**, live **Measurements** (`V`, `I`, `P`), **Diagnostics** (missing ground, shorted voltage source, floating node, unsupported model), and **Netlist** inspection.

### 2. Guided Practice (`/practice`) — 5 Progressive Projects
Built directly inside the real editor with live checkpoints, explanations, hints, and automated Rust/WASM validation:

| # | Project | Core Concepts |
| :-: | --- | --- |
| **01** | Light Up an LED | Closed loop, anode/cathode polarity, 220 Ω current limiting |
| **02** | Build a Voltage Divider | Series resistor ratio, midpoint voltage probing (`5.0 V` from `10 V`) |
| **03** | Series and Parallel | Branch currents, Ohm's law, series-parallel current division |
| **04** | Capacitor Charge and Discharge | `τ = R × C` time constant, SPDT switching, transient oscilloscope capture |
| **05** | Logic Gate Lab | Digital inputs, AND truth table, Logic Probe verification |

### 3. Build Challenges (`/challenges`) — 10 Validated Challenges
Independent engineering briefs tested programmatically by `crates/circuit-solver` across operating points, sweeps, and transient windows:

| # | Challenge | Validation Focus |
| :-: | --- | --- |
| **01** | The Safe LED Circuit | Forward-biased LED within safe current window (`2–25 mA`) |
| **02** | Design a 5 V Divider | Accurate `5.0 V` divider output under DC solve |
| **03** | The Parallel Power-Up | Multi-branch parallel current distribution |
| **04** | RC Timing Beacon | Transient capacitor charging behavior matching `R × C` target |
| **05** | The Logic Lock | Combinational gate truth-table verification across input states |
| **06** | The Blinking Signal | Clock/oscillating signal behavior across transient steps |
| **07** | The Power Budget | Regulated power delivery within current/dissipation limits |
| **08** | The Sensor Threshold | Two-state `Sensor Resistor` sweep crossing `Threshold Probe` |
| **09** | The LED Traffic Controller | Multi-phase `Sequence Controller` timing verification |
| **10** | Design Your Own Mini Circuit | Open-ended rubric validation (`3.3 V Reference Divider`, `Dual Safe LED Indicator`, or `2-Input Parity / XOR Guard`) |

---

## Supported Hardware & Solver Scope

CIRCUITVERSE explicitly documents its supported component subset rather than claiming full general SPICE compatibility.

| Category | Supported Components & Models |
| --- | --- |
| **Boards & Breadboard** | **Arduino Uno R3** (`5V`/`3V3`/`VIN`/`GND` + GPIO `D2`–`D13`, `blink_d13` firmware), **ESP32 DevKit v1** (`3V3`/`VIN`/`GND` + GPIOs & `dac_ramp`), **Raspberry Pi Pico** (`3V3`/`VSYS`/`GND` + `GP13`–`GP15`, `GP25`), **Solderless Breadboard** (`vcc_1/2`, `gnd_1/2`, `bus1`–`bus4`) |
| **Sources & Reference** | DC Voltage Source (ideal, short-protected), DC Current Source, Ground Reference (`0.000 V`) |
| **Passive & Electromechanical** | Resistor (with real EIA color bands), Sensor Resistor (dual low/high sweep states), Potentiometer (dual-resistor wiper divider), Capacitor (Backward Euler transient), Inductor (Backward Euler transient), SPST Switch, SPDT Switch (with optional `auto_toggle_time`) |
| **Semiconductors** | Silicon Diode (Shockley + series resistance), LED Indicator (Red/Yellow/Green/Cyan current-driven glow), RGB LED (Common Cathode R/G/B channels) |
| **Actuators & Transducers** | DC Motor (armature current & animated rotor speed), Active Buzzer (threshold-triggered acoustic animation) |
| **Probes & Logic** | Voltage Probe (`∞ Ω`), Current Probe (`0 V` MNA ammeter), Threshold Probe, Logic Input (`0`/`1`), Clock / Pulse Source, `AND`, `OR`, `NOT`, `NAND`, `NOR`, `XOR` Gates, Logic Probe, Sequence Controller |
| **Explicitly Roadmap-Only** | **NPN Transistor** (`UNSUPPORTED_MODEL` diagnostic is emitted transparently instead of faking results) |

---

## Architecture

```mermaid
flowchart LR
  UI["React 19 + TypeScript UI<br/>(apps/web)"] -->|"CircuitDocument JSON"| Worker["Sim Web Worker<br/>(sim.worker.ts)"]
  UI -->|"Lazy-loaded WebGL / SVG"| View["CircuitScene3D (Three.js)<br/>& Schematic2D"]
  Worker -->|"C-ABI WASM dispatch"| WASM["circuit-wasm<br/>(crates/circuit-wasm)"]
  WASM --> Core["circuit-core<br/>(Schema & Union-Find Netlist)"]
  WASM --> Solver["circuit-solver<br/>(MNA DC, Newton-Raphson, Transient, Logic, Validators)"]
  WASM --> IO["circuit-io<br/>(JSON & SVG Export)"]
```

### Repository Structure

```text
CIRCUITVERSE/
├── asset/
│   └── vid.gif                  # Live 3D workbench demonstration capture
├── apps/
│   └── web/                     # React 19 + TypeScript + Vite + Tailwind CSS v4 + Three.js app
│       ├── e2e/                 # Playwright end-to-end tests
│       ├── public/wasm/         # Compiled circuit_wasm.wasm served to the Web Worker
│       └── src/
│           ├── app/             # Route pages (Home, Playground, Practice, Challenges, Projects, Reference, Settings)
│           ├── data/            # Component catalog metadata & Practice/Challenge curriculum data
│           ├── editor/          # CircuitWorkbench, Schematic2D, Oscilloscope
│           ├── scene3d/         # Three.js studio 3D engine & procedural hardware meshes
│           ├── storage/         # IndexedDB + localStorage persistence & autosave recovery
│           └── workers/         # Non-blocking WASM Web Worker & request-cancelling client
├── crates/
│   ├── circuit-core/            # Strongly-typed circuit model, SI validation, union-find netlist
│   ├── circuit-solver/          # MNA DC, Shockley diode NR, Backward Euler transient, digital logic & 15 validators
│   ├── circuit-io/              # Schematic SVG & JSON serialization
│   └── circuit-wasm/            # wasm32-unknown-unknown C-ABI entrypoint (alloc, dealloc, dispatch, last_len)
├── scripts/
│   └── copy-wasm.mjs            # Copies release WASM artifact into apps/web/public/wasm/
├── Cargo.toml                   # Rust workspace configuration
└── package.json                 # Root workspace scripts
```

---

## Getting Started

### Prerequisites

- **Node.js** `18+` (with `npm`)
- **Rust toolchain** (`cargo`, `rustc`) with the WebAssembly target installed:
  ```bash
  rustup target add wasm32-unknown-unknown
  ```

### Install, Build WASM & Run Locally

```bash
# 1. Install web dependencies
npm --prefix apps/web install

# 2. Compile Rust crates to WebAssembly and copy to apps/web/public/wasm/
npm run build:wasm

# 3. Start the Vite dev server
npm run dev
```

### Production Build

```bash
# Compiles release WASM + TypeScript typecheck + Vite production bundle
npm run build
```

### Live GitHub Pages Deployment

CIRCUITVERSE ships with a GitHub Actions workflow (`.github/workflows/deploy-pages.yml`) that builds the Rust/WASM solver and deploys the static app automatically on pushes to `main`.

1. Push the repository to GitHub on the `main` branch.
2. Open **Settings → Pages** in your GitHub repository and set **Source** to **GitHub Actions**.
3. The workflow detects your repository subpath automatically and publishes the live workbench.

---

## Controls & Shortcuts

| Action | 3D / 2D Canvas |
| --- | --- |
| **Select / Drag** | `Select` tool (or drag parts cleanly on the snapped grid) |
| **Wire Terminals** | `Wire` tool → click source pin → click destination pin |
| **Split Wire with Junction** | `Junction` tool → click any existing wire segment |
| **Rotate Selected Part** | `R` key or toolbar Rotate (`90°` increments) |
| **Delete Selected** | `Delete` / `Backspace` or toolbar Trash |
| **Undo / Redo** | `Ctrl+Z` / `Ctrl+Y` (or toolbar arrows) |
| **Camera (3D)** | Left-drag orbit · Right-drag pan · Scroll zoom · `Isometric` / `Top` / `Front` / `Side` presets |

---

## Verification & Tests

Run all workspace suites from the repository root:

```bash
# Rust core, solver physics, and all 15 Practice/Challenge integration tests (15 passed)
npm run test:rust

# TypeScript typecheck + Vitest WASM parity & UI unit tests (7 passed)
npm --prefix apps/web run lint
npm run test:web

# Playwright Chromium WebGL end-to-end tests (5 passed)
npm run test:e2e
```

---

## License

Released under the [MIT License](Cargo.toml).
