# CIRCUITVERSE Curriculum — 5 Practice Projects + 10 Challenges

This file defines the exact initial learning catalogue. Content should be data-driven and editable.

# Part A — Five guided Practice projects

Practice projects are beginner-friendly walkthroughs. Each uses the real editor and ends with an automatic check.

## Practice 01 — Light Up an LED
- Difficulty: Beginner
- Estimated time: 8–12 minutes
- Goal: Build a basic DC circuit that lights an LED.
- Concepts: closed circuit, polarity, voltage source, current limiting, resistor, LED anode/cathode.
- Components: DC source, resistor, LED, ground.
- Walkthrough:
  1. Place a DC voltage source and set it to 5 V.
  2. Place a resistor and set it to 220 Ω.
  3. Place an LED and identify anode and cathode.
  4. Wire source positive → resistor → LED anode.
  5. Wire LED cathode → source negative/reference.
  6. Run simulation and inspect current.
- Checkpoints: source configured; resistor value set; LED polarity correct; closed path formed.
- Success: valid closed loop, LED forward-biased under supported model, current in a safe illustrative range (validator uses model-specific tolerance).
- Explain: resistor limits current; reversing LED polarity prevents normal forward conduction in the simplified model.

## Practice 02 — Build a Voltage Divider
- Difficulty: Beginner
- Estimated time: 10–15 minutes
- Goal: Produce a lower output voltage using two resistors.
- Concepts: series resistors, node voltage, divider ratio, loading caveat.
- Components: DC source, R1, R2, ground, voltage probe.
- Walkthrough:
  1. Place a 10 V source.
  2. Place two resistors, each 1 kΩ.
  3. Connect them in series across the source.
  4. Create an output probe at the midpoint.
  5. Run DC analysis.
- Success: midpoint approximately 5 V within configured tolerance.
- Explain: equal resistors split the source voltage equally in an unloaded divider.

## Practice 03 — Series and Parallel
- Difficulty: Beginner
- Estimated time: 12–18 minutes
- Goal: Compare series and parallel resistance.
- Concepts: equivalent resistance, current paths, branch current.
- Components: DC source, three resistors, ground, current probes.
- Walkthrough:
  1. Build two 1 kΩ resistors in series.
  2. Measure total current with a 10 V source.
  3. Add a second branch with a 1 kΩ resistor in parallel with the series pair.
  4. Run again and compare total current and branch currents.
- Success: calculated equivalent resistance and current match expected values within tolerance.
- Explain: parallel branches reduce total equivalent resistance.

## Practice 04 — Capacitor Charge and Discharge
- Difficulty: Beginner+
- Estimated time: 15–20 minutes
- Goal: Observe a capacitor charging and discharging through a resistor.
- Concepts: capacitance, time constant, transient response, stored energy.
- Components: DC source, switch, resistor, capacitor, ground, voltage probe.
- Walkthrough:
  1. Place a 5 V source, 10 kΩ resistor and 100 µF capacitor.
  2. Connect the RC charging path.
  3. Configure transient duration and timestep.
  4. Run and observe capacitor voltage.
  5. Switch the source path to discharge through the resistor and observe decay.
- Success: voltage rises toward supply during charge and decays toward zero during discharge; measured time constant is consistent with R × C within solver tolerance.
- Explain: capacitor voltage changes over time rather than instantaneously in the ideal RC model.

## Practice 05 — Logic Gate Lab
- Difficulty: Beginner+
- Estimated time: 12–18 minutes
- Goal: Build and test a two-input logic circuit.
- Concepts: Boolean inputs, AND/OR/NOT, truth tables, logic probes.
- Components: two logic inputs, AND gate, optional NOT gate, output probe.
- Walkthrough:
  1. Place two logic inputs.
  2. Connect both to an AND gate.
  3. Connect the gate output to a logic probe.
  4. Toggle all four input combinations.
  5. Compare observed output with truth table.
- Success: output is high only when both inputs are high.
- Explain: AND requires both conditions to be true.

# Part B — Ten build Challenges

Each challenge has a dedicated brief, learning objectives, components, suggested build steps, hints, automatic validator and completion record.

## Challenge 01 — The Safe LED Circuit
- Difficulty: Beginner
- Brief: Build an LED circuit that operates from a 9 V supply with a current-limiting resistor.
- Components: DC source, resistor, LED, ground.
- Objectives: polarity, current limiting, closed loop.
- Suggested build: choose a resistor, wire the LED in forward direction, simulate and inspect current.
- Hints: LED polarity matters; do not connect an LED directly across an ideal voltage source.
- Pass criteria: closed valid loop; LED forward-biased; resistor in series; current below configured safety threshold and above visible-current threshold for the model.
- Completion: mark completed only after simulation and topology validator both pass.

