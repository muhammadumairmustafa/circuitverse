# Design System — CIRCUITVERSE

## Creative direction

A premium scientific instrument meets an inviting creative playground. Think precision engineering, modern creative software and a high-quality interactive learning product—not a school worksheet and not a generic SaaS dashboard.

## Visual identity

- Name: CIRCUITVERSE
- Tone: curious, precise, optimistic, technical.
- Dark-first interface with a considered light theme if feasible.
- Background: deep graphite / midnight navy.
- Surfaces: layered charcoal panels with subtle borders.
- Accent: electric cyan or restrained luminous teal; use amber for warnings and red only for errors.
- Circuit traces may use semantic colors, but never rely on color alone.
- Typography: highly legible modern sans-serif; use a monospaced face for values, pins, measurements and code-like data.

## Layout principles

- The circuit canvas is the hero. Give it the largest area.
- Keep the component library compact and searchable.
- Inspector should be contextual, not permanently crowded.
- Tutorial instructions should be readable without covering the canvas.
- The oscilloscope should be resizable and collapsible.
- Avoid giant empty hero cards inside the editor.
- Use consistent 4/8px spacing rhythm and precise alignment.

## Interaction design

- Smooth pan/zoom with sensible limits.
- Clear hover and selected states on components and pins.
- Wire drawing should have immediate visual feedback.
- Snap-to-grid with optional toggle.
- Show connection dots and junctions clearly.
- Distinguish connected and unconnected terminals.
- Simulation states: idle, preparing, running, paused, complete, error.
- Animate current/signal flow only when simulation data supports it.
- Provide reduced-motion support.
- Every important action has keyboard access and a tooltip.

## Pages

### Home
A visual “lab desk”: continue project, recent work, practice path and challenge progress. Avoid an analytics-heavy dashboard.

### Playground
A distraction-minimized workbench. Canvas dominant; component search and inspector secondary. Provide helpful starter templates but never force them.

### Practice
A split learning/editor experience. Step rail includes objective, concise explanation, component list, numbered action and checkpoint. Highlight relevant canvas components when a step is active.

### Challenges
Editorial project cards with difficulty, estimated time, concepts and completion state. Detail page presents an engineering brief, not a wall of text.

### Completion
A satisfying but restrained completion moment: “Circuit verified”, criteria passed, measured result, concepts learned, and next suggested project. Avoid childish confetti overload.

## Component visuals

Use consistent, recognizable schematic symbols. Terminals must be visible and hit targets generous. Keep symbols technically legible at normal zoom. Include a symbol label and reference designator (R1, C1, D1, etc.).

## Avoid

- Generic gradient-heavy AI dashboards.
- Neon glow on every element.
- Excessive glassmorphism that reduces contrast.
- Fake oscilloscope traces.
- Decorative wires that do not represent actual connectivity.
- Tiny click targets.
- Unexplained technical jargon for beginners.

## 3D editor visual language

The 3D workspace should feel like a premium engineering instrument: calm, precise, tactile and readable. Avoid a toy-like game aesthetic, excessive neon outlines everywhere, cluttered floating panels and decorative 3D objects that do not help users build circuits.

### Scene composition
- Use a restrained dark graphite or neutral workbench surface with a subtle grid.
- Components use clean, legible shapes and restrained material variation to distinguish types.
- Use clear terminal markers and wire attachment points.
- Use color semantically: component identity, selected state, electrical polarity and simulation state must have consistent meanings.
- Keep the component library, properties inspector, toolbar and simulation controls in conventional 2D UI panels around the 3D viewport.
- Make the 3D scene the main workspace, not a full-screen scene that hides essential controls.

### Motion and effects
- Animate only meaningful state changes: current-flow direction, LED illumination, switch state and signal transitions.
- Keep motion subtle and pause nonessential animation when the tab is hidden or simulation is stopped.
- Avoid always-on particles, bloom, depth-of-field, expensive reflections and heavy shadow maps.
- Provide reduced motion and reduced effects settings.
- All essential information must remain available without animation or color alone.
