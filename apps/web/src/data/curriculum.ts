import { createComponentInstance } from './components';
import type { CircuitDocument, ComponentKind } from '../types/circuit';

export type Difficulty = 'beginner' | 'beginner-plus' | 'intermediate' | 'advanced';

export interface ProjectStep {
  id: string;
  title: string;
  instruction: string;
  explanation: string;
  hint: string;
  checkpointLabel: string;
  check: (doc: CircuitDocument, hasSimulated: boolean) => boolean;
}

export interface PracticeProject {
  id: string;
  number: number;
  title: string;
  difficulty: Difficulty;
  estimatedMinutes: number;
  goal: string;
  concepts: string[];
  requiredComponents: Array<{ type: ComponentKind; label: string; quantity: number }>;
  steps: ProjectStep[];
  validatorId: string;
  explainSummary: string;
  recommendedMode: 'dc' | 'transient' | 'logic';
}

export interface ChallengeDefinition {
  id: string;
  number: number;
  title: string;
  difficulty: Difficulty;
  estimatedMinutes: number;
  whatItDoes: string;
  whyItMatters: string;
  learningObjectives: string[];
  requiredComponents: Array<{ type: ComponentKind; label: string; quantity?: number }>;
  buildBrief: string;
  suggestedSteps: string[];
  hints: string[];
  testConditions: string;
  passCriteria: string[];
  validatorId: string;
  availability: 'available' | 'coming-soon';
  comingSoonReason?: string;
  recommendedMode: 'dc' | 'transient' | 'logic';
  rubrics?: Array<{ id: string; title: string; description: string }>;
}

const hasKind = (doc: CircuitDocument, kind: ComponentKind, count = 1) =>
  doc.components.filter((c) => c.kind === kind).length >= count;

const hasWiredLoop = (doc: CircuitDocument, minWires: number) => doc.wires.length >= minWires;