## Challenge 02 — Design a 5 V Divider
- Difficulty: Beginner
- Brief: Create a 5 V output from a 10 V source using a two-resistor divider.
- Components: source, two resistors, ground, voltage probe.
- Objectives: divider ratio and node measurement.
- Suggested build: use equal resistor values and probe the midpoint.
- Hints: output is measured at the connection between the two resistors.
- Pass criteria: midpoint voltage 4.8–5.2 V with no load.

## Challenge 03 — The Parallel Power-Up
- Difficulty: Beginner
- Brief: Power two independent branches from one source and compare branch currents.
- Components: DC source, three resistors, ground, current probes.
- Objectives: parallel branches, current distribution.
- Suggested build: one branch uses 1 kΩ; the other uses 2 kΩ.
- Hints: both branches connect across the same two nets.
- Pass criteria: two distinct parallel branches; branch currents match expected inverse-resistance relationship within tolerance.

## Challenge 04 — RC Timing Beacon
- Difficulty: Intermediate
- Brief: Build an RC circuit whose capacitor reaches a target threshold after a delay.
- Components: source, resistor, capacitor, switch, voltage probe.
- Objectives: transient analysis and time constant.
- Suggested build: choose R and C to achieve a visible delay; configure transient run.
- Hints: time constant is R × C; at one time constant, charging reaches about 63% of final voltage.
- Pass criteria: transient simulation runs; voltage crosses target threshold within configured target time window.

## Challenge 05 — The Logic Lock
- Difficulty: Beginner+
- Brief: Create a two-input logic lock that activates only for the required input combination.
- Components: two logic inputs, AND/OR/NOT gates as needed, output probe.
- Objectives: Boolean logic and truth tables.
- Suggested build: implement the specified truth table in the challenge detail.
- Hints: write the truth table before wiring.
- Pass criteria: output matches all required input rows, not just the final combination.

## Challenge 06 — The Blinking Signal
- Difficulty: Intermediate
- Brief: Create a repeating digital signal and inspect its timing.
- Components: clock/pulse source, logic probe, optional NOT gate.
- Objectives: period, frequency, duty cycle, waveform interpretation.
- Suggested build: configure a clock with a defined period and duty cycle, connect probe and run.
- Hints: frequency is the reciprocal of period.
- Pass criteria: observed period and duty cycle fall within configured tolerances.

## Challenge 07 — The Power Budget
- Difficulty: Intermediate
- Brief: Build a resistive network and keep total source power under a specified budget.
- Components: source, multiple resistors, ground, voltage/current probes.
- Objectives: Ohm's law, power, equivalent resistance.
- Suggested build: design a series/parallel network and inspect total power.
- Hints: power can be calculated from voltage × current or current squared × resistance.
- Pass criteria: circuit valid; total source power is positive under the defined sign convention and below the challenge budget; all required branches present.

## Challenge 08 — The Sensor Threshold
- Difficulty: Intermediate
- Brief: Build a divider-based sensor model whose output crosses a threshold when the simulated sensor resistance changes.
- Components: DC source, two resistors (one configurable sensor resistor), voltage probe, comparator/logic threshold block if implemented.
- Objectives: variable resistance, threshold detection.
- Suggested build: use a variable resistor model or change a resistor parameter between two test scenarios.
- Hints: compare output voltage in both sensor states.
- Pass criteria: output meets low-state and high-state voltage windows in two automated parameter scenarios.
- Scope note: if comparator model is not implemented, use a documented threshold-probe component; do not pretend it is a physical comparator.

## Challenge 09 — The LED Traffic Controller
- Difficulty: Advanced
- Brief: Build a simple repeating traffic-light sequence.
- Components: clock, logic gates or finite-state controller, three LED indicators.
- Objectives: state, timing, sequencing, outputs.
- Suggested build: use supported digital primitives. If a state-machine component is needed, define it as a transparent educational block with editable state logic.
- Hints: define the sequence and timing table first.
- Pass criteria: all required output states occur in the correct order and timing windows during a full cycle.
- Scope note: do not list this challenge as available until the required sequential logic capability exists. If deferred, show it as “Coming soon” and disclose why.

## Challenge 10 — Design Your Own Mini Circuit
- Difficulty: Advanced / Creative
- Brief: Build a circuit of your own design that meets a chosen engineering brief, such as a regulated divider output, indicator circuit or logic condition.
- Components: chosen from the implemented component set.
- Objectives: independent design, debugging, documentation.
- Suggested build: select one of the published briefs, state a target, build, simulate and save.
- Hints: break the problem into inputs, outputs, constraints and tests.
- Pass criteria: user selects a supported rubric; circuit passes its validator; project includes a saved title and short design note.
- Important: avoid subjective AI-only grading. The selected rubric must have deterministic checks.

## Content publication rule

Only publish a project as “Available” when every component, solver capability and validator it requires is implemented and tested. Otherwise label it “Coming soon” with a transparent explanation. Never present a challenge as completable if its underlying simulation model is missing.
