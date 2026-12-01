import type { CircuitDocument, ComponentInstance, ComponentKind, PropertyValue } from '../types/circuit';

export type ComponentCategory =
  | 'boards'
  | 'sources'
  | 'passive'
  | 'semiconductors'
  | 'actuators'
  | 'probes'
  | 'digital'
  | 'roadmap';

export interface PinSpec {
  id: string;
  label: string;
  dx: number;
  dy: number;
  role: 'positive' | 'negative' | 'ground' | 'passive' | 'input' | 'output' | 'bidirectional';
}

export interface PropertySchema {
  key: string;
  label: string;
  type: 'number' | 'boolean' | 'select' | 'text';
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: Array<{ value: string; label: string }>;
  help?: string;
}

export interface ComponentSpec {
  kind: ComponentKind;
  name: string;
  shortLabel: string;
  prefix: string;
  category: ComponentCategory;
  supported: boolean;
  comingLaterReason?: string;
  pins: PinSpec[];
  defaultProps: Record<string, PropertyValue>;
  propSchema: PropertySchema[];
  summary: string;
  typicalUse: string;
  modelAssumptions: string;
  commonMistakes: string[];
}

export const COMPONENT_CATALOG: Record<ComponentKind, ComponentSpec> = {
  dc_voltage_source: {
    kind: 'dc_voltage_source',
    name: 'DC Voltage Source',
    shortLabel: 'DC V',
    prefix: 'V',
    category: 'sources',
    supported: true,
    pins: [
      { id: 'pos', label: '+', dx: -36, dy: 0, role: 'positive' },
      { id: 'neg', label: '−', dx: 36, dy: 0, role: 'negative' },
    ],
    defaultProps: { voltage: 5 },
    propSchema: [
      { key: 'voltage', label: 'Voltage', type: 'number', unit: 'V', min: -1000, max: 1000, step: 0.5 },
    ],
    summary: 'Maintains a fixed DC potential difference between + and − terminals.',
    typicalUse: 'Powering resistor networks, LEDs, dividers, and RC charging circuits.',
    modelAssumptions: 'Ideal zero internal resistance. Shorting + to − directly causes a SHORTED_SOURCE diagnostic.',
    commonMistakes: ['Forgetting to tie the − terminal to Ground.', 'Shorting two unequal voltage sources in parallel.'],
  },
  dc_current_source: {
    kind: 'dc_current_source',
    name: 'DC Current Source',
    shortLabel: 'DC I',
    prefix: 'I',
    category: 'sources',
    supported: true,
    pins: [
      { id: 'in', label: 'in', dx: -36, dy: 0, role: 'input' },
      { id: 'out', label: 'out', dx: 36, dy: 0, role: 'output' },
    ],
    defaultProps: { current: 0.01 },
    propSchema: [
      { key: 'current', label: 'Current', type: 'number', unit: 'A', min: -100, max: 100, step: 0.001 },
    ],
    summary: 'Pushes a constant DC current from its `in` terminal out through `out`.',
    typicalUse: 'Current-driven bias circuits and Norton equivalent tests.',
    modelAssumptions: 'Ideal infinite parallel impedance; must have a closed conductive path.',
    commonMistakes: ['Leaving the output open-circuited (produces singular/floating node).'],
  },
  ground: {
    kind: 'ground',
    name: 'Ground Reference',
    shortLabel: 'GND',
    prefix: 'GND',
    category: 'sources',
    supported: true,
    pins: [{ id: 'gnd', label: '0V', dx: 0, dy: -24, role: 'ground' }],
    defaultProps: {},
    propSchema: [],
    summary: 'Defines the 0 V reference potential for Modified Nodal Analysis.',
    typicalUse: 'Every analog circuit needs at least one Ground node.',
    modelAssumptions: 'All Ground symbols in a circuit share the exact 0.000 V reference net.',
    commonMistakes: ['Building a closed battery-resistor loop without attaching a Ground symbol.'],
  },
  resistor: {
    kind: 'resistor',
    name: 'Resistor',
    shortLabel: 'R',
    prefix: 'R',
    category: 'passive',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -36, dy: 0, role: 'passive' },
      { id: 'b', label: 'B', dx: 36, dy: 0, role: 'passive' },
    ],
    defaultProps: { resistance: 1000 },
    propSchema: [
      { key: 'resistance', label: 'Resistance', type: 'number', unit: 'Ω', min: 0.001, max: 1e12, step: 10 },
    ],
    summary: 'Opposes current flow proportionally to voltage according to Ohm’s law (V = I × R).',
    typicalUse: 'Current limiting for LEDs, voltage dividers, and RC timing networks.',
    modelAssumptions: 'Ideal linear Ohmic resistor with unlimited power rating; no thermal drift.',
    commonMistakes: ['Setting 0 Ω or negative resistance.', 'Connecting an LED without a series resistor.'],
  },
  sensor_resistor: {
    kind: 'sensor_resistor',
    name: 'Sensor Resistor',
    shortLabel: 'Rsens',
    prefix: 'RS',
    category: 'passive',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -36, dy: 0, role: 'passive' },
      { id: 'b', label: 'B', dx: 36, dy: 0, role: 'passive' },
    ],
    defaultProps: { resistance: 1000, low_resistance: 1000, high_resistance: 10000 },
    propSchema: [
      { key: 'resistance', label: 'Active Resistance', type: 'number', unit: 'Ω', min: 1, max: 1e9, step: 100 },
      { key: 'low_resistance', label: 'Low-State Resistance', type: 'number', unit: 'Ω', min: 1, max: 1e9, step: 100, help: 'Used in automated two-state sensor sweep.' },
      { key: 'high_resistance', label: 'High-State Resistance', type: 'number', unit: 'Ω', min: 1, max: 1e9, step: 100, help: 'Used in automated two-state sensor sweep.' },
    ],
    summary: 'Configurable resistive transducer (like an LDR or thermistor model) with two test states.',
    typicalUse: 'Voltage-divider sensor circuits that cross a voltage threshold.',
    modelAssumptions: 'Linear resistor whose active value can be switched or swept between Low and High states.',
    commonMistakes: ['Using identical low and high resistance values so the divider never crosses threshold.'],
  },
  capacitor: {
    kind: 'capacitor',
    name: 'Capacitor',
    shortLabel: 'C',
    prefix: 'C',
    category: 'passive',
    supported: true,
    pins: [
      { id: 'a', label: '+', dx: -36, dy: 0, role: 'passive' },
      { id: 'b', label: '−', dx: 36, dy: 0, role: 'passive' },
    ],
    defaultProps: { capacitance: 100e-6, initial_voltage: 0 },
    propSchema: [
      { key: 'capacitance', label: 'Capacitance', type: 'number', unit: 'F', min: 1e-12, max: 10, step: 1e-6 },
      { key: 'initial_voltage', label: 'Initial Voltage', type: 'number', unit: 'V', min: -100, max: 100, step: 0.5 },
    ],
    summary: 'Stores energy in an electric field; voltage changes smoothly over time (τ = R × C).',
    typicalUse: 'RC timing beacons, filtering, and charge/discharge experiments.',
    modelAssumptions: 'Ideal capacitance solved via Backward Euler in Transient mode; acts as open circuit in DC mode.',
    commonMistakes: ['Running DC mode instead of Transient mode when expecting a charging curve.'],
  },
  switch: {
    kind: 'switch',
    name: 'SPST Switch',
    shortLabel: 'SW',
    prefix: 'SW',
    category: 'passive',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -36, dy: 0, role: 'passive' },
      { id: 'b', label: 'B', dx: 36, dy: 0, role: 'passive' },
    ],
    defaultProps: { closed: true, auto_toggle_time: 0 },
    propSchema: [
      { key: 'closed', label: 'Closed', type: 'boolean' },
      { key: 'auto_toggle_time', label: 'Auto-Toggle Time (0 = off)', type: 'number', unit: 's', min: 0, max: 60, step: 0.5 },
    ],
    summary: 'Ideal single-pole single-throw switch that connects or isolates two terminals.',
    typicalUse: 'Turning branches on/off or triggering transient charge events.',
    modelAssumptions: 'Zero resistance when closed; open circuit when open.',
    commonMistakes: ['Leaving an open switch with an ungrounded floating island on one side.'],
  },
  spdt_switch: {
    kind: 'spdt_switch',
    name: 'SPDT Switch',
    shortLabel: 'SPDT',
    prefix: 'SW',
    category: 'passive',
    supported: true,
    pins: [
      { id: 'com', label: 'COM', dx: -36, dy: 0, role: 'passive' },
      { id: 'a', label: 'A', dx: 36, dy: -16, role: 'passive' },
      { id: 'b', label: 'B', dx: 36, dy: 16, role: 'passive' },
    ],
    defaultProps: { position: 'a', auto_toggle_time: 0 },
    propSchema: [
      {
        key: 'position',
        label: 'Throw Position',
        type: 'select',
        options: [
          { value: 'a', label: 'Throw A (Top)' },
          { value: 'b', label: 'Throw B (Bottom)' },
        ],
      },
      { key: 'auto_toggle_time', label: 'Auto-Toggle Time (0 = off)', type: 'number', unit: 's', min: 0, max: 60, step: 0.5 },
    ],
    summary: 'Routes Common (COM) between Throw A (e.g. Charge) and Throw B (e.g. Discharge).',
    typicalUse: 'RC charge/discharge switching without shorting the power supply.',
    modelAssumptions: 'Ideal break-before-make switch; optional auto-toggle time switches mid-transient.',
    commonMistakes: ['Wiring COM to ground instead of the RC resistor.'],
  },
  diode: {
    kind: 'diode',
    name: 'Silicon Diode',
    shortLabel: 'D',
    prefix: 'D',
    category: 'semiconductors',
    supported: true,
    pins: [
      { id: 'anode', label: 'A', dx: -36, dy: 0, role: 'positive' },
      { id: 'cathode', label: 'K', dx: 36, dy: 0, role: 'negative' },
    ],
    defaultProps: { forward_voltage: 0.7, series_resistance: 0.5 },
    propSchema: [
      { key: 'forward_voltage', label: 'Forward Voltage (Vf)', type: 'number', unit: 'V', min: 0.2, max: 5, step: 0.1 },
      { key: 'series_resistance', label: 'Series Resistance', type: 'number', unit: 'Ω', min: 0.05, max: 100, step: 0.5 },
    ],
    summary: 'Conducts current primarily in one direction from Anode (+) to Cathode (−).',
    typicalUse: 'Polarity protection and directional current steering.',
    modelAssumptions: 'Simplified Shockley exponential diode with series resistance; solved via Newton-Raphson.',
    commonMistakes: ['Reversing anode and cathode so current is blocked.'],
  },
  led: {
    kind: 'led',
    name: 'LED Indicator',
    shortLabel: 'LED',
    prefix: 'LED',
    category: 'semiconductors',
    supported: true,
    pins: [
      { id: 'anode', label: 'A (+)', dx: -36, dy: 0, role: 'positive' },
      { id: 'cathode', label: 'K (−)', dx: 36, dy: 0, role: 'negative' },
    ],
    defaultProps: { color: 'cyan', forward_voltage: 2.0, max_current: 0.025, series_resistance: 10 },
    propSchema: [
      {
        key: 'color',
        label: 'Emitted Color',
        type: 'select',
        options: [
          { value: 'red', label: 'Red (2.0 V)' },
          { value: 'yellow', label: 'Yellow (2.0 V)' },
          { value: 'green', label: 'Green (2.2 V)' },
          { value: 'cyan', label: 'Cyan (2.8 V)' },
        ],
      },
      { key: 'forward_voltage', label: 'Forward Voltage', type: 'number', unit: 'V', min: 1.2, max: 4.0, step: 0.1 },
      { key: 'max_current', label: 'Max Safe Current', type: 'number', unit: 'A', min: 0.005, max: 0.1, step: 0.005 },
    ],
    summary: 'Light-emitting diode that illuminates when forward-biased with safe current.',
    typicalUse: 'Visual status indicators in analog and digital circuits.',
    modelAssumptions: 'Simplified Shockley LED model (Vf ~2.0V, internal Rs=10 Ω). Visual glow reflects actual simulated current.',
    commonMistakes: ['Wiring LED backward.', 'Omitting a current-limiting resistor across a supply > Vf.'],
  },
  voltage_probe: {
    kind: 'voltage_probe',
    name: 'Voltage Probe',
    shortLabel: 'V-Probe',
    prefix: 'VP',
    category: 'probes',
    supported: true,
    pins: [{ id: 'in', label: 'V', dx: -24, dy: 0, role: 'input' }],
    defaultProps: { label: 'Vout' },
    propSchema: [{ key: 'label', label: 'Probe Label', type: 'text' }],
    summary: 'Measures node voltage relative to Ground and records transient waveforms.',
    typicalUse: 'Inspecting voltage divider midpoints and RC capacitor voltages.',
    modelAssumptions: 'Ideal infinite input impedance (draws zero current).',
    commonMistakes: ['Placing a probe without wiring its terminal to a net.'],
  },
  current_probe: {
    kind: 'current_probe',
    name: 'Current Probe',
    shortLabel: 'A-Probe',
    prefix: 'CP',
    category: 'probes',
    supported: true,
    pins: [
      { id: 'in', label: 'in', dx: -36, dy: 0, role: 'input' },
      { id: 'out', label: 'out', dx: 36, dy: 0, role: 'output' },
    ],
    defaultProps: { label: 'I1' },
    propSchema: [{ key: 'label', label: 'Probe Label', type: 'text' }],
    summary: 'Measures branch current flowing in series from `in` to `out`.',
    typicalUse: 'Comparing total and branch currents in series-parallel networks.',
    modelAssumptions: 'Ideal 0 V ammeter via MNA auxiliary equation; does not load the circuit.',
    commonMistakes: ['Wiring a current probe in parallel across a voltage source (causes a short).'],
  },
  threshold_probe: {
    kind: 'threshold_probe',
    name: 'Threshold Probe',
    shortLabel: 'Thresh',
    prefix: 'TP',
    category: 'probes',
    supported: true,
    pins: [{ id: 'in', label: 'in', dx: -24, dy: 0, role: 'input' }],
    defaultProps: { threshold_voltage: 2.5, label: 'THRESH' },
    propSchema: [
      { key: 'label', label: 'Probe Label', type: 'text' },
      { key: 'threshold_voltage', label: 'Threshold Voltage', type: 'number', unit: 'V', min: -50, max: 50, step: 0.1 },
    ],
    summary: 'Documented educational detector comparing node voltage against a target threshold.',
    typicalUse: 'Sensor threshold detection without claiming a full physical op-amp comparator.',
    modelAssumptions: 'Ideal voltage threshold detector; outputs HIGH when V >= threshold_voltage.',
    commonMistakes: ['Forgetting to configure the threshold voltage to sit between low and high divider voltages.'],
  },
  logic_input: {
    kind: 'logic_input',
    name: 'Logic Input',
    shortLabel: 'IN',
    prefix: 'IN',
    category: 'digital',
    supported: true,
    pins: [{ id: 'out', label: 'Q', dx: 24, dy: 0, role: 'output' }],
    defaultProps: { state: 0, label: 'A' },
    propSchema: [
      { key: 'label', label: 'Input Label', type: 'text' },
      {
        key: 'state',
        label: 'Logic State',
        type: 'select',
        options: [
          { value: '0', label: '0 (LOW)' },
          { value: '1', label: '1 (HIGH)' },
        ],
      },
    ],
    summary: 'Boolean logic source toggled between 0 (LOW) and 1 (HIGH).',
    typicalUse: 'Testing combinational logic gates and truth tables.',
    modelAssumptions: 'Ideal digital driver; evaluated in the deterministic digital engine.',
    commonMistakes: ['Wiring digital gates directly into analog MNA loops.'],
  },
  clock_source: {
    kind: 'clock_source',
    name: 'Clock / Pulse',
    shortLabel: 'CLK',
    prefix: 'CLK',
    category: 'digital',
    supported: true,
    pins: [{ id: 'out', label: 'CLK', dx: 24, dy: 0, role: 'output' }],
    defaultProps: { frequency: 1.0, duty_cycle: 0.5, label: 'CLK' },
    propSchema: [
      { key: 'frequency', label: 'Frequency', type: 'number', unit: 'Hz', min: 0.1, max: 1000, step: 0.5 },
      { key: 'duty_cycle', label: 'Duty Cycle (0–1)', type: 'number', min: 0.05, max: 0.95, step: 0.05 },
    ],
    summary: 'Periodic square-wave digital signal with configurable frequency and duty cycle.',
    typicalUse: 'Measuring period/frequency and driving sequential controllers.',
    modelAssumptions: 'Ideal zero-rise-time digital clock sampled at simulation timestep.',
    commonMistakes: ['Setting simulation timestep too coarse relative to clock period.'],
  },
  and_gate: {
    kind: 'and_gate',
    name: 'AND Gate',
    shortLabel: 'AND',
    prefix: 'U',
    category: 'digital',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -36, dy: -14, role: 'input' },
      { id: 'b', label: 'B', dx: -36, dy: 14, role: 'input' },
      { id: 'out', label: 'Y', dx: 36, dy: 0, role: 'output' },
    ],
    defaultProps: {},
    propSchema: [],
    summary: 'Outputs 1 only when both inputs A and B are 1.',
    typicalUse: 'Enable conditions and multi-input logic locks.',
    modelAssumptions: 'Ideal zero-delay Boolean logic gate.',
    commonMistakes: ['Leaving an input unconnected.'],
  },
  or_gate: {
    kind: 'or_gate',
    name: 'OR Gate',
    shortLabel: 'OR',
    prefix: 'U',
    category: 'digital',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -36, dy: -14, role: 'input' },
      { id: 'b', label: 'B', dx: -36, dy: 14, role: 'input' },
      { id: 'out', label: 'Y', dx: 36, dy: 0, role: 'output' },
    ],
    defaultProps: {},
    propSchema: [],
    summary: 'Outputs 1 when at least one of inputs A or B is 1.',
    typicalUse: 'Combining multiple trigger conditions.',
    modelAssumptions: 'Ideal zero-delay Boolean logic gate.',
    commonMistakes: ['Leaving an input floating.'],
  },
  not_gate: {
    kind: 'not_gate',
    name: 'NOT Gate (Inverter)',
    shortLabel: 'NOT',
    prefix: 'U',
    category: 'digital',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -32, dy: 0, role: 'input' },
      { id: 'out', label: 'Y', dx: 32, dy: 0, role: 'output' },
    ],
    defaultProps: {},
    propSchema: [],
    summary: 'Inverts the input logic state (0 → 1, 1 → 0).',
    typicalUse: 'Active-low logic and building inverted lock conditions.',
    modelAssumptions: 'Ideal zero-delay Boolean inverter.',
    commonMistakes: ['Connecting output back to own input (creates oscillation warning).'],
  },
  nand_gate: {
    kind: 'nand_gate',
    name: 'NAND Gate',
    shortLabel: 'NAND',
    prefix: 'U',
    category: 'digital',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -36, dy: -14, role: 'input' },
      { id: 'b', label: 'B', dx: -36, dy: 14, role: 'input' },
      { id: 'out', label: 'Y', dx: 36, dy: 0, role: 'output' },
    ],
    defaultProps: {},
    propSchema: [],
    summary: 'Outputs 0 only when both A and B are 1.',
    typicalUse: 'Universal gate for combinational synthesis.',
    modelAssumptions: 'Ideal zero-delay Boolean logic gate.',
    commonMistakes: ['Confusing NAND with AND.'],
  },
  nor_gate: {
    kind: 'nor_gate',
    name: 'NOR Gate',
    shortLabel: 'NOR',
    prefix: 'U',
    category: 'digital',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -36, dy: -14, role: 'input' },
      { id: 'b', label: 'B', dx: -36, dy: 14, role: 'input' },
      { id: 'out', label: 'Y', dx: 36, dy: 0, role: 'output' },
    ],
    defaultProps: {},
    propSchema: [],
    summary: 'Outputs 1 only when both A and B are 0.',
    typicalUse: 'Universal gate and active-low detection.',
    modelAssumptions: 'Ideal zero-delay Boolean logic gate.',
    commonMistakes: ['Leaving an input unconnected.'],
  },
  xor_gate: {
    kind: 'xor_gate',
    name: 'XOR Gate',
    shortLabel: 'XOR',
    prefix: 'U',
    category: 'digital',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -36, dy: -14, role: 'input' },
      { id: 'b', label: 'B', dx: -36, dy: 14, role: 'input' },
      { id: 'out', label: 'Y', dx: 36, dy: 0, role: 'output' },
    ],
    defaultProps: {},
    propSchema: [],
    summary: 'Outputs 1 when inputs A and B differ (parity / inequality).',
    typicalUse: 'Comparators, parity checks, and adders.',
    modelAssumptions: 'Ideal zero-delay Boolean XOR gate.',
    commonMistakes: ['Expecting 1 when both inputs are 1.'],
  },
  logic_probe: {
    kind: 'logic_probe',
    name: 'Logic Probe',
    shortLabel: 'L-Probe',
    prefix: 'LP',
    category: 'digital',
    supported: true,
    pins: [{ id: 'in', label: 'IN', dx: -24, dy: 0, role: 'input' }],
    defaultProps: { label: 'OUT' },
    propSchema: [{ key: 'label', label: 'Probe Label', type: 'text' }],
    summary: 'Displays HIGH (1) / LOW (0) logic level and captures digital oscilloscope traces.',
    typicalUse: 'Observing gate outputs and clock waveforms.',
    modelAssumptions: 'Ideal high-impedance digital observer.',
    commonMistakes: ['Forgetting to wire a probe to the output net.'],
  },
  traffic_sequencer: {
    kind: 'traffic_sequencer',
    name: 'Sequence Controller',
    shortLabel: 'SEQ',
    prefix: 'SEQ',
    category: 'digital',
    supported: true,
    pins: [
      { id: 'clk', label: 'CLK', dx: -44, dy: 0, role: 'input' },
      { id: 'red', label: 'R', dx: 44, dy: -20, role: 'output' },
      { id: 'yellow', label: 'Y', dx: 44, dy: 0, role: 'output' },
      { id: 'green', label: 'G', dx: 44, dy: 20, role: 'output' },
    ],
    defaultProps: { sequence: 'red,green,yellow' },
    propSchema: [
      { key: 'sequence', label: 'State Cycle (comma-separated)', type: 'text', help: 'Example: red,green,yellow' },
    ],
    summary: 'Transparent educational finite-state sequencer advancing on each rising clock edge.',
    typicalUse: 'Traffic-light state sequencing driven by a Clock Source.',
    modelAssumptions: 'Advances one state per rising CLK edge; outputs mutually exclusive 1/0 signals.',
    commonMistakes: ['Not connecting a Clock Source to CLK.', 'Forgetting to wire all three R/Y/G outputs.'],
  },
  npn_transistor: {
    kind: 'npn_transistor',
    name: 'NPN Transistor',
    shortLabel: 'Q (Soon)',
    prefix: 'Q',
    category: 'roadmap',
    supported: false,
    comingLaterReason: 'BJT nonlinear Ebers-Moll model is planned for a future milestone.',
    pins: [
      { id: 'base', label: 'B', dx: -32, dy: 0, role: 'input' },
      { id: 'collector', label: 'C', dx: 20, dy: -28, role: 'passive' },
      { id: 'emitter', label: 'E', dx: 20, dy: 28, role: 'passive' },
    ],
    defaultProps: {},
    propSchema: [],
    summary: 'Bipolar junction transistor (Roadmap item — no active simulation model yet).',
    typicalUse: 'Future amplification and switching lessons.',
    modelAssumptions: 'Not simulated in current release; solver explicitly returns UNSUPPORTED_MODEL.',
    commonMistakes: ['Attempting to simulate before milestone support lands.'],
  },
  arduino_uno: {
    kind: 'arduino_uno',
    name: 'Arduino Uno R3',
    shortLabel: 'UNO',
    prefix: 'UNO',
    category: 'boards',
    supported: true,
    pins: [
      { id: '5v', label: '5V', dx: -56, dy: -32, role: 'positive' },
      { id: '3v3', label: '3.3V', dx: -56, dy: -12, role: 'positive' },
      { id: 'gnd', label: 'GND', dx: -56, dy: 12, role: 'ground' },
      { id: 'a0', label: 'A0', dx: -56, dy: 32, role: 'input' },
      { id: 'd2', label: 'D2', dx: 56, dy: -36, role: 'output' },
      { id: 'd3', label: 'D3', dx: 56, dy: -18, role: 'output' },
      { id: 'd4', label: 'D4', dx: 56, dy: 0, role: 'output' },
      { id: 'd5', label: 'D5', dx: 56, dy: 18, role: 'output' },
      { id: 'd13', label: 'D13', dx: 56, dy: 36, role: 'output' },
    ],
    defaultProps: { program: 'blink_d13', blink_hz: 1.0, pwm_duty: 0.5 },
    propSchema: [
      {
        key: 'program',
        label: 'Firmware Sketch',
        type: 'select',
        options: [
          { value: 'blink_d13', label: 'Blink D13 (1 Hz square wave)' },
          { value: 'traffic_lights', label: 'Traffic Sequence (D2→D4→D3)' },
          { value: 'pwm_d5', label: 'PWM Output on D5' },
          { value: 'all_high', label: 'All GPIO HIGH (5 V)' },
        ],
      },
      { key: 'blink_hz', label: 'Clock / Blink Rate', type: 'number', unit: 'Hz', min: 0.2, max: 50, step: 0.5 },
      { key: 'pwm_duty', label: 'D5 PWM Duty (0–1)', type: 'number', min: 0.05, max: 0.95, step: 0.05 },
    ],
    summary: '5 V ATmega328P microcontroller board with regulated 5 V / 3.3 V rails and programmable GPIO.',
    typicalUse: 'Driving LEDs, traffic controllers, motors, and breadboard prototypes.',
    modelAssumptions: '5V/3.3V rails have 0.1 Ω impedance; GPIO pins drive 5 V / 0 V through 40 Ω output impedance relative to board GND.',
    commonMistakes: ['Connecting an LED to D13 without a 220 Ω current-limiting resistor.'],
  },
  esp32_devkit: {
    kind: 'esp32_devkit',
    name: 'ESP32 DevKit v1',
    shortLabel: 'ESP32',
    prefix: 'ESP',
    category: 'boards',
    supported: true,
    pins: [
      { id: '3v3', label: '3V3', dx: -48, dy: -30, role: 'positive' },
      { id: 'vin', label: 'VIN', dx: -48, dy: -10, role: 'positive' },
      { id: 'gnd', label: 'GND', dx: -48, dy: 10, role: 'ground' },
      { id: 'dac1', label: 'DAC1', dx: -48, dy: 30, role: 'output' },
      { id: 'gpio2', label: 'G2', dx: 48, dy: -30, role: 'output' },
      { id: 'gpio4', label: 'G4', dx: 48, dy: -10, role: 'output' },
      { id: 'gpio5', label: 'G5', dx: 48, dy: 10, role: 'output' },
      { id: 'gpio12', label: 'G12', dx: 48, dy: 30, role: 'output' },
    ],
    defaultProps: { program: 'blink_gpio2', blink_hz: 1.5, dac_voltage: 2.2 },
    propSchema: [
      {
        key: 'program',
        label: 'ESP32 Firmware',
        type: 'select',
        options: [
          { value: 'blink_gpio2', label: 'Blink GPIO2 + Onboard LED' },
          { value: 'dac_ramp', label: 'DAC1 Sawtooth Ramp (0–3.3 V)' },
          { value: 'wifi_beacon', label: 'Beacon Pulse (GPIO2 & GPIO4)' },
          { value: 'all_high', label: 'All GPIO HIGH (3.3 V)' },
        ],
      },
      { key: 'blink_hz', label: 'Pulse Frequency', type: 'number', unit: 'Hz', min: 0.2, max: 50, step: 0.5 },
      { key: 'dac_voltage', label: 'DAC1 Output Voltage', type: 'number', unit: 'V', min: 0, max: 3.3, step: 0.1 },
    ],
    summary: '3.3 V dual-core Wi-Fi/BLE microcontroller board with DAC output and onboard GPIO2 indicator.',
    typicalUse: '3.3 V sensor circuits, DAC analog sweeps, and RGB LED control.',
    modelAssumptions: '3.3 V logic pins drive 3.3 V / 0 V through 40 Ω impedance; DAC1 drives configurable 0–3.3 V via 100 Ω.',
    commonMistakes: ['Expecting 5 V from ESP32 GPIO pins (ESP32 logic is 3.3 V).'],
  },
  rpi_pico: {
    kind: 'rpi_pico',
    name: 'Raspberry Pi Pico',
    shortLabel: 'PICO',
    prefix: 'PICO',
    category: 'boards',
    supported: true,
    pins: [
      { id: 'vsys', label: 'VSYS', dx: -48, dy: -30, role: 'positive' },
      { id: '3v3', label: '3V3', dx: -48, dy: -10, role: 'positive' },
      { id: 'gnd', label: 'GND', dx: -48, dy: 10, role: 'ground' },
      { id: 'gp25', label: 'GP25', dx: -48, dy: 30, role: 'output' },
      { id: 'gp0', label: 'GP0', dx: 48, dy: -30, role: 'output' },
      { id: 'gp1', label: 'GP1', dx: 48, dy: -10, role: 'output' },
      { id: 'gp2', label: 'GP2', dx: 48, dy: 10, role: 'output' },
      { id: 'gp15', label: 'GP15', dx: 48, dy: 30, role: 'output' },
    ],
    defaultProps: { program: 'chaser', blink_hz: 1.5 },
    propSchema: [
      {
        key: 'program',
        label: 'MicroPython Script',
        type: 'select',
        options: [
          { value: 'chaser', label: '4-Channel LED Chaser (GP0..15)' },
          { value: 'blink_gp25', label: 'Blink GP25 & GP0' },
          { value: 'all_high', label: 'All GPIO HIGH (3.3 V)' },
        ],
      },
      { key: 'blink_hz', label: 'Step Rate', type: 'number', unit: 'Hz', min: 0.2, max: 50, step: 0.5 },
    ],
    summary: 'RP2040 3.3 V microcontroller board with VSYS 5 V rail, GP0–GP15 outputs, and onboard GP25 LED.',
    typicalUse: 'Multi-LED sequencing and compact 3.3 V embedded circuits.',
    modelAssumptions: '3.3 V GPIO pins modeled with 40 Ω output impedance relative to GND.',
    commonMistakes: ['Wiring loads across VSYS without checking current limits.'],
  },
  breadboard: {
    kind: 'breadboard',
    name: 'Solderless Breadboard',
    shortLabel: 'BB',
    prefix: 'BB',
    category: 'boards',
    supported: true,
    pins: [
      { id: 'vcc_1', label: '+L', dx: -60, dy: -36, role: 'positive' },
      { id: 'vcc_2', label: '+R', dx: 60, dy: -36, role: 'positive' },
      { id: 'bus1_a', label: '1A', dx: -40, dy: -14, role: 'passive' },
      { id: 'bus1_b', label: '1B', dx: -40, dy: 14, role: 'passive' },
      { id: 'bus2_a', label: '2A', dx: -14, dy: -14, role: 'passive' },
      { id: 'bus2_b', label: '2B', dx: -14, dy: 14, role: 'passive' },
      { id: 'bus3_a', label: '3A', dx: 14, dy: -14, role: 'passive' },
      { id: 'bus3_b', label: '3B', dx: 14, dy: 14, role: 'passive' },
      { id: 'bus4_a', label: '4A', dx: 40, dy: -14, role: 'passive' },
      { id: 'bus4_b', label: '4B', dx: 40, dy: 14, role: 'passive' },
      { id: 'gnd_1', label: '−L', dx: -60, dy: 36, role: 'ground' },
      { id: 'gnd_2', label: '−R', dx: 60, dy: 36, role: 'ground' },
    ],
    defaultProps: {},
    propSchema: [],
    summary: 'Solderless prototyping board with horizontal power rails (+L/+R, −L/−R) and 4 vertical terminal strips.',
    typicalUse: 'Distributing 5 V / GND rails and branching signals cleanly.',
    modelAssumptions: 'Top rail (+L/+R), bottom rail (−L/−R), and each vertical strip (1A/1B .. 4A/4B) are zero-ohm internal copper buses.',
    commonMistakes: ['Forgetting that vertical buses 1–4 are isolated from each other horizontally.'],
  },
  potentiometer: {
    kind: 'potentiometer',
    name: 'Potentiometer',
    shortLabel: 'POT',
    prefix: 'POT',
    category: 'passive',
    supported: true,
    pins: [
      { id: 'ccw', label: 'CCW', dx: -36, dy: -14, role: 'passive' },
      { id: 'wiper', label: 'WIP', dx: -36, dy: 0, role: 'passive' },
      { id: 'cw', label: 'CW', dx: -36, dy: 14, role: 'passive' },
    ],
    defaultProps: { total_resistance: 10000, wiper_position: 0.5 },
    propSchema: [
      { key: 'total_resistance', label: 'Total Resistance', type: 'number', unit: 'Ω', min: 10, max: 1e7, step: 100 },
      { key: 'wiper_position', label: 'Knob Wiper (0–1)', type: 'number', min: 0, max: 1, step: 0.05 },
    ],
    summary: '3-terminal rotary variable voltage divider with adjustable wiper dial.',
    typicalUse: 'Analog voltage tuning, dimming, and sensor threshold simulation.',
    modelAssumptions: 'Two ideal linear resistors summing to total_resistance; minimum 1 Ω end-stop resistance.',
    commonMistakes: ['Wiring wiper straight to supply when knob reaches 0 or 1.'],
  },
  inductor: {
    kind: 'inductor',
    name: 'Inductor',
    shortLabel: 'L',
    prefix: 'L',
    category: 'passive',
    supported: true,
    pins: [
      { id: 'a', label: 'A', dx: -36, dy: 0, role: 'passive' },
      { id: 'b', label: 'B', dx: 36, dy: 0, role: 'passive' },
    ],
    defaultProps: { inductance: 0.1, initial_current: 0 },
    propSchema: [
      { key: 'inductance', label: 'Inductance', type: 'number', unit: 'H', min: 1e-6, max: 100, step: 0.01 },
      { key: 'initial_current', label: 'Initial Current', type: 'number', unit: 'A', min: -10, max: 10, step: 0.01 },
    ],
    summary: 'Copper coil that stores energy in a magnetic field and opposes sudden current changes (τ = L / R).',
    typicalUse: 'RL transient circuits, filtering, and inductive kick demonstrations.',
    modelAssumptions: 'Backward Euler companion in Transient mode; 0.05 Ω winding resistance in DC mode.',
    commonMistakes: ['Putting an inductor directly across a DC voltage source without series resistance.'],
  },
  rgb_led: {
    kind: 'rgb_led',
    name: 'RGB LED (Common Cathode)',
    shortLabel: 'RGB',
    prefix: 'RGB',
    category: 'semiconductors',
    supported: true,
    pins: [
      { id: 'r', label: 'R', dx: -36, dy: -18, role: 'positive' },
      { id: 'g', label: 'G', dx: -36, dy: 0, role: 'positive' },
      { id: 'b', label: 'B', dx: -36, dy: 18, role: 'positive' },
      { id: 'cathode', label: 'K (−)', dx: 36, dy: 0, role: 'negative' },
    ],
    defaultProps: {},
    propSchema: [],
    summary: 'Tri-color LED combining Red (2.0 V), Green (2.2 V), and Blue (3.0 V) junctions on a shared cathode.',
    typicalUse: 'Color mixing from microcontroller GPIO pins.',
    modelAssumptions: 'Three independent Shockley LED models sharing the common cathode pin.',
    commonMistakes: ['Sharing a single resistor on cathode instead of separate resistors per R/G/B anode.'],
  },
  buzzer: {
    kind: 'buzzer',
    name: 'Active Buzzer',
    shortLabel: 'BUZ',
    prefix: 'BZ',
    category: 'actuators',
    supported: true,
    pins: [
      { id: 'pos', label: '+', dx: -36, dy: 0, role: 'positive' },
      { id: 'neg', label: '−', dx: 36, dy: 0, role: 'negative' },
    ],
    defaultProps: { resistance: 150, threshold_voltage: 2.0 },
    propSchema: [
      { key: 'resistance', label: 'Coil Resistance', type: 'number', unit: 'Ω', min: 10, max: 10000, step: 10 },
      { key: 'threshold_voltage', label: 'Trigger Voltage', type: 'number', unit: 'V', min: 0.5, max: 12, step: 0.5 },
    ],
    summary: 'Acoustic indicator that activates when forward voltage meets its trigger threshold.',
    typicalUse: 'Alarm outputs, continuity beepers, and microcontroller audio alerts.',
    modelAssumptions: 'Modeled as linear coil resistance; active indicator engages when V+ − V− >= threshold_voltage.',
    commonMistakes: ['Reversing polarity (+ and −).'],
  },
  dc_motor: {
    kind: 'dc_motor',
    name: 'DC Motor',
    shortLabel: 'M',
    prefix: 'M',
    category: 'actuators',
    supported: true,
    pins: [
      { id: 'pos', label: '+', dx: -36, dy: 0, role: 'positive' },
      { id: 'neg', label: '−', dx: 36, dy: 0, role: 'negative' },
    ],
    defaultProps: { armature_resistance: 24 },
    propSchema: [
      { key: 'armature_resistance', label: 'Armature Resistance', type: 'number', unit: 'Ω', min: 1, max: 1000, step: 1 },
    ],
    summary: 'Brushed DC motor whose 3D rotor spins proportionally to simulated armature current and direction.',
    typicalUse: 'Actuator demonstrations and polarity-reversal spin tests.',
    modelAssumptions: 'Steady-state resistive armature model (back-EMF omitted); rotor speed/direction reflects Rust branch current.',
    commonMistakes: ['Powering a low-resistance motor from a weak microcontroller GPIO pin instead of a power rail.'],
  },
};

