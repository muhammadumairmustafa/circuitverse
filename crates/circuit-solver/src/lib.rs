pub mod dc;
pub mod digital;
pub mod mna;
pub mod transient;
pub mod validators;

use circuit_core::{CircuitDocument, ComponentKind, SimulationMode, SimulationResult};

pub fn simulate(doc: &CircuitDocument) -> SimulationResult {
    let mode = match doc.simulation.mode {
        SimulationMode::Auto => infer_mode(doc),
        other => other,
    };

    match mode {
        SimulationMode::Dc => dc::solve_dc(doc),
        SimulationMode::Transient => transient::solve_transient(doc),
        SimulationMode::Logic => digital::solve_digital(doc),
        SimulationMode::Auto => dc::solve_dc(doc),
    }
}

pub fn infer_mode(doc: &CircuitDocument) -> SimulationMode {
    let has_reactive_or_board = doc.components.iter().any(|c| {
        matches!(
            c.kind,
            ComponentKind::Capacitor
                | ComponentKind::Inductor
                | ComponentKind::ArduinoUno
                | ComponentKind::Esp32Devkit
                | ComponentKind::RpiPico
        )
    });
    if has_reactive_or_board {
        return SimulationMode::Transient;
    }

    let has_digital = doc.components.iter().any(|c| c.kind.is_digital());
    let has_analog_source = doc.components.iter().any(|c| {
        matches!(
            c.kind,
            ComponentKind::DcVoltageSource | ComponentKind::DcCurrentSource
        )
    });
    if has_digital && !has_analog_source {
        return SimulationMode::Logic;
    }

    SimulationMode::Dc
}

#[cfg(test)]
mod tests {
    use super::*;
    use circuit_core::*;
    use std::collections::BTreeMap;

    fn doc_with(comps: Vec<ComponentInstance>, wires: Vec<Wire>) -> CircuitDocument {
        CircuitDocument {
            schema_version: CURRENT_SCHEMA_VERSION,
            document_id: "test".into(),
            title: "Test".into(),
            created_at: "2026-01-01T00:00:00Z".into(),
            updated_at: "2026-01-01T00:00:00Z".into(),
            canvas: CanvasSettings::default(),
            components: comps,
            wires,
            junctions: vec![],
            net_labels: BTreeMap::new(),
            simulation: SimulationSettings::default(),
            notes: String::new(),
            tags: vec![],
        }
    }

    fn comp(id: &str, kind: ComponentKind, des: &str, props: Vec<(&str, PropertyValue)>) -> ComponentInstance {
        let mut p = BTreeMap::new();
        for (k, v) in props {
            p.insert(k.to_string(), v);
        }
        ComponentInstance {
            id: id.into(),
            kind,
            designator: des.into(),
            x: 0.0,
            y: 0.0,
            rotation: 0,
            properties: p,
        }
    }

    fn wire(id: &str, c1: &str, p1: &str, c2: &str, p2: &str) -> Wire {
        Wire {
            id: id.into(),
            from: WireEndpoint::Pin {
                component_id: c1.into(),
                pin_id: p1.into(),
            },
            to: WireEndpoint::Pin {
                component_id: c2.into(),
                pin_id: p2.into(),
            },
            points: vec![],
        }
    }

