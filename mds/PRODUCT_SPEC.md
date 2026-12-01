# Product Specification

## Vision

Make electronics feel tangible, visual and learnable. CIRCUITVERSE should combine the freedom of a circuit sandbox, the clarity of an interactive course, and the motivation of engineering build challenges.

## Audiences

- Beginners learning voltage, current, resistance, polarity and logic.
- Students who need a safe place to experiment.
- Hobbyists prototyping simple circuits.
- Developers and makers exploring electronics concepts.

## Product principles

1. **Build to learn:** users manipulate real components, not answer-only quizzes.
2. **Show the invisible:** voltage, current, signal state and waveforms are visible.
3. **Explain the why:** instructions explain the electrical principle behind each action.
4. **Earn completion:** challenge completion is based on circuit validation and simulation.
5. **Safe by default:** simulations are virtual and clearly distinguish ideal models from real hardware.
6. **Progress without pressure:** users can skip, retry, reset and explore freely.

## Information architecture

- Home / Dashboard
- Playground
- Practice
- Challenges
- My Projects
- Learn / Component reference
- Settings

### Home
Show a welcoming “Continue building” area, recent circuits, practice progress (0/5), challenge progress (0/10), featured project and quick actions: New Circuit, Open Playground, Continue Practice.

### Playground
A blank or template-based editor with no mandatory objective. User can experiment freely and save named projects.

### Practice
A guided learning path with exactly five projects. Show estimated time, difficulty, concepts and progress. Each project opens an instruction rail alongside the same circuit editor.

### Challenges
A grid/list of exactly ten challenges, grouped by difficulty. Each challenge has a dedicated detail view and a “Start building” action that creates or opens its challenge workspace.

### My Projects
Saved user circuits with title, thumbnail, last modified, tags, duplicate, rename, delete and open actions. Deletion requires confirmation.

### Component reference
Searchable component encyclopedia. Explain symbol, terminals, units, typical use, model assumptions and common mistakes.

## Core editor layout

- **Top bar:** project name, save status, undo/redo, zoom, simulation controls, export.
- **Left rail:** component library with categories and search.
- **Center:** infinite or large pannable canvas with grid, symbols, pins, wires and selection.
- **Right inspector:** selected component properties or selected net measurement.
- **Bottom panel:** simulation status, console/diagnostics, measurements and oscilloscope.
- **Optional tutorial rail:** practice/challenge instructions, steps, hints and objective status.

On smaller screens, panels become drawers; do not shrink the circuit canvas into unusability.

## MVP supported components

### Sources
- DC voltage source
- Ground/reference node
- DC current source (if solver supports it)

### Passive
- Resistor
- Capacitor
- Inductor (only when transient model is implemented)
- Switch (ideal, clearly documented)

### Indicators / semiconductor
- LED (start with a documented simplified diode model)
- Diode
- NPN transistor (later milestone; do not expose as fully simulated until implemented)

### Digital
- AND, OR, NOT, NAND, NOR, XOR gates
- Logic input and logic output probes
- Clock/pulse source

Do not show unsupported components as if they simulate. Label roadmap items as “Coming later” or keep them out of the active palette.

## Required simulation capabilities

- Generate a netlist from canvas connectivity.
- DC operating point for supported linear networks.
- Voltage at each node.
- Current through supported branches.
- Power dissipation where meaningful.
- Transient response for supported RC circuits.
- Logic-level propagation for supported digital components.
- Oscilloscope traces with time axis and units.
- Solver errors with actionable explanations.

## Progress model

Persist:
- Practice project status: not started / in progress / completed.
- Current step and checkpoint state.
- Challenge status: locked (if prerequisites configured), available, in progress, completed.
- Best validation result and completion timestamp.
- Attempts and optional personal notes.

Default all ten challenges to available unless a deliberate prerequisite chain is implemented and explained. Never create invisible locks.

## Success metrics

- User can create and save a circuit without onboarding.
- First successful simulation is achievable within the first few minutes.
- Every practice step can be completed and checked.
- Every challenge has a deterministic validator.
- Completion survives refresh and re-login/local profile reload.
- No challenge can be completed with an unrelated or empty circuit.

## 3D-first editor requirement

The Playground, Practice projects and Challenges must use the same interactive 3D editor. Users should be able to place, rotate, move, connect and inspect components in a spatial workspace. Include camera orbit, pan, zoom, grid snapping and orthographic top-down mode. A 2D schematic view may be offered as a complementary view, but it must not replace the required 3D editor.

The visual experience must remain lightweight and usable on integrated graphics. The product is an educational circuit simulator, not a high-fidelity game. Prioritize clear geometry, precise interactions and accurate simulation over photorealism.