export const COMPONENT_LIST = Object.values(COMPONENT_CATALOG);

export function createComponentInstance(
  kind: ComponentKind,
  existing: ComponentInstance[],
  x: number,
  y: number
): ComponentInstance {
  const spec = COMPONENT_CATALOG[kind];
  let idx = 1;
  const used = new Set(existing.map((c) => c.designator));
  while (used.has(`${spec.prefix}${idx}`)) {
    idx++;
  }
  return {
    id: `${kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    designator: `${spec.prefix}${idx}`,
    x,
    y,
    rotation: 0,
    properties: { ...spec.defaultProps },
  };
}

export function rotateOffset(dx: number, dy: number, rotation: number): { dx: number; dy: number } {
  const norm = ((rotation % 360) + 360) % 360;
  switch (norm) {
    case 90:
      return { dx: -dy, dy: dx };
    case 180:
      return { dx: -dx, dy: -dy };
    case 270:
      return { dx: dy, dy: -dx };
    default:
      return { dx, dy };
  }
}

export function getPinWorld2D(comp: ComponentInstance, pinId: string): { x: number; y: number } {
  const spec = COMPONENT_CATALOG[comp.kind];
  const pin = spec.pins.find((p) => p.id === pinId);
  if (!pin) return { x: comp.x, y: comp.y };
  const rot = rotateOffset(pin.dx, pin.dy, comp.rotation);
  return { x: comp.x + rot.dx, y: comp.y + rot.dy };
}

export function createBlankDocument(title = 'Untitled Circuit'): CircuitDocument {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    documentId: `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    createdAt: now,
    updatedAt: now,
    canvas: {
      gridSize: 20,
      snapToGrid: true,
      panX: 0,
      panY: 0,
      zoom: 1,
    },
    components: [],
    wires: [],
    junctions: [],
    netLabels: {},
    simulation: {
      mode: 'auto',
      durationS: 5,
      timestepS: 0.02,
      maxSamples: 2000,
    },
    notes: '',
    tags: [],
  };
}

export function formatEng(value: number, unit: string): string {
  if (!Number.isFinite(value)) return `— ${unit}`;
  const abs = Math.abs(value);
  if (abs === 0) return `0.00 ${unit}`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)} M${unit}`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(2)} k${unit}`;
  if (abs >= 1) return `${value.toFixed(2)} ${unit}`;
  if (abs >= 1e-3) return `${(value * 1e3).toFixed(2)} m${unit}`;
  if (abs >= 1e-6) return `${(value * 1e6).toFixed(2)} µ${unit}`;
  if (abs >= 1e-9) return `${(value * 1e9).toFixed(2)} n${unit}`;
  return `${value.toExponential(2)} ${unit}`;
}
