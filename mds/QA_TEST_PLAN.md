# QA and Test Plan

## Rust unit tests

### Netlist
- Two terminals connected by one wire resolve to same net.
- Multiple wires and junctions merge correctly.
- Visual crossing without junction does not connect.
- Disconnected pins remain separate.
- Deterministic net IDs for identical documents.

### DC solver
- Single resistor across known DC voltage: expected current.
- Two series resistors: expected total current and midpoint voltage.
- Equal-resistor divider: midpoint equals half supply.
- Parallel resistors: expected equivalent resistance and branch currents.
- Missing ground returns diagnostic.
- Floating node returns diagnostic.
- Invalid resistance returns diagnostic.
- Singular ideal-source configuration returns diagnostic.

### Transient solver
- RC charging curve approaches source voltage.
- RC discharge curve approaches zero.
- Time constant matches analytical expectation within tolerance.
- Invalid timestep rejected.
- Maximum sample count enforced.
- Cancellation stops long simulation.

### Digital logic
- AND, OR, NOT, NAND, NOR and XOR truth tables.
- Clock period and duty-cycle measurements.
- Deterministic output for identical inputs.

## Frontend tests
- Component palette search and drag/place.
- Canvas selection and movement.
- Pin-to-pin wire creation.
- Inspector edits update document.
- Undo/redo restores previous state.
- Autosave and recovery.
- Simulation result overlay uses returned values and units.
- Practice step/checkpoint progression.
- Challenge completion state and persistence.

## End-to-end scenarios

1. Open Playground and create a new circuit.
2. Place a 5 V source, 1 kΩ resistor and ground/reference.
3. Connect a valid loop.
4. Run simulation.
5. Verify measured current is approximately 5 mA for the supported topology.
6. Save, reload and confirm topology and values persist.
7. Start Practice 01 and complete each guided step.
8. Attempt to pass with reversed LED polarity; validator must reject it.
9. Correct polarity and satisfy the practice validator.
10. Start Challenge 02, build an equal-resistor divider from 10 V, and verify approximately 5 V output.
11. Reload the page and verify completion persists.
12. Try an unsupported component and confirm the solver reports a clear diagnostic rather than fabricated results.

## Visual QA
- Desktop wide, laptop and tablet widths.
- Dark theme contrast.
- Light theme if implemented.
- Canvas at multiple zoom levels.
- Dense circuits with overlapping labels.
- Long project names.
- Empty and error states.
- Keyboard-only navigation.
- Reduced motion.
- Screen-reader labels for toolbar and panels.

## Release report
Provide actual build/test commands and results. Separate passed, failed, skipped and not-yet-implemented items. Do not claim tests passed unless they were run.

## 3D editor tests
- Component placement, movement, rotation and deletion work at different camera angles.
- Terminal picking selects the intended terminal, including when components overlap visually.
- Wire endpoints remain attached when components move or rotate.
- Grid snapping is consistent and can be disabled or adjusted.
- Camera orbit, pan, zoom, reset and top-down view work with mouse and trackpad.
- Reduced-effects mode preserves all essential interaction and simulation information.

## Rust/WASM parity tests
- Run the same reference circuits against native Rust and browser WASM.
- Compare voltage/current results within documented numerical tolerances.
- Verify invalid topology, floating nodes and unsupported components return structured errors.
- Verify worker termination, cancellation and stale-result handling.
- Verify the UI remains interactive during simulation.

## Low-end performance tests
- Test with integrated graphics where available and with reduced-effects mode enabled.
- Record initial load time, memory, frame-time percentiles, draw calls and simulation latency.
- Test empty, small, medium and stress-test circuits.
- Verify no unbounded memory growth after repeatedly adding/removing components or running simulations.