export const PRACTICE_PROJECTS: PracticeProject[] = [
  {
    id: 'practice-01',
    number: 1,
    title: 'Light Up an LED',
    difficulty: 'beginner',
    estimatedMinutes: 10,
    goal: 'Build a basic DC circuit with a current-limiting resistor that safely lights an LED.',
    concepts: ['Closed circuit', 'Polarity (Anode/Cathode)', 'Voltage source', 'Current limiting'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Voltage Source (5 V)', quantity: 1 },
      { type: 'resistor', label: 'Resistor (220 Ω)', quantity: 1 },
      { type: 'led', label: 'LED Indicator', quantity: 1 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
    ],
    validatorId: 'practice-01-led',
    recommendedMode: 'dc',
    explainSummary:
      'The series resistor limits LED current to a safe level (~13 mA at 5 V). Reversing the LED blocks normal forward conduction.',
    steps: [
      {
        id: 'p1-s1',
        title: 'Place and set a 5 V DC Source',
        instruction: 'Add a DC Voltage Source to the 3D workbench and verify its voltage is 5 V.',
        explanation: 'A DC source establishes a fixed potential difference (pressure) to push charge around the loop.',
        hint: 'Click "DC Voltage Source" in the left library, then check Voltage = 5 V in the Inspector.',
        checkpointLabel: 'DC Source placed at 5 V',
        check: (doc) =>
          doc.components.some(
            (c) => c.kind === 'dc_voltage_source' && Math.abs(Number(c.properties.voltage ?? 0) - 5) <= 0.2
          ),
      },
      {
        id: 'p1-s2',
        title: 'Place a 220 Ω Resistor',
        instruction: 'Add a Resistor and set its resistance to 220 Ω in the Inspector.',
        explanation: 'Without a resistor, an LED across 5 V draws destructive current. 220 Ω limits current to ~13.6 mA.',
        hint: 'Select the resistor and type 220 in the Resistance (Ω) field.',
        checkpointLabel: 'Resistor set to 220 Ω',
        check: (doc) =>
          doc.components.some(
            (c) => c.kind === 'resistor' && Math.abs(Number(c.properties.resistance ?? 0) - 220) <= 20
          ),
      },
      {
        id: 'p1-s3',
        title: 'Place an LED and Ground',
        instruction: 'Add an LED Indicator (note Anode + and Cathode −) and a Ground Reference.',
        explanation: 'LEDs are polarized: current enters the Anode (+) and exits the Cathode (−) toward 0 V Ground.',
        hint: 'Place both LED and Ground from the component palette.',
        checkpointLabel: 'LED and Ground placed',
        check: (doc) => hasKind(doc, 'led') && hasKind(doc, 'ground'),
      },
      {
        id: 'p1-s4',
        title: 'Wire the closed series loop',
        instruction: 'Wire Source(+) → Resistor → LED Anode, then LED Cathode → Source(−) and Source(−) → Ground.',
        explanation: 'A complete closed loop allows steady current to flow from + through the load back to 0 V.',
        hint: 'Switch to Wire mode (W) or click any terminal pin, then click the target pin to connect.',
        checkpointLabel: 'Closed path wired (4+ wires)',
        check: (doc) => hasWiredLoop(doc, 4),
      },
      {
        id: 'p1-s5',
        title: 'Run simulation and verify',
        instruction: 'Click Run Simulation to calculate node voltages and LED current, then press Check My Circuit.',
        explanation: 'The Rust MNA + Shockley LED solver computes ~13.6 mA forward current and lights the 3D LED.',
        hint: 'Press Run Simulation (Space or Run button) and click Check My Circuit.',
        checkpointLabel: 'Simulation executed',
        check: (_doc, hasSim) => hasSim,
      },
    ],
  },
  {
    id: 'practice-02',
    number: 2,
    title: 'Build a Voltage Divider',
    difficulty: 'beginner',
    estimatedMinutes: 12,
    goal: 'Produce a 5.0 V midpoint output from a 10 V supply using two equal resistors.',
    concepts: ['Series resistors', 'Node voltage', 'Divider ratio', 'Unloaded measurement'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Source (10 V)', quantity: 1 },
      { type: 'resistor', label: 'Two 1 kΩ Resistors', quantity: 2 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
      { type: 'voltage_probe', label: 'Voltage Probe', quantity: 1 },
    ],
    validatorId: 'practice-02-divider',
    recommendedMode: 'dc',
    explainSummary:
      'Equal series resistors divide the total supply voltage evenly: Vout = Vin × R2 / (R1 + R2) = 5.0 V.',
    steps: [
      {
        id: 'p2-s1',
        title: 'Place a 10 V Source and Ground',
        instruction: 'Place a DC Voltage Source set to 10 V and a Ground Reference.',
        explanation: '10 V gives an easy mental ratio so a 50% divider yields exactly 5 V.',
        hint: 'Set Voltage = 10 in the Inspector.',
        checkpointLabel: '10 V source and Ground placed',
        check: (doc) =>
          hasKind(doc, 'ground') &&
          doc.components.some(
            (c) => c.kind === 'dc_voltage_source' && Math.abs(Number(c.properties.voltage ?? 0) - 10) <= 0.2
          ),
      },
      {
        id: 'p2-s2',
        title: 'Place two 1 kΩ Resistors',
        instruction: 'Place two Resistors (both default to 1000 Ω / 1 kΩ).',
        explanation: 'Identical resistances produce equal voltage drops across each resistor.',
        hint: 'Add two Resistors from the Passive category.',
        checkpointLabel: 'Two 1 kΩ resistors placed',
        check: (doc) => hasKind(doc, 'resistor', 2),
      },
      {
        id: 'p2-s3',
        title: 'Wire resistors in series and probe midpoint',
        instruction: 'Wire V(+) → R1 → R2 → V(−)/GND, and connect a Voltage Probe to the node between R1 and R2.',
        explanation: 'A high-impedance Voltage Probe reads the midpoint potential without loading down the divider.',
        hint: 'Wire Voltage Probe `in` to R1 pin B or R2 pin A.',
        checkpointLabel: 'Divider and Voltage Probe wired',
        check: (doc) => hasKind(doc, 'voltage_probe') && hasWiredLoop(doc, 4),
      },
      {
        id: 'p2-s4',
        title: 'Run DC simulation and verify 5.0 V',
        instruction: 'Run Simulation and check that your midpoint Voltage Probe reads ~5.00 V.',
        explanation: 'Half of 10 V drops across R1, leaving 5.00 V at the midpoint relative to Ground.',
        hint: 'Press Run and then Check My Circuit.',
        checkpointLabel: 'Simulation executed',
        check: (_doc, hasSim) => hasSim,
      },
    ],
  },
  {
    id: 'practice-03',
    number: 3,
    title: 'Series and Parallel',
    difficulty: 'beginner',
    estimatedMinutes: 15,
    goal: 'Compare series and parallel resistor current paths using current probes.',
    concepts: ['Equivalent resistance', 'Branch currents', 'Kirchhoff Current Law'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Source (10 V)', quantity: 1 },
      { type: 'resistor', label: 'Three 1 kΩ Resistors', quantity: 3 },
      { type: 'current_probe', label: 'Current Probe(s)', quantity: 1 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
    ],
    validatorId: 'practice-03-series-parallel',
    recommendedMode: 'dc',
    explainSummary:
      'Adding a 1 kΩ branch in parallel with a 2 kΩ series pair drops equivalent resistance from 2 kΩ to 667 Ω, tripling total current from 5 mA to 15 mA.',
    steps: [
      {
        id: 'p3-s1',
        title: 'Place 10 V Source, Ground, and 3 Resistors',
        instruction: 'Place a 10 V DC Source, Ground, three 1 kΩ Resistors, and at least one Current Probe.',
        explanation: 'Two 1 kΩ resistors in series give 2 kΩ; a third 1 kΩ resistor in parallel lowers total resistance.',
        hint: 'Place V1 (10 V), GND1, R1, R2, R3 (all 1000 Ω), and CP1.',
        checkpointLabel: 'Components placed',
        check: (doc) =>
          hasKind(doc, 'dc_voltage_source') &&
          hasKind(doc, 'ground') &&
          hasKind(doc, 'resistor', 3) &&
          hasKind(doc, 'current_probe', 1),
      },
      {
        id: 'p3-s2',
        title: 'Wire series pair + parallel branch',
        instruction: 'Wire V(+) → CP1 → node, then branch 1: R1→R2→GND and branch 2: R3→GND (with V(−)→GND).',
        explanation: 'Current splits at the top node: 5 mA flows through the 2 kΩ series branch and 10 mA through the 1 kΩ branch.',
        hint: 'Use a Junction (or wire directly to pins) to split into the two branches.',
        checkpointLabel: 'Series + parallel branches wired',
        check: (doc) => hasWiredLoop(doc, 6),
      },
      {
        id: 'p3-s3',
        title: 'Run simulation and inspect currents',
        instruction: 'Run Simulation, compare total source current (~15 mA) to branch currents, and verify.',
        explanation: 'Total current equals the sum of parallel branch currents: 5 mA + 10 mA = 15 mA.',
        hint: 'Inspect component currents in the 3D overlay or Measurements panel.',
        checkpointLabel: 'Simulation executed',
        check: (_doc, hasSim) => hasSim,
      },
    ],
  },
  {
    id: 'practice-04',
    number: 4,
    title: 'Capacitor Charge and Discharge',
    difficulty: 'beginner-plus',
    estimatedMinutes: 18,
    goal: 'Observe exponential RC charging and discharging curves with τ = R × C.',
    concepts: ['Capacitance', 'Time constant τ = RC', 'Transient response', 'Stored energy'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Source (5 V)', quantity: 1 },
      { type: 'resistor', label: 'Resistor (10 kΩ)', quantity: 1 },
      { type: 'capacitor', label: 'Capacitor (100 µF)', quantity: 1 },
      { type: 'spdt_switch', label: 'SPDT Switch (or Switch)', quantity: 1 },
      { type: 'voltage_probe', label: 'Voltage Probe', quantity: 1 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
    ],
    validatorId: 'practice-04-rc',
    recommendedMode: 'transient',
    explainSummary:
      'A 10 kΩ resistor and 100 µF capacitor give τ = 1.0 s. After 1 τ, capacitor voltage reaches ~63.2% of supply during charging (or decays to ~36.8% during discharge).',
    steps: [
      {
        id: 'p4-s1',
        title: 'Place 5 V Source, 10 kΩ Resistor, and 100 µF Capacitor',
        instruction: 'Place a 5 V DC Source, a Resistor set to 10000 Ω, a Capacitor (default 100 µF), and Ground.',
        explanation: 'R × C = 10,000 × 0.0001 = 1.0 second time constant, ideal for watching on the oscilloscope.',
        hint: 'Set R1 Resistance to 10000 Ω.',
        checkpointLabel: 'RC components configured',
        check: (doc) =>
          hasKind(doc, 'dc_voltage_source') &&
          hasKind(doc, 'capacitor') &&
          hasKind(doc, 'ground') &&
          doc.components.some(
            (c) => c.kind === 'resistor' && Math.abs(Number(c.properties.resistance ?? 0) - 10000) <= 1000
          ),
      },
      {
        id: 'p4-s2',
        title: 'Add SPDT Switch and Voltage Probe',
        instruction: 'Place an SPDT Switch (to select Charge from V+ or Discharge to GND) and a Voltage Probe on the capacitor.',
        explanation: 'An SPDT switch safely alternates the RC input between +5 V and 0 V without shorting the source.',
        hint: 'Wire V(+) → SW.a, GND → SW.b, SW.com → R1 → C1 → GND, and Voltage Probe on C1(+).',
        checkpointLabel: 'Switch and probe placed & wired',
        check: (doc) =>
          (hasKind(doc, 'spdt_switch') || hasKind(doc, 'switch')) &&
          hasKind(doc, 'voltage_probe') &&
          hasWiredLoop(doc, 5),
      },
      {
        id: 'p4-s3',
        title: 'Run Transient Simulation & inspect Oscilloscope',
        instruction: 'Switch Simulation Mode to Transient (5 s duration, 0.02 s step), run it, and observe the curve!',
        explanation: 'Try setting SPDT auto_toggle_time = 2.5 s to watch both charging and discharging in a single trace.',
        hint: 'Open the Oscilloscope drawer at the bottom to inspect the exponential curve, then click Check My Circuit.',
        checkpointLabel: 'Transient simulation executed',
        check: (_doc, hasSim) => hasSim,
      },
    ],
  },
  {
    id: 'practice-05',
    number: 5,
    title: 'Logic Gate Lab',
    difficulty: 'beginner-plus',
    estimatedMinutes: 15,
    goal: 'Build and test a two-input AND gate across all four truth-table combinations.',
    concepts: ['Boolean inputs', 'AND logic', 'Truth tables', 'Digital probes'],
    requiredComponents: [
      { type: 'logic_input', label: 'Two Logic Inputs', quantity: 2 },
      { type: 'and_gate', label: 'AND Gate', quantity: 1 },
      { type: 'logic_probe', label: 'Logic Probe', quantity: 1 },
    ],
    validatorId: 'practice-05-logic',
    recommendedMode: 'logic',
    explainSummary:
      'An AND gate outputs HIGH (1) only when every input is HIGH (1). The validator sweeps all 4 combinations automatically.',
    steps: [
      {
        id: 'p5-s1',
        title: 'Place two Logic Inputs, an AND Gate, and a Logic Probe',
        instruction: 'Add two Logic Inputs, one AND Gate, and one Logic Probe to the workbench.',
        explanation: 'Digital components evaluate discrete 0/1 Boolean states rather than continuous analog voltages.',
        hint: 'Find Logic Input, AND Gate, and Logic Probe in the Digital category.',
        checkpointLabel: 'Digital parts placed',
        check: (doc) =>
          hasKind(doc, 'logic_input', 2) && hasKind(doc, 'and_gate') && hasKind(doc, 'logic_probe'),
      },
      {
        id: 'p5-s2',
        title: 'Wire inputs → AND gate → Logic Probe',
        instruction: 'Wire IN1 → AND(a), IN2 → AND(b), and AND(out) → Logic Probe.',
        explanation: 'Each input drives one terminal of the AND gate; the probe observes the gate output.',
        hint: 'Make 3 clean pin-to-pin connections.',
        checkpointLabel: 'Gate wired',
        check: (doc) => hasWiredLoop(doc, 3),
      },
      {
        id: 'p5-s3',
        title: 'Test states and verify truth table',
        instruction: 'Toggle the Logic Inputs in the Inspector, run Simulation, then click Check My Circuit.',
        explanation: 'The Rust digital engine tests all four input pairs (0,0), (0,1), (1,0), (1,1).',
        hint: 'Run Simulation and press Check My Circuit.',
        checkpointLabel: 'Simulation executed',
        check: (_doc, hasSim) => hasSim,
      },
    ],
  },
];

export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: 'challenge-01',
    number: 1,
    title: 'The Safe LED Circuit',
    difficulty: 'beginner',
    estimatedMinutes: 10,
    whatItDoes: 'Powers an LED safely from a 9 V supply using a properly sized current-limiting resistor.',
    whyItMatters: 'Connecting an LED straight to a 9 V battery destroys it immediately. Resistor sizing is the first practical hardware skill.',
    learningObjectives: ['Calculate series current limiting', 'Observe LED polarity', 'Form a grounded closed loop'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Source (9 V)', quantity: 1 },
      { type: 'resistor', label: 'Current-Limiting Resistor', quantity: 1 },
      { type: 'led', label: 'LED Indicator', quantity: 1 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
    ],
    buildBrief: 'Design an LED indicator powered by a 9 V DC source so the LED conducts safely between 3 mA and 25 mA.',
    suggestedSteps: [
      'Place a DC Voltage Source set to 9 V and a Ground.',
      'Choose a resistor (e.g. 470 Ω gives (9 − 2) / 470 ≈ 14.9 mA).',
      'Wire LED with Anode toward + and Cathode toward −/GND.',
    ],
    hints: ['Never wire an LED directly across 9 V.', 'If current is 0 mA, check if the LED is wired backward.'],
    testConditions: 'DC operating point solved at 9 V supply.',
    passCriteria: ['Valid closed loop with Ground', 'LED forward-biased (Anode > Cathode)', 'Series resistor >= 100 Ω', 'LED current between 3.0 mA and 25.0 mA'],
    validatorId: 'challenge-01-safe-led',
    availability: 'available',
    recommendedMode: 'dc',
  },
  {
    id: 'challenge-02',
    number: 2,
    title: 'Design a 5 V Divider',
    difficulty: 'beginner',
    estimatedMinutes: 10,
    whatItDoes: 'Generates an accurate 5.0 V reference voltage from a 10 V supply.',
    whyItMatters: 'Voltage dividers scale sensor signals and create reference voltages across analog electronics.',
    learningObjectives: ['Apply voltage divider equation', 'Measure intermediate node potential'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Source (10 V)', quantity: 1 },
      { type: 'resistor', label: '2 Resistors', quantity: 2 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
      { type: 'voltage_probe', label: 'Voltage Probe', quantity: 1 },
    ],
    buildBrief: 'Build an unloaded two-resistor divider powered by 10 V whose Voltage Probe reads 4.80–5.20 V.',
    suggestedSteps: ['Connect two equal resistors in series from 10 V to Ground.', 'Attach Voltage Probe to their shared midpoint.'],
    hints: ['Any equal pair like 1 kΩ + 1 kΩ or 4.7 kΩ + 4.7 kΩ yields 5.00 V.'],
    testConditions: 'DC operating point with unloaded midpoint probe.',
    passCriteria: ['10 V source and Ground present', 'At least 2 resistors wired in series', 'Probe voltage within 4.80–5.20 V'],
    validatorId: 'challenge-02-5v-divider',
    availability: 'available',
    recommendedMode: 'dc',
  },
  {
    id: 'challenge-03',
    number: 3,
    title: 'The Parallel Power-Up',
    difficulty: 'beginner',
    estimatedMinutes: 15,
    whatItDoes: 'Feeds two parallel resistive loads from one source and verifies inverse current sharing.',
    whyItMatters: 'Parallel rails power multiple subsystems at the same voltage while drawing currents inversely proportional to resistance.',
    learningObjectives: ['Wire parallel branches across shared rails', 'Measure branch currents with Current Probes'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Voltage Source', quantity: 1 },
      { type: 'resistor', label: '1 kΩ & 2 kΩ Resistors', quantity: 2 },
      { type: 'current_probe', label: 'Current Probe(s)', quantity: 1 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
    ],
    buildBrief: 'Power a 1 kΩ branch and a 2 kΩ branch in parallel from a DC source, including at least one Current Probe.',
    suggestedSteps: ['Connect both 1 kΩ and 2 kΩ resistors across the same supply and ground rails.', 'Insert Current Probe(s) in series to observe currents.'],
    hints: ['At 10 V, 1 kΩ draws 10 mA and 2 kΩ draws 5 mA (2:1 ratio).'],
    testConditions: 'DC operating point across parallel resistive branches.',
    passCriteria: ['Active 1 kΩ and 2 kΩ parallel branches', 'I_1k / I_2k ratio within 2.0 ± 0.15', 'Current probe included'],
    validatorId: 'challenge-03-parallel-power',
    availability: 'available',
    recommendedMode: 'dc',
  },
  {
    id: 'challenge-04',
    number: 4,
    title: 'RC Timing Beacon',
    difficulty: 'intermediate',
    estimatedMinutes: 18,
    whatItDoes: 'Delays a voltage threshold crossing using an RC charging network.',
    whyItMatters: 'RC timing creates power-on resets, debounce filters, and analog delay circuits.',
    learningObjectives: ['Design an RC time constant τ = RC', 'Analyze transient waveforms'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Voltage Source (5 V)', quantity: 1 },
      { type: 'resistor', label: 'Resistor', quantity: 1 },
      { type: 'capacitor', label: 'Capacitor', quantity: 1 },
      { type: 'voltage_probe', label: 'Voltage Probe', quantity: 1 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
    ],
    buildBrief: 'Build an RC charging circuit starting at 0 V whose Voltage Probe crosses 3.0 V between 0.5 s and 2.5 s.',
    suggestedSteps: ['Use a 5 V source with R and C wired in series to Ground.', 'Put Voltage Probe at the resistor-capacitor node.', 'Run Transient mode (5 s duration).'],
    hints: ['With 5 V, 10 kΩ × 100 µF (τ = 1.0 s) crosses 3.0 V around t = 0.92 s!'],
    testConditions: 'Backward Euler transient simulation over 5 s.',
    passCriteria: ['Transient simulation succeeds', 'Voltage Probe crosses 3.0 V within 0.5 s to 2.5 s'],
    validatorId: 'challenge-04-rc-beacon',
    availability: 'available',
    recommendedMode: 'transient',
  },
  {
    id: 'challenge-05',
    number: 5,
    title: 'The Logic Lock',
    difficulty: 'beginner-plus',
    estimatedMinutes: 15,
    whatItDoes: 'Unlocks a digital output only for the exact key combination IN1 = 1 and IN2 = 0.',
    whyItMatters: 'Combining basic gates synthesizes arbitrary Boolean conditions used in decoders and safety interlocks.',
    learningObjectives: ['Synthesize A AND (NOT B)', 'Verify full 4-row truth table'],
    requiredComponents: [
      { type: 'logic_input', label: 'Two Logic Inputs', quantity: 2 },
      { type: 'not_gate', label: 'NOT Gate', quantity: 1 },
      { type: 'and_gate', label: 'AND Gate', quantity: 1 },
      { type: 'logic_probe', label: 'Logic Probe', quantity: 1 },
    ],
    buildBrief: 'Wire two Logic Inputs through logic gates to a Logic Probe so output is HIGH (1) exclusively when IN1 = 1 and IN2 = 0.',
    suggestedSteps: ['Invert IN2 with a NOT gate.', 'Feed IN1 and the inverted IN2 into an AND gate.', 'Connect output to Logic Probe.'],
    hints: ['The validator automatically tests all 4 input states (0,0), (0,1), (1,0), (1,1).'],
    testConditions: 'Automated 4-state exhaustive Boolean sweep.',
    passCriteria: ['(0,0)->0, (0,1)->0, (1,0)->1, (1,1)->0'],
    validatorId: 'challenge-05-logic-lock',
    availability: 'available',
    recommendedMode: 'logic',
  },
  {
    id: 'challenge-06',
    number: 6,
    title: 'The Blinking Signal',
    difficulty: 'intermediate',
    estimatedMinutes: 15,
    whatItDoes: 'Generates a periodic pulse train at 2 Hz with a 30% duty cycle.',
    whyItMatters: 'Pulse-width modulation (PWM) and clock timing govern LED dimming, motors, and digital systems.',
    learningObjectives: ['Relate frequency and period (T = 1/f)', 'Interpret duty cycle on oscilloscope'],
    requiredComponents: [
      { type: 'clock_source', label: 'Clock / Pulse Source', quantity: 1 },
      { type: 'logic_probe', label: 'Logic Probe', quantity: 1 },
    ],
    buildBrief: 'Configure a Clock Source to 2.0 Hz (0.50 s period) and 30% (0.30) duty cycle, wired to a Logic Probe.',
    suggestedSteps: ['Place a Clock Source and Logic Probe.', 'Set Frequency = 2 Hz and Duty Cycle = 0.30.', 'Run Logic simulation and view waveform.'],
    hints: ['Ensure Simulation Timestep is <= 0.01 s so edges are resolved cleanly.'],
    testConditions: 'Digital waveform capture over >= 2.0 s.',
    passCriteria: ['Measured period 0.44–0.56 s', 'Measured duty cycle 22%–38%'],
    validatorId: 'challenge-06-blinking-signal',
    availability: 'available',
    recommendedMode: 'logic',
  },
  {
    id: 'challenge-07',
    number: 7,
    title: 'The Power Budget',
    difficulty: 'intermediate',
    estimatedMinutes: 15,
    whatItDoes: 'Delivers power to a multi-branch resistive circuit without exceeding a strict 50 mW ceiling.',
    whyItMatters: 'Battery-powered embedded devices require strict power budgeting using Ohm’s law (P = V² / R).',
    learningObjectives: ['Compute total source power', 'Balance multi-branch resistance for low power'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Source (>= 5 V)', quantity: 1 },
      { type: 'resistor', label: '2+ Resistors', quantity: 2 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
    ],
    buildBrief: 'Design a circuit powered by at least 5 V with at least 2 active resistor branches while keeping total source power <= 50 mW.',
    suggestedSteps: ['For 5 V, total equivalent resistance must be >= 500 Ω (P = 25 / 500 = 50 mW).', 'Use e.g. two 1.5 kΩ parallel branches or series-parallel resistors.'],
    hints: ['Check total source power in the Measurements panel.'],
    testConditions: 'DC operating point power audit.',
    passCriteria: ['Supply >= 5 V', '>= 2 active resistor branches', '0 < Total source power <= 50.0 mW'],
    validatorId: 'challenge-07-power-budget',
    availability: 'available',
    recommendedMode: 'dc',
  },
  {
    id: 'challenge-08',
    number: 8,
    title: 'The Sensor Threshold',
    difficulty: 'intermediate',
    estimatedMinutes: 20,
    whatItDoes: 'Converts a changing sensor resistance into a voltage swing that crosses a 2.5 V threshold.',
    whyItMatters: 'Light sensors (LDRs) and thermistors sit inside voltage dividers to trigger digital thresholds.',
    learningObjectives: ['Design a resistive sensor divider', 'Verify threshold crossing across two scenarios'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'DC Source (5 V)', quantity: 1 },
      { type: 'resistor', label: 'Reference Resistor', quantity: 1 },
      { type: 'sensor_resistor', label: 'Sensor Resistor', quantity: 1 },
      { type: 'threshold_probe', label: 'Threshold Probe (2.5 V)', quantity: 1 },
      { type: 'ground', label: 'Ground Reference', quantity: 1 },
    ],
    buildBrief: 'Wire a divider with a Resistor and a Sensor Resistor (low = 1 kΩ, high = 10 kΩ) so the midpoint Threshold Probe crosses 2.5 V between states.',
    suggestedSteps: ['Set V1 = 5 V.', 'Use a ~3.3 kΩ fixed resistor on top and Sensor Resistor on bottom (or vice versa).', 'Connect Threshold Probe (2.5 V) to the midpoint.'],
    hints: ['At 1 kΩ with 3.3 kΩ top resistor: 5 × 1 / 4.3 = 1.16 V (< 2.5 V). At 10 kΩ: 5 × 10 / 13.3 = 3.76 V (> 2.5 V).'],
    testConditions: 'Automated two-scenario DC sweep across Low-R and High-R states.',
    passCriteria: ['Both scenarios solve cleanly', 'Midpoint sits cleanly below 2.2 V in one state and above 2.8 V in the other'],
    validatorId: 'challenge-08-sensor-threshold',
    availability: 'available',
    recommendedMode: 'dc',
  },
  {
    id: 'challenge-09',
    number: 9,
    title: 'The LED Traffic Controller',
    difficulty: 'advanced',
    estimatedMinutes: 22,
    whatItDoes: 'Sequences Red, Green, and Yellow indicators in a repeating traffic cycle.',
    whyItMatters: 'Finite-state machines synchronize timed sequential outputs in real-world controllers.',
    learningObjectives: ['Drive sequential state transitions from a clock', 'Verify ordered mutually-exclusive outputs'],
    requiredComponents: [
      { type: 'clock_source', label: 'Clock Source', quantity: 1 },
      { type: 'traffic_sequencer', label: 'Sequence Controller', quantity: 1 },
      { type: 'led', label: '3 Indicators (LEDs or Logic Probes)', quantity: 3 },
    ],
    buildBrief: 'Connect a Clock Source to the transparent Sequence Controller and drive three separate indicators (Red, Green, Yellow) in repeating R → G → Y order.',
    suggestedSteps: ['Place Clock Source (1 Hz), Sequence Controller, and 3 LEDs or Logic Probes.', 'Wire CLK → SEQ.clk, and wire SEQ.red, SEQ.green, SEQ.yellow to separate indicators.'],
    hints: ['Keep sequence property set to `red,green,yellow` and run simulation for >= 4 s.'],
    testConditions: 'Digital cycle evaluation over >= 4 seconds.',
    passCriteria: ['All 3 outputs wired to indicators', 'Observed cycle includes R -> G -> Y mutually exclusively'],
    validatorId: 'challenge-09-traffic-controller',
    availability: 'available',
    recommendedMode: 'logic',
  },
  {
    id: 'challenge-10',
    number: 10,
    title: 'Design Your Own Mini Circuit',
    difficulty: 'advanced',
    estimatedMinutes: 25,
    whatItDoes: 'Allows you to design, simulate, and document an original circuit against a chosen deterministic engineering rubric.',
    whyItMatters: 'Real engineering combines component selection, simulation verification, and clear design documentation.',
    learningObjectives: ['Translate an engineering specification into a working circuit', 'Document assumptions and measured behavior'],
    requiredComponents: [
      { type: 'dc_voltage_source', label: 'Chosen from supported library' },
      { type: 'resistor', label: 'Supporting passive / digital parts' },
    ],
    buildBrief: 'Select one of the published deterministic rubrics below, build a circuit that meets it, give your project a custom Title, and write a Design Note (>= 12 characters).',
    suggestedSteps: ['Pick a rubric in the brief panel.', 'Build and simulate your circuit.', 'Add a descriptive project Title and Design Note, then click Check My Circuit.'],
    hints: ['Use the Project Title box in the top bar and the Design Notes input in the Inspector/Challenge rail.'],
    testConditions: 'Deterministic rubric simulation + documentation audit.',
    passCriteria: ['Selected engineering rubric passes simulation', 'Custom project title and design note (>= 12 chars) saved'],
    validatorId: 'challenge-10-mini-circuit',
    availability: 'available',
    recommendedMode: 'dc',
    rubrics: [
      { id: 'regulated_divider', title: '3.3 V Reference Divider', description: 'Deliver 3.05–3.55 V to a Voltage Probe from a >= 5 V supply.' },
      { id: 'dual_led_indicator', title: 'Dual Safe LED Indicator', description: 'Light 2 LEDs simultaneously, each conducting safely between 2 mA and 25 mA.' },
      { id: 'xor_guard', title: '2-Input Parity / XOR Guard', description: 'Build a 2-input digital circuit matching XOR truth table across all 4 states.' },
    ],
  },
];

export function createStarterTemplate(
  kind:
    | 'blank'
    | 'battery_resistor'
    | 'divider'
    | 'rc_transient'
    | 'logic_and'
    | 'arduino_blink'
    | 'esp32_dac'
    | 'pico_rgb'
    | 'breadboard_motor'
): CircuitDocument {
  const now = new Date().toISOString();
  const titles: Record<typeof kind, string> = {
    blank: 'Untitled Circuit',
    battery_resistor: '5 V Battery & Resistor Loop',
    divider: '10 V Voltage Divider',
    rc_transient: 'RC Charge Transient (τ = 1 s)',
    logic_and: 'AND Gate Logic Lab',
    arduino_blink: 'Arduino Uno Blink + LED',
    esp32_dac: 'ESP32 DAC + Potentiometer',
    pico_rgb: 'Raspberry Pi Pico RGB Chaser',
    breadboard_motor: 'Breadboard + Motor + Buzzer',
  };
  const base: CircuitDocument = {
    schemaVersion: 1,
    documentId: `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: titles[kind],
    createdAt: now,
    updatedAt: now,
    canvas: { gridSize: 20, snapToGrid: true, panX: 0, panY: 0, zoom: 1 },
    components: [],
    wires: [],
    junctions: [],
    netLabels: {},
    simulation: {
      mode:
        kind === 'rc_transient' || kind === 'arduino_blink' || kind === 'esp32_dac' || kind === 'pico_rgb'
          ? 'transient'
          : kind === 'logic_and'
            ? 'logic'
            : 'auto',
      durationS: 5,
      timestepS: 0.05,
      maxSamples: 2000,
    },
    notes: '',
    tags: [],
  };

  if (kind === 'blank') return base;

  if (kind === 'battery_resistor') {
    const v1 = createComponentInstance('dc_voltage_source', [], -100, 0);
    v1.properties.voltage = 5;
    const r1 = createComponentInstance('resistor', [v1], 100, 0);
    r1.properties.resistance = 1000;
    const g1 = createComponentInstance('ground', [v1, r1], 0, 100);
    base.components = [v1, r1, g1];
    base.wires = [
      { id: 'w1', from: { type: 'pin', componentId: v1.id, pinId: 'pos' }, to: { type: 'pin', componentId: r1.id, pinId: 'a' }, points: [] },
      { id: 'w2', from: { type: 'pin', componentId: r1.id, pinId: 'b' }, to: { type: 'pin', componentId: v1.id, pinId: 'neg' }, points: [] },
      { id: 'w3', from: { type: 'pin', componentId: v1.id, pinId: 'neg' }, to: { type: 'pin', componentId: g1.id, pinId: 'gnd' }, points: [] },
    ];
  } else if (kind === 'divider') {
    const v1 = createComponentInstance('dc_voltage_source', [], -140, 0);
    v1.properties.voltage = 10;
    const r1 = createComponentInstance('resistor', [v1], 0, -60);
    const r2 = createComponentInstance('resistor', [v1, r1], 0, 60);
    const vp = createComponentInstance('voltage_probe', [v1, r1, r2], 140, 0);
    const g1 = createComponentInstance('ground', [v1, r1, r2, vp], -140, 120);
    base.components = [v1, r1, r2, vp, g1];
    base.wires = [
      { id: 'w1', from: { type: 'pin', componentId: v1.id, pinId: 'pos' }, to: { type: 'pin', componentId: r1.id, pinId: 'a' }, points: [] },
      { id: 'w2', from: { type: 'pin', componentId: r1.id, pinId: 'b' }, to: { type: 'pin', componentId: r2.id, pinId: 'a' }, points: [] },
      { id: 'w3', from: { type: 'pin', componentId: r2.id, pinId: 'a' }, to: { type: 'pin', componentId: vp.id, pinId: 'in' }, points: [] },
      { id: 'w4', from: { type: 'pin', componentId: r2.id, pinId: 'b' }, to: { type: 'pin', componentId: v1.id, pinId: 'neg' }, points: [] },
      { id: 'w5', from: { type: 'pin', componentId: v1.id, pinId: 'neg' }, to: { type: 'pin', componentId: g1.id, pinId: 'gnd' }, points: [] },
    ];
  } else if (kind === 'rc_transient') {
    const v1 = createComponentInstance('dc_voltage_source', [], -160, 0);
    v1.properties.voltage = 5;
    const r1 = createComponentInstance('resistor', [v1], -20, -40);
    r1.properties.resistance = 10000;
    const c1 = createComponentInstance('capacitor', [v1, r1], 120, -40);
    c1.properties.capacitance = 100e-6;
    const vp = createComponentInstance('voltage_probe', [v1, r1, c1], 180, -100);
    const g1 = createComponentInstance('ground', [v1, r1, c1, vp], 0, 100);
    base.components = [v1, r1, c1, vp, g1];
    base.wires = [
      { id: 'w1', from: { type: 'pin', componentId: v1.id, pinId: 'pos' }, to: { type: 'pin', componentId: r1.id, pinId: 'a' }, points: [] },
      { id: 'w2', from: { type: 'pin', componentId: r1.id, pinId: 'b' }, to: { type: 'pin', componentId: c1.id, pinId: 'a' }, points: [] },
      { id: 'w3', from: { type: 'pin', componentId: c1.id, pinId: 'a' }, to: { type: 'pin', componentId: vp.id, pinId: 'in' }, points: [] },
      { id: 'w4', from: { type: 'pin', componentId: c1.id, pinId: 'b' }, to: { type: 'pin', componentId: g1.id, pinId: 'gnd' }, points: [] },
      { id: 'w5', from: { type: 'pin', componentId: v1.id, pinId: 'neg' }, to: { type: 'pin', componentId: g1.id, pinId: 'gnd' }, points: [] },
    ];
  } else if (kind === 'logic_and') {
    const in1 = createComponentInstance('logic_input', [], -140, -40);
    in1.properties.state = 1;
    in1.properties.label = 'A';
    const in2 = createComponentInstance('logic_input', [in1], -140, 40);
    in2.properties.state = 1;
    in2.properties.label = 'B';
    const gate = createComponentInstance('and_gate', [in1, in2], 0, 0);
    const lp = createComponentInstance('logic_probe', [in1, in2, gate], 140, 0);
    base.components = [in1, in2, gate, lp];
    base.wires = [
      { id: 'w1', from: { type: 'pin', componentId: in1.id, pinId: 'out' }, to: { type: 'pin', componentId: gate.id, pinId: 'a' }, points: [] },
      { id: 'w2', from: { type: 'pin', componentId: in2.id, pinId: 'out' }, to: { type: 'pin', componentId: gate.id, pinId: 'b' }, points: [] },
      { id: 'w3', from: { type: 'pin', componentId: gate.id, pinId: 'out' }, to: { type: 'pin', componentId: lp.id, pinId: 'in' }, points: [] },
    ];
  } else if (kind === 'arduino_blink') {
    const uno = createComponentInstance('arduino_uno', [], -130, 0);
    uno.properties.program = 'blink_d13';
    const r1 = createComponentInstance('resistor', [uno], 40, -30);
    r1.properties.resistance = 220;
    const led = createComponentInstance('led', [uno, r1], 170, -30);
    led.properties.color = 'green';
    const vp = createComponentInstance('voltage_probe', [uno, r1, led], 40, 80);
    vp.properties.label = 'D13';
    base.components = [uno, r1, led, vp];
    base.wires = [
      { id: 'w1', from: { type: 'pin', componentId: uno.id, pinId: 'd13' }, to: { type: 'pin', componentId: r1.id, pinId: 'a' }, points: [] },
      { id: 'w2', from: { type: 'pin', componentId: r1.id, pinId: 'b' }, to: { type: 'pin', componentId: led.id, pinId: 'anode' }, points: [] },
      { id: 'w3', from: { type: 'pin', componentId: led.id, pinId: 'cathode' }, to: { type: 'pin', componentId: uno.id, pinId: 'gnd' }, points: [] },
      { id: 'w4', from: { type: 'pin', componentId: uno.id, pinId: 'd13' }, to: { type: 'pin', componentId: vp.id, pinId: 'in' }, points: [] },
    ];
  } else if (kind === 'esp32_dac') {
    const esp = createComponentInstance('esp32_devkit', [], -130, 0);
    esp.properties.program = 'dac_ramp';
    const pot = createComponentInstance('potentiometer', [esp], 30, -70);
    const r1 = createComponentInstance('resistor', [esp, pot], 40, 40);
    r1.properties.resistance = 150;
    const led = createComponentInstance('led', [esp, pot, r1], 170, 40);
    led.properties.color = 'cyan';
    const vp = createComponentInstance('voltage_probe', [esp, pot, r1, led], 170, -70);
    vp.properties.label = 'WIPER';
    base.components = [esp, pot, r1, led, vp];
    base.wires = [
      { id: 'w1', from: { type: 'pin', componentId: esp.id, pinId: '3v3' }, to: { type: 'pin', componentId: pot.id, pinId: 'ccw' }, points: [] },
      { id: 'w2', from: { type: 'pin', componentId: pot.id, pinId: 'cw' }, to: { type: 'pin', componentId: esp.id, pinId: 'gnd' }, points: [] },
      { id: 'w3', from: { type: 'pin', componentId: pot.id, pinId: 'wiper' }, to: { type: 'pin', componentId: vp.id, pinId: 'in' }, points: [] },
      { id: 'w4', from: { type: 'pin', componentId: esp.id, pinId: 'gpio2' }, to: { type: 'pin', componentId: r1.id, pinId: 'a' }, points: [] },
      { id: 'w5', from: { type: 'pin', componentId: r1.id, pinId: 'b' }, to: { type: 'pin', componentId: led.id, pinId: 'anode' }, points: [] },
      { id: 'w6', from: { type: 'pin', componentId: led.id, pinId: 'cathode' }, to: { type: 'pin', componentId: esp.id, pinId: 'gnd' }, points: [] },
    ];
  } else if (kind === 'pico_rgb') {
    const pico = createComponentInstance('rpi_pico', [], -140, 0);
    pico.properties.program = 'chaser';
    const rR = createComponentInstance('resistor', [pico], 10, -70); rR.properties.resistance = 220;
    const rG = createComponentInstance('resistor', [pico, rR], 10, 0); rG.properties.resistance = 220;
    const rB = createComponentInstance('resistor', [pico, rR, rG], 10, 70); rB.properties.resistance = 220;
    const rgb = createComponentInstance('rgb_led', [pico, rR, rG, rB], 150, 0);
    base.components = [pico, rR, rG, rB, rgb];
    base.wires = [
      { id: 'w1', from: { type: 'pin', componentId: pico.id, pinId: 'gp0' }, to: { type: 'pin', componentId: rR.id, pinId: 'a' }, points: [] },
      { id: 'w2', from: { type: 'pin', componentId: pico.id, pinId: 'gp1' }, to: { type: 'pin', componentId: rG.id, pinId: 'a' }, points: [] },
      { id: 'w3', from: { type: 'pin', componentId: pico.id, pinId: 'gp2' }, to: { type: 'pin', componentId: rB.id, pinId: 'a' }, points: [] },
      { id: 'w4', from: { type: 'pin', componentId: rR.id, pinId: 'b' }, to: { type: 'pin', componentId: rgb.id, pinId: 'r' }, points: [] },
      { id: 'w5', from: { type: 'pin', componentId: rG.id, pinId: 'b' }, to: { type: 'pin', componentId: rgb.id, pinId: 'g' }, points: [] },
      { id: 'w6', from: { type: 'pin', componentId: rB.id, pinId: 'b' }, to: { type: 'pin', componentId: rgb.id, pinId: 'b' }, points: [] },
      { id: 'w7', from: { type: 'pin', componentId: rgb.id, pinId: 'cathode' }, to: { type: 'pin', componentId: pico.id, pinId: 'gnd' }, points: [] },
    ];
  } else if (kind === 'breadboard_motor') {
    const v1 = createComponentInstance('dc_voltage_source', [], -160, -60);
    v1.properties.voltage = 5;
    const bb = createComponentInstance('breadboard', [v1], 0, 0);
    const mot = createComponentInstance('dc_motor', [v1, bb], 160, -50);
    const buz = createComponentInstance('buzzer', [v1, bb, mot], 160, 60);
    const g1 = createComponentInstance('ground', [v1, bb, mot, buz], -160, 80);
    base.components = [v1, bb, mot, buz, g1];
    base.wires = [
      { id: 'w1', from: { type: 'pin', componentId: v1.id, pinId: 'pos' }, to: { type: 'pin', componentId: bb.id, pinId: 'vcc_1' }, points: [] },
      { id: 'w2', from: { type: 'pin', componentId: v1.id, pinId: 'neg' }, to: { type: 'pin', componentId: g1.id, pinId: 'gnd' }, points: [] },
      { id: 'w3', from: { type: 'pin', componentId: g1.id, pinId: 'gnd' }, to: { type: 'pin', componentId: bb.id, pinId: 'gnd_1' }, points: [] },
      { id: 'w4', from: { type: 'pin', componentId: bb.id, pinId: 'vcc_2' }, to: { type: 'pin', componentId: mot.id, pinId: 'pos' }, points: [] },
      { id: 'w5', from: { type: 'pin', componentId: mot.id, pinId: 'neg' }, to: { type: 'pin', componentId: bb.id, pinId: 'gnd_2' }, points: [] },
      { id: 'w6', from: { type: 'pin', componentId: bb.id, pinId: 'vcc_2' }, to: { type: 'pin', componentId: buz.id, pinId: 'pos' }, points: [] },
      { id: 'w7', from: { type: 'pin', componentId: buz.id, pinId: 'neg' }, to: { type: 'pin', componentId: bb.id, pinId: 'gnd_2' }, points: [] },
    ];
  }
  return base;
}
