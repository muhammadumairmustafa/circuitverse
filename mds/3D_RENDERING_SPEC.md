# 3D Rendering and Editor Specification

## 1. Product requirement
CIRCUITVERSE is a 3D-first electronics learning environment. Its central editor must be a genuine 3D workspace in which users construct circuits from spatial components. A flat 2D canvas with tilted camera styling is not sufficient.

## 2. Recommended implementation
- Three.js is the rendering foundation.
- React Three Fiber may be used if it improves maintainability without harming performance.
- TypeScript manages editor interaction, scene orchestration and presentation only.
- Use shared geometry/materials and instancing for repeated geometry.
- Keep simulation logic out of the rendering layer.
- Keep the scene in a dedicated module for profiling and testing.

## 3. Workspace layout
- Central 3D workbench viewport.
- Left component library with searchable categories.
- Top toolbar for select, wire, rotate, delete, undo/redo and view controls.
- Right properties inspector for the selected component.
- Bottom simulation strip for Run, Pause, Stop, Reset and status.
- Optional collapsible console/results panel.
- Responsive layout that does not cover the active circuit.

## 4. Camera and navigation
Required: orbit, pan, smooth zoom with sensible limits, reset camera, orthographic top-down view, isometric/angled view, and optional front/side presets. Camera controls must not interfere with component selection or wire placement. Provide predictable mouse/trackpad behavior and visible control hints.

## 5. Components and geometry
Initial visual catalogue: breadboard, resistor, capacitor, LED, DC source/battery, ground, switch, diode, wires and junctions. Add transistors and logic gates only when their simulation models are supported.

Use recognizable, clean low-poly geometry with readable terminal locations. Avoid microscopic labels and unnecessary internal meshes.

Every component must have a stable ID, type, world position, rotation, terminal IDs/positions, electrical parameters stored separately from visual mesh state, selection/hover state, and simulation display state supplied by the engine.

## 6. Wiring and editing
- Components snap to a configurable grid.
- Wires attach to explicit terminals.
- Wire endpoints remain attached when components move or rotate.
- Visual crossings do not imply electrical connection unless a junction is created.
- Show a wire preview while drawing.
- Reject invalid terminal combinations clearly.
- Support select, duplicate, delete, rotate, move and undo/redo.
- Do not rely on color alone to indicate state.

## 7. Simulation visualization
Visualize LED state, switch state, current direction/flow, selected-node voltage, component state, digital high/low and transient behavior only when the engine supplies valid results. Smooth interpolation between real samples is allowed; fabricated measurements are not. Without a valid result, show a neutral state.

## 8. Alternate views and accessibility
Provide top-down orthographic mode and, if feasible, a complementary 2D schematic view. Labels and controls must remain readable at different zoom levels. Provide reduced-motion and reduced-effects settings. Essential editing must work without shadows, bloom or post-processing.

## 9. Visual direction
Use a restrained graphite/neutral workbench, clear component silhouettes, subtle adjustable grid, consistent wire thickness and semantic state colors. Avoid excessive bloom, particles, reflections and depth-of-field. Use a premium engineering-tool aesthetic rather than a toy/game aesthetic.

## 10. Definition of done
A user can create a circuit from the library, position and rotate components, connect real terminals, inspect properties, save/reopen the circuit and run a supported Rust simulation with results reflected in the scene. A static 3D illustration is not an editor.
