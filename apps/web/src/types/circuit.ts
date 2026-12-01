export type ComponentKind =
  | 'dc_voltage_source'
  | 'dc_current_source'
  | 'ground'
  | 'resistor'
  | 'sensor_resistor'
  | 'potentiometer'
  | 'capacitor'
  | 'inductor'
  | 'switch'
  | 'spdt_switch'
  | 'diode'
  | 'led'
  | 'rgb_led'
  | 'buzzer'
  | 'dc_motor'
  | 'voltage_probe'
  | 'current_probe'
  | 'threshold_probe'
  | 'logic_input'
  | 'clock_source'
  | 'and_gate'
  | 'or_gate'
  | 'not_gate'
  | 'nand_gate'
  | 'nor_gate'
  | 'xor_gate'
  | 'logic_probe'
  | 'traffic_sequencer'
  | 'arduino_uno'
  | 'esp32_devkit'
  | 'rpi_pico'
  | 'breadboard'
  | 'npn_transistor';

export type PropertyValue = number | boolean | string;

export interface Point {
  x: number;
  y: number;
}

export interface ComponentInstance {
  id: string;
  kind: ComponentKind;
  designator: string;
  x: number;
  y: number;
  rotation: number;
  properties: Record<string, PropertyValue>;
}

export type WireEndpoint =
  | { type: 'pin'; componentId: string; pinId: string }
  | { type: 'junction'; junctionId: string };

export interface Wire {
  id: string;
  from: WireEndpoint;
  to: WireEndpoint;
  points: Point[];
}

export interface Junction {
  id: string;
  x: number;
  y: number;
  label?: string;
}

export interface CanvasSettings {
  gridSize: number;
  snapToGrid: boolean;
  panX: number;
  panY: number;
  zoom: number;
}

export type SimulationMode = 'auto' | 'dc' | 'transient' | 'logic';

export interface SimulationSettings {
  mode: SimulationMode;
  durationS: number;
  timestepS: number;
  maxSamples: number;
}

export interface CircuitDocument {
  schemaVersion: number;
  documentId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  canvas: CanvasSettings;
  components: ComponentInstance[];
  wires: Wire[];
  junctions: Junction[];
  netLabels: Record<string, string>;
  simulation: SimulationSettings;
  notes: string;
  tags: string[];
}

export type DiagnosticSeverity = 'info' | 'warning' | 'error';

export interface Diagnostic {
  severity: DiagnosticSeverity;
  code: string;
  message: string;
  relatedIds: string[];
  suggestedFix?: string | null;
}

export interface WaveformSample {
  t: number;
  value: number;
}

export interface Waveform {
  signalId: string;
  label: string;
  unit: 'V' | 'A' | 'logic';
  samples: WaveformSample[];
}

export interface SimulationResult {
  status: 'success' | 'warning' | 'error';
  modeUsed: SimulationMode;
  solverVersion: string;
  elapsedMs: number;
  nodeVoltages: Record<string, number>;
  branchCurrents: Record<string, number>;
  componentPower: Record<string, number>;
  pinNets: Record<string, string>;
  logicLevels: Record<string, number>;
  waveforms: Waveform[];
  diagnostics: Diagnostic[];
}

export interface Netlist {
  nets: Array<{
    id: string;
    isGround: boolean;
    pins: Array<{ componentId: string; pinId: string }>;
    junctions: string[];
  }>;
  pinToNet: Record<string, string>;
  junctionToNet: Record<string, string>;
  groundNetId?: string | null;
  diagnostics: Diagnostic[];
}

export interface ValidationCriterion {
  id: string;
  label: string;
  passed: boolean;
  actual?: string | null;
  expected?: string | null;
  explanation: string;
}

export interface ValidationResult {
  validatorId: string;
  solverVersion: string;
  passed: boolean;
  summary: string;
  criteria: ValidationCriterion[];
  diagnostics: string[];
}

export type QualityMode = 'auto' | 'performance' | 'balanced' | 'quality';
export type ViewMode = '3d' | '2d';
export type CameraPreset = 'isometric' | 'top' | 'front' | 'side';

export interface AppSettings {
  theme: 'dark' | 'light';
  qualityMode: QualityMode;
  reducedEffects: boolean;
  reducedMotion: boolean;
  defaultGridSize: number;
  defaultSnap: boolean;
  prefer2DFallback: boolean;
}