    #[test]
    fn dc_single_resistor_known_voltage() {
        let doc = doc_with(
            vec![
                comp("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
                comp("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(1000.0))]),
                comp("g1", ComponentKind::Ground, "GND1", vec![]),
            ],
            vec![
                wire("w1", "v1", "pos", "r1", "a"),
                wire("w2", "r1", "b", "v1", "neg"),
                wire("w3", "v1", "neg", "g1", "gnd"),
            ],
        );
        let res = simulate(&doc);
        assert_eq!(res.status, SimulationStatus::Success);
        let i_r1 = res.branch_currents.get("r1").copied().unwrap();
        assert!((i_r1 - 0.005).abs() < 1e-6, "got {}", i_r1);
    }

    #[test]
    fn dc_voltage_divider_midpoint() {
        let doc = doc_with(
            vec![
                comp("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(10.0))]),
                comp("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(1000.0))]),
                comp("r2", ComponentKind::Resistor, "R2", vec![("resistance", PropertyValue::Number(1000.0))]),
                comp("g1", ComponentKind::Ground, "GND1", vec![]),
            ],
            vec![
                wire("w1", "v1", "pos", "r1", "a"),
                wire("w2", "r1", "b", "r2", "a"),
                wire("w3", "r2", "b", "v1", "neg"),
                wire("w4", "v1", "neg", "g1", "gnd"),
            ],
        );
        let res = simulate(&doc);
        assert_eq!(res.status, SimulationStatus::Success);
        let mid_net = res.pin_nets.get("r1:b").unwrap();
        let v_mid = res.node_voltages.get(mid_net).copied().unwrap();
        assert!((v_mid - 5.0).abs() < 1e-6);
    }

    #[test]
    fn dc_parallel_resistors_branch_currents() {
        let doc = doc_with(
            vec![
                comp("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(10.0))]),
                comp("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(1000.0))]),
                comp("r2", ComponentKind::Resistor, "R2", vec![("resistance", PropertyValue::Number(2000.0))]),
                comp("g1", ComponentKind::Ground, "GND1", vec![]),
            ],
            vec![
                wire("w1", "v1", "pos", "r1", "a"),
                wire("w2", "v1", "pos", "r2", "a"),
                wire("w3", "r1", "b", "g1", "gnd"),
                wire("w4", "r2", "b", "g1", "gnd"),
                wire("w5", "v1", "neg", "g1", "gnd"),
            ],
        );
        let res = simulate(&doc);
        assert_eq!(res.status, SimulationStatus::Success);
        assert!((res.branch_currents["r1"] - 0.010).abs() < 1e-6);
        assert!((res.branch_currents["r2"] - 0.005).abs() < 1e-6);
        assert!((res.branch_currents["v1"] - 0.015).abs() < 1e-6);
    }

    #[test]
    fn dc_missing_ground_and_invalid_resistance_and_shorted_source() {
        let doc_no_gnd = doc_with(
            vec![
                comp("v1", ComponentKind::DcVoltageSource, "V1", vec![]),
                comp("r1", ComponentKind::Resistor, "R1", vec![]),
            ],
            vec![wire("w1", "v1", "pos", "r1", "a"), wire("w2", "r1", "b", "v1", "neg")],
        );
        let res = simulate(&doc_no_gnd);
        assert_eq!(res.status, SimulationStatus::Error);
        assert!(res.diagnostics.iter().any(|d| d.code == "NO_GROUND"));

        let doc_bad_r = doc_with(
            vec![
                comp("v1", ComponentKind::DcVoltageSource, "V1", vec![]),
                comp("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(0.0))]),
                comp("g1", ComponentKind::Ground, "GND1", vec![]),
            ],
            vec![],
        );
        let res2 = simulate(&doc_bad_r);
        assert!(res2.diagnostics.iter().any(|d| d.code == "INVALID_VALUE"));

        let doc_short = doc_with(
            vec![
                comp("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
                comp("v2", ComponentKind::DcVoltageSource, "V2", vec![("voltage", PropertyValue::Number(9.0))]),
                comp("g1", ComponentKind::Ground, "GND1", vec![]),
            ],
            vec![
                wire("w1", "v1", "pos", "v2", "pos"),
                wire("w2", "v1", "neg", "g1", "gnd"),
                wire("w3", "v2", "neg", "g1", "gnd"),
            ],
        );
        let res3 = simulate(&doc_short);
        assert_eq!(res3.status, SimulationStatus::Error);
        assert!(res3.diagnostics.iter().any(|d| d.code == "SHORTED_SOURCE"));
    }

    #[test]
    fn led_forward_vs_reverse_bias() {
        // Forward
        let doc_fwd = doc_with(
            vec![
                comp("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
                comp("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(220.0))]),
                comp("d1", ComponentKind::Led, "LED1", vec![("forward_voltage", PropertyValue::Number(2.0))]),
                comp("g1", ComponentKind::Ground, "GND1", vec![]),
            ],
            vec![
                wire("w1", "v1", "pos", "r1", "a"),
                wire("w2", "r1", "b", "d1", "anode"),
                wire("w3", "d1", "cathode", "g1", "gnd"),
                wire("w4", "v1", "neg", "g1", "gnd"),
            ],
        );
        let res_fwd = simulate(&doc_fwd);
        assert_eq!(res_fwd.status, SimulationStatus::Success);
        let i_fwd = res_fwd.branch_currents["d1"];
        assert!(i_fwd > 0.010 && i_fwd < 0.020, "expected ~13mA, got {}", i_fwd);

        // Reverse
        let doc_rev = doc_with(
            vec![
                comp("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
                comp("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(220.0))]),
                comp("d1", ComponentKind::Led, "LED1", vec![("forward_voltage", PropertyValue::Number(2.0))]),
                comp("g1", ComponentKind::Ground, "GND1", vec![]),
            ],
            vec![
                wire("w1", "v1", "pos", "r1", "a"),
                wire("w2", "r1", "b", "d1", "cathode"),
                wire("w3", "d1", "anode", "g1", "gnd"),
                wire("w4", "v1", "neg", "g1", "gnd"),
            ],
        );
        let res_rev = simulate(&doc_rev);
        let i_rev = res_rev.branch_currents["d1"];
        assert!(i_rev.abs() < 1e-6, "reversed LED should not conduct, got {}", i_rev);
    }

    #[test]
    fn transient_rc_charge_and_discharge() {
        // R = 10k, C = 100uF => tau = 1.0s
        let mut doc = doc_with(
            vec![
                comp("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
                comp("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(10000.0))]),
                comp("c1", ComponentKind::Capacitor, "C1", vec![("capacitance", PropertyValue::Number(100e-6))]),
                comp("g1", ComponentKind::Ground, "GND1", vec![]),
            ],
            vec![
                wire("w1", "v1", "pos", "r1", "a"),
                wire("w2", "r1", "b", "c1", "a"),
                wire("w3", "c1", "b", "g1", "gnd"),
                wire("w4", "v1", "neg", "g1", "gnd"),
            ],
        );
        doc.simulation.mode = SimulationMode::Transient;
        doc.simulation.duration_s = 5.0;
        doc.simulation.timestep_s = 0.01;
        let res = simulate(&doc);
        assert_eq!(res.status, SimulationStatus::Success);
        let wf = res.waveforms.iter().find(|w| w.signal_id == "c1").unwrap();
        // At t = 1.0s (tau), analytical = 5 * (1 - e^-1) = 3.1606 V
        let s_1s = wf.samples.iter().min_by(|a, b| (a.t - 1.0).abs().partial_cmp(&(b.t - 1.0).abs()).unwrap()).unwrap();
        assert!((s_1s.value - 3.16).abs() < 0.1, "at tau got {}", s_1s.value);
        let last = wf.samples.last().unwrap();
        assert!(last.value > 4.9, "final voltage should approach 5V, got {}", last.value);
    }

    #[test]
    fn digital_logic_gates_and_clock() {
        let mut doc = doc_with(
            vec![
                comp("in1", ComponentKind::LogicInput, "IN1", vec![("state", PropertyValue::Number(1.0))]),
                comp("in2", ComponentKind::LogicInput, "IN2", vec![("state", PropertyValue::Number(0.0))]),
                comp("u1", ComponentKind::XorGate, "U1", vec![]),
                comp("lp", ComponentKind::LogicProbe, "LP1", vec![]),
            ],
            vec![
                wire("w1", "in1", "out", "u1", "a"),
                wire("w2", "in2", "out", "u1", "b"),
                wire("w3", "u1", "out", "lp", "in"),
            ],
        );
        let res = simulate(&doc);
        assert_eq!(res.status, SimulationStatus::Success);
        assert_eq!(res.logic_levels.get("lp").copied(), Some(1));

        doc.components[1].properties.insert("state".into(), PropertyValue::Number(1.0));
        let res2 = simulate(&doc);
        assert_eq!(res2.logic_levels.get("lp").copied(), Some(0));
    }

    #[test]
    fn arduino_uno_and_esp32_and_potentiometer_simulate_accurately() {
        // Arduino Uno D13 -> 220 Ohm -> LED -> GND
        let doc = doc_with(
            vec![
                comp("uno", ComponentKind::ArduinoUno, "UNO1", vec![("program", PropertyValue::Text("all_high".into()))]),
                comp("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(220.0))]),
                comp("led", ComponentKind::Led, "LED1", vec![]),
            ],
            vec![
                wire("w1", "uno", "d13", "r1", "a"),
                wire("w2", "r1", "b", "led", "anode"),
                wire("w3", "led", "cathode", "uno", "gnd"),
            ],
        );
        let res = simulate(&doc);
        assert_eq!(res.status, SimulationStatus::Success);
        let i_led = res.branch_currents["led"];
        assert!(i_led > 0.009 && i_led < 0.015, "got {}", i_led);

        // ESP32 DAC1 (1.65V) + Potentiometer (wiper 0.5)
        let doc_esp = doc_with(
            vec![
                comp("esp", ComponentKind::Esp32Devkit, "ESP1", vec![("dac_voltage", PropertyValue::Number(2.0))]),
                comp("pot", ComponentKind::Potentiometer, "POT1", vec![
                    ("total_resistance", PropertyValue::Number(10000.0)),
                    ("wiper_position", PropertyValue::Number(0.5)),
                ]),
            ],
            vec![
                wire("w1", "esp", "3v3", "pot", "ccw"),
                wire("w2", "pot", "cw", "esp", "gnd"),
            ],
        );
        let res_esp = simulate(&doc_esp);
        assert_eq!(res_esp.status, SimulationStatus::Success);
        let wip_net = res_esp.pin_nets.get("pot:wiper").unwrap();
        let v_wip = res_esp.node_voltages[wip_net];
        assert!((v_wip - 1.65).abs() < 0.05, "expected ~1.65V wiper, got {}", v_wip);
    }
}
