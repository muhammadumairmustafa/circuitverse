# Simulation Engine Specification

## Purpose

The simulation engine is the technical heart of CIRCUITVERSE. It must calculate electrical behavior from circuit topology and component models.

## Scope and honesty

This is an educational simulator with a deliberately scoped model set. Do not claim full SPICE compatibility, production circuit certification or exact real-world behavior. Display assumptions and model limitations.

## Units and conventions

- Internal values use SI units: volts, amps, ohms, farads, henries, seconds, watts.
- Use a documented passive sign convention.
- Define current direction for every branch and show sign consistently.
- Ground is the reference node.
- All tolerances are explicit and configurable in tests.

## DC linear MNA

Support:
- Resistors with positive finite resistance.
- Independent DC voltage sources.
- Independent DC current sources if implemented.
- Ground/reference node.

Use modified nodal analysis. Voltage sources add auxiliary current variables. Validate:
- no zero/negative resistance;
- finite values;
- reference node exists;
- no unsupported component;
- matrix is solvable;
- floating nodes are reported;
- contradictory ideal voltage-source loops are diagnosed.

Return node voltage and branch current.

## Transient RC

Support capacitor transient behavior with a documented integration method. Start with backward Euler for robustness. For each timestep:
- assemble companion model;
- solve the linear system;
- update capacitor state;
- store waveform sample.

Provide timestep, stop time and maximum sample count limits. Guard against runaway memory use and invalid time parameters.

## Diode / LED model

Only expose if implemented and tested. Use a documented simplified diode model, such as Shockley with bounded iterative solving or a clearly described piecewise approximation. Avoid misleading ideal LED brightness claims. Explain forward voltage is model-dependent.

## Digital simulation

Use deterministic event or timestep evaluation for supported combinational gates and clock inputs. Define logic levels and propagation assumptions. Truth-table validation must test all input combinations.

## Results

```ts
type SimulationResult = {
  status: "success" | "warning" | "error";
  solverVersion: string;
  elapsedMs: number;
  nodeVoltages: Record<string, number>;
  branchCurrents: Record<string, number>;
  componentPower: Record<string, number>;
  waveforms: Array<{
    signalId: string;
    unit: "V" | "A" | "logic";
    samples: Array<{ t: number; value: number }>;
  }>;
  diagnostics: Array<{
    severity: "info" | "warning" | "error";
    code: string;
    message: string;
    relatedIds?: string[];
    suggestedFix?: string;
  }>;
};
```

## Solver diagnostics

Examples:
- `NO_GROUND`: Add a ground/reference node.
- `FLOATING_NODE`: This part of the circuit is not connected to the reference or a valid path.
- `SHORTED_SOURCE`: Ideal source conflict or short circuit detected.
- `SINGULAR_MATRIX`: Circuit equations cannot be solved; inspect floating nodes and ideal loops.
- `INVALID_VALUE`: Component property is outside allowed range.
- `UNSUPPORTED_MODEL`: This component is visible in the document but has no active solver model.
- `TIMESTEP_INVALID`: Choose a positive timestep smaller than the simulation duration.

Every diagnostic should explain what happened and offer a useful next step.

## Performance

- Keep solving off the main UI thread.
- Support cancellation.
- Debounce repeated simulation requests.
- Cache only when circuit document and simulation settings hashes match.
- Bound waveform sample counts.
- Benchmark representative circuits.

## Rust is mandatory and authoritative

Implement the simulation engine in Rust. The browser build must expose the supported engine through WebAssembly and execute simulation requests in a Web Worker. A native Rust build should also exist for unit and integration testing.

The Rust engine is the only source of truth for calculated voltage, current, power, logic state, transient samples and validation results. The frontend may interpolate visual transitions between returned samples for smooth presentation, but it must never fabricate electrical values. If no valid simulation result exists, show a neutral/non-running state.

Keep the initial supported model set explicit. Do not claim SPICE compatibility or silently simulate unsupported components. Return structured errors for floating nodes, invalid connections, singular systems, unsupported models and non-convergent calculations.
