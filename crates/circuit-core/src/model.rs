use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const CURRENT_SCHEMA_VERSION: u32 = 1;
pub const SOLVER_VERSION: &str = "circuitverse-rust-0.2.0";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ComponentKind {
    DcVoltageSource,
    DcCurrentSource,
    Ground,
    Resistor,
    SensorResistor,
    Potentiometer,
    Capacitor,
    Inductor,
    Switch,
    SpdtSwitch,
    Diode,
    Led,
    RgbLed,
    Buzzer,
    DcMotor,
    VoltageProbe,
    CurrentProbe,
    ThresholdProbe,
    LogicInput,
    ClockSource,
    AndGate,
    OrGate,
    NotGate,
    NandGate,
    NorGate,
    XorGate,
    LogicProbe,
    TrafficSequencer,
    ArduinoUno,
    Esp32Devkit,
    RpiPico,
    Breadboard,
    /// Explicitly unsupported roadmap component to test honest UNSUPPORTED_MODEL diagnostics
    NpnTransistor,
}

impl ComponentKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            ComponentKind::DcVoltageSource => "dc_voltage_source",
            ComponentKind::DcCurrentSource => "dc_current_source",
            ComponentKind::Ground => "ground",
            ComponentKind::Resistor => "resistor",
            ComponentKind::SensorResistor => "sensor_resistor",
            ComponentKind::Potentiometer => "potentiometer",
            ComponentKind::Capacitor => "capacitor",
            ComponentKind::Inductor => "inductor",
            ComponentKind::Switch => "switch",
            ComponentKind::SpdtSwitch => "spdt_switch",
            ComponentKind::Diode => "diode",
            ComponentKind::Led => "led",
            ComponentKind::RgbLed => "rgb_led",
            ComponentKind::Buzzer => "buzzer",
            ComponentKind::DcMotor => "dc_motor",
            ComponentKind::VoltageProbe => "voltage_probe",
            ComponentKind::CurrentProbe => "current_probe",
            ComponentKind::ThresholdProbe => "threshold_probe",
            ComponentKind::LogicInput => "logic_input",
            ComponentKind::ClockSource => "clock_source",
            ComponentKind::AndGate => "and_gate",
            ComponentKind::OrGate => "or_gate",
            ComponentKind::NotGate => "not_gate",
            ComponentKind::NandGate => "nand_gate",
            ComponentKind::NorGate => "nor_gate",
            ComponentKind::XorGate => "xor_gate",
            ComponentKind::LogicProbe => "logic_probe",
            ComponentKind::TrafficSequencer => "traffic_sequencer",
            ComponentKind::ArduinoUno => "arduino_uno",
            ComponentKind::Esp32Devkit => "esp32_devkit",
            ComponentKind::RpiPico => "rpi_pico",
            ComponentKind::Breadboard => "breadboard",
            ComponentKind::NpnTransistor => "npn_transistor",
        }
    }

    pub fn is_supported(&self) -> bool {
        !matches!(self, ComponentKind::NpnTransistor)
    }

    pub fn is_board(&self) -> bool {
        matches!(
            self,
            ComponentKind::ArduinoUno | ComponentKind::Esp32Devkit | ComponentKind::RpiPico
        )
    }

    pub fn is_digital(&self) -> bool {
        matches!(
            self,
            ComponentKind::LogicInput
                | ComponentKind::ClockSource
                | ComponentKind::AndGate
                | ComponentKind::OrGate
                | ComponentKind::NotGate
                | ComponentKind::NandGate
                | ComponentKind::NorGate
                | ComponentKind::XorGate
                | ComponentKind::LogicProbe
                | ComponentKind::TrafficSequencer
        )
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(untagged)]
pub enum PropertyValue {
    Number(f64),
    Bool(bool),
    Text(String),
}

impl PropertyValue {
    pub fn as_f64(&self) -> Option<f64> {
        match self {
            PropertyValue::Number(v) => Some(*v),
            PropertyValue::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
            PropertyValue::Text(s) => s.parse::<f64>().ok(),
        }
    }

    pub fn as_bool(&self) -> Option<bool> {
        match self {
            PropertyValue::Bool(b) => Some(*b),
            PropertyValue::Number(v) => Some(*v != 0.0),
            PropertyValue::Text(s) => match s.as_str() {
                "true" | "1" | "closed" => Some(true),
                "false" | "0" | "open" => Some(false),
                _ => None,
            },
        }
    }

