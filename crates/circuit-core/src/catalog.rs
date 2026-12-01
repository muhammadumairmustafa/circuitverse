use crate::model::{
    CircuitDocument, ComponentInstance, ComponentKind, Diagnostic, DiagnosticSeverity,
};

pub fn pins_for_kind(kind: &ComponentKind) -> &'static [&'static str] {
    match kind {
        ComponentKind::DcVoltageSource => &["pos", "neg"],
        ComponentKind::DcCurrentSource => &["out", "in"],
        ComponentKind::Ground => &["gnd"],
        ComponentKind::Resistor => &["a", "b"],
        ComponentKind::SensorResistor => &["a", "b"],
        ComponentKind::Potentiometer => &["ccw", "wiper", "cw"],
        ComponentKind::Capacitor => &["a", "b"],
        ComponentKind::Inductor => &["a", "b"],
        ComponentKind::Switch => &["a", "b"],
        ComponentKind::SpdtSwitch => &["com", "a", "b"],
        ComponentKind::Diode => &["anode", "cathode"],
        ComponentKind::Led => &["anode", "cathode"],
        ComponentKind::RgbLed => &["r", "g", "b", "cathode"],
        ComponentKind::Buzzer => &["pos", "neg"],
        ComponentKind::DcMotor => &["pos", "neg"],
        ComponentKind::VoltageProbe => &["in"],
        ComponentKind::CurrentProbe => &["in", "out"],
        ComponentKind::ThresholdProbe => &["in"],
        ComponentKind::LogicInput => &["out"],
        ComponentKind::ClockSource => &["out"],
        ComponentKind::AndGate => &["a", "b", "out"],
        ComponentKind::OrGate => &["a", "b", "out"],
        ComponentKind::NotGate => &["a", "out"],
        ComponentKind::NandGate => &["a", "b", "out"],
        ComponentKind::NorGate => &["a", "b", "out"],
        ComponentKind::XorGate => &["a", "b", "out"],
        ComponentKind::LogicProbe => &["in"],
        ComponentKind::TrafficSequencer => &["clk", "red", "yellow", "green"],
        ComponentKind::ArduinoUno => &["5v", "3v3", "gnd", "d2", "d3", "d4", "d5", "d13", "a0"],
        ComponentKind::Esp32Devkit => &["3v3", "vin", "gnd", "gpio2", "gpio4", "gpio5", "gpio12", "dac1"],
        ComponentKind::RpiPico => &["vsys", "3v3", "gnd", "gp0", "gp1", "gp2", "gp15", "gp25"],
        ComponentKind::Breadboard => &[
            "vcc_1", "vcc_2", "gnd_1", "gnd_2",
            "bus1_a", "bus1_b", "bus2_a", "bus2_b",
            "bus3_a", "bus3_b", "bus4_a", "bus4_b",
        ],
        ComponentKind::NpnTransistor => &["collector", "base", "emitter"],
    }
}

pub fn get_num_prop(comp: &ComponentInstance, key: &str, default: f64) -> f64 {
    comp.properties
        .get(key)
        .and_then(|v| v.as_f64())
        .unwrap_or(default)
}