    pub fn as_str(&self) -> Option<&str> {
        match self {
            PropertyValue::Text(s) => Some(s.as_str()),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ComponentInstance {
    pub id: String,
    pub kind: ComponentKind,
    pub designator: String,
    pub x: f64,
    pub y: f64,
    #[serde(default)]
    pub rotation: i32,
    #[serde(default)]
    pub properties: BTreeMap<String, PropertyValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord, Hash)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WireEndpoint {
    Pin {
        #[serde(rename = "componentId")]
        component_id: String,
        #[serde(rename = "pinId")]
        pin_id: String,
    },
    Junction {
        #[serde(rename = "junctionId")]
        junction_id: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Wire {
    pub id: String,
    pub from: WireEndpoint,
    pub to: WireEndpoint,
    #[serde(default)]
    pub points: Vec<Point>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Junction {
    pub id: String,
    pub x: f64,
    pub y: f64,
    #[serde(default)]
    pub label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CanvasSettings {
    #[serde(default = "default_grid_size")]
    pub grid_size: f64,
    #[serde(default = "default_true")]
    pub snap_to_grid: bool,
    #[serde(default)]
    pub pan_x: f64,
    #[serde(default)]
    pub pan_y: f64,
    #[serde(default = "default_zoom")]
    pub zoom: f64,
}

impl Default for CanvasSettings {
    fn default() -> Self {
        Self {
            grid_size: 20.0,
            snap_to_grid: true,
            pan_x: 0.0,
            pan_y: 0.0,
            zoom: 1.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SimulationSettings {
    #[serde(default = "default_sim_mode")]
    pub mode: SimulationMode,
    #[serde(default = "default_duration")]
    pub duration_s: f64,
    #[serde(default = "default_timestep")]
    pub timestep_s: f64,
    #[serde(default = "default_max_samples")]
    pub max_samples: usize,
}

impl Default for SimulationSettings {
    fn default() -> Self {
        Self {
            mode: SimulationMode::Auto,
            duration_s: 5.0,
            timestep_s: 0.02,
            max_samples: 2000,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SimulationMode {
    Auto,
    Dc,
    Transient,
    Logic,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CircuitDocument {
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    pub document_id: String,
    pub title: String,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub canvas: CanvasSettings,
    #[serde(default)]
    pub components: Vec<ComponentInstance>,
    #[serde(default)]
    pub wires: Vec<Wire>,
    #[serde(default)]
    pub junctions: Vec<Junction>,
    #[serde(default)]
    pub net_labels: BTreeMap<String, String>,
    #[serde(default)]
    pub simulation: SimulationSettings,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

fn default_schema_version() -> u32 {
    CURRENT_SCHEMA_VERSION
}
fn default_grid_size() -> f64 {
    20.0
}
fn default_true() -> bool {
    true
}
fn default_zoom() -> f64 {
    1.0
}
fn default_sim_mode() -> SimulationMode {
    SimulationMode::Auto
}
fn default_duration() -> f64 {
    5.0
}
fn default_timestep() -> f64 {
    0.02
}
fn default_max_samples() -> usize {
    2000
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DiagnosticSeverity {
    Info,
    Warning,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Diagnostic {
    pub severity: DiagnosticSeverity,
    pub code: String,
    pub message: String,
    #[serde(default)]
    pub related_ids: Vec<String>,
    #[serde(default)]
    pub suggested_fix: Option<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SimulationStatus {
    Success,
    Warning,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WaveformSample {
    pub t: f64,
    pub value: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum WaveformUnit {
    V,
    A,
    #[serde(rename = "logic")]
    Logic,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Waveform {
    pub signal_id: String,
    pub label: String,
    pub unit: WaveformUnit,
    pub samples: Vec<WaveformSample>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SimulationResult {
    pub status: SimulationStatus,
    pub mode_used: SimulationMode,
    pub solver_version: String,
    pub elapsed_ms: f64,
    pub node_voltages: BTreeMap<String, f64>,
    pub branch_currents: BTreeMap<String, f64>,
    pub component_power: BTreeMap<String, f64>,
    pub pin_nets: BTreeMap<String, String>,
    pub logic_levels: BTreeMap<String, u8>,
    pub waveforms: Vec<Waveform>,
    pub diagnostics: Vec<Diagnostic>,
}

impl SimulationResult {
    pub fn error(mode: SimulationMode, diagnostics: Vec<Diagnostic>) -> Self {
        Self {
            status: SimulationStatus::Error,
            mode_used: mode,
            solver_version: SOLVER_VERSION.to_string(),
            elapsed_ms: 0.0,
            node_voltages: BTreeMap::new(),
            branch_currents: BTreeMap::new(),
            component_power: BTreeMap::new(),
            pin_nets: BTreeMap::new(),
            logic_levels: BTreeMap::new(),
            waveforms: Vec::new(),
            diagnostics,
        }
    }
}