pub fn get_bool_prop(comp: &ComponentInstance, key: &str, default: bool) -> bool {
    comp.properties
        .get(key)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

pub fn get_str_prop<'a>(comp: &'a ComponentInstance, key: &str, default: &'a str) -> &'a str {
    comp.properties
        .get(key)
        .and_then(|v| v.as_str())
        .unwrap_or(default)
}

pub fn validate_document_components(doc: &CircuitDocument) -> Vec<Diagnostic> {
    let mut diags = Vec::new();

    for comp in &doc.components {
        if !comp.kind.is_supported() {
            diags.push(Diagnostic {
                severity: DiagnosticSeverity::Error,
                code: "UNSUPPORTED_MODEL".to_string(),
                message: format!(
                    "{} ({}) is a roadmap component and has no active simulation model yet.",
                    comp.designator,
                    comp.kind.as_str()
                ),
                related_ids: vec![comp.id.clone()],
                suggested_fix: Some(
                    "Remove this component or replace it with a supported component from the library."
                        .to_string(),
                ),
            });
            continue;
        }

        match comp.kind {
            ComponentKind::Resistor | ComponentKind::SensorResistor => {
                let r = get_num_prop(comp, "resistance", 1000.0);
                if !r.is_finite() || r <= 0.0 || r > 1e12 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!(
                            "{} has invalid resistance ({} Ω). Resistance must be finite and greater than 0 Ω.",
                            comp.designator, r
                        ),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set resistance between 0.001 Ω and 1 TΩ.".to_string()),
                    });
                }
            }
            ComponentKind::Potentiometer => {
                let r = get_num_prop(comp, "total_resistance", 10000.0);
                let w = get_num_prop(comp, "wiper_position", 0.5);
                if !r.is_finite() || r <= 0.0 || r > 1e9 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!("{} total resistance must be > 0 Ω.", comp.designator),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set potentiometer resistance between 10 Ω and 10 MΩ.".to_string()),
                    });
                }
                if !w.is_finite() || w < 0.0 || w > 1.0 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!("{} wiper position must be between 0.0 and 1.0.", comp.designator),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set wiper_position between 0.0 and 1.0.".to_string()),
                    });
                }
            }
            ComponentKind::Capacitor => {
                let c = get_num_prop(comp, "capacitance", 100e-6);
                if !c.is_finite() || c <= 0.0 || c > 100.0 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!(
                            "{} has invalid capacitance ({} F). Capacitance must be finite and positive.",
                            comp.designator, c
                        ),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set capacitance between 1 pF and 10 F.".to_string()),
                    });
                }
            }
            ComponentKind::Inductor => {
                let l = get_num_prop(comp, "inductance", 10e-3);
                if !l.is_finite() || l <= 0.0 || l > 1000.0 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!(
                            "{} has invalid inductance ({} H). Inductance must be finite and positive.",
                            comp.designator, l
                        ),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set inductance between 1 µH and 100 H.".to_string()),
                    });
                }
            }
            ComponentKind::DcVoltageSource => {
                let v = get_num_prop(comp, "voltage", 5.0);
                if !v.is_finite() || v.abs() > 1e5 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!("{} has invalid voltage ({} V).", comp.designator, v),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set voltage between -1000 V and 1000 V.".to_string()),
                    });
                }
            }
            ComponentKind::DcCurrentSource => {
                let i = get_num_prop(comp, "current", 0.01);
                if !i.is_finite() || i.abs() > 1e4 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!("{} has invalid current ({} A).", comp.designator, i),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set current between -100 A and 100 A.".to_string()),
                    });
                }
            }
            ComponentKind::ClockSource => {
                let f = get_num_prop(comp, "frequency", 1.0);
                let d = get_num_prop(comp, "duty_cycle", 0.5);
                if !f.is_finite() || f <= 0.0 || f > 1e6 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!("{} frequency must be > 0 Hz.", comp.designator),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set clock frequency between 0.01 Hz and 1 MHz.".to_string()),
                    });
                }
                if !d.is_finite() || d <= 0.0 || d >= 1.0 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!(
                            "{} duty cycle must be strictly between 0 and 1 (e.g. 0.5 for 50%).",
                            comp.designator
                        ),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set duty cycle between 0.05 and 0.95.".to_string()),
                    });
                }
            }
            ComponentKind::Led => {
                let vf = get_num_prop(comp, "forward_voltage", 2.0);
                if !vf.is_finite() || vf <= 0.1 || vf > 12.0 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "INVALID_VALUE".to_string(),
                        message: format!("{} has invalid forward voltage ({} V).", comp.designator, vf),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some("Set LED forward voltage between 1.2 V and 4.0 V.".to_string()),
                    });
                }
            }
            _ => {}
        }
    }

    diags
}
