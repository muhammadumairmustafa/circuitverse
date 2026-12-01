use circuit_core::*;
use circuit_solver::validators::validate_objective;
use std::collections::BTreeMap;

fn base_doc() -> CircuitDocument {
    CircuitDocument {
        schema_version: CURRENT_SCHEMA_VERSION,
        document_id: "test".into(),
        title: "Custom Engineering Circuit".into(),
        created_at: "2026-01-01T00:00:00Z".into(),
        updated_at: "2026-01-01T00:00:00Z".into(),
        canvas: CanvasSettings::default(),
        components: vec![],
        wires: vec![],
        junctions: vec![],
        net_labels: BTreeMap::new(),
        simulation: SimulationSettings::default(),
        notes: "Tested design with deterministic calculation.".into(),
        tags: vec![],
    }
}

fn c(id: &str, kind: ComponentKind, des: &str, props: Vec<(&str, PropertyValue)>) -> ComponentInstance {
    let mut map = BTreeMap::new();
    for (k, v) in props {
        map.insert(k.to_string(), v);
    }
    ComponentInstance {
        id: id.into(),
        kind,
        designator: des.into(),
        x: 0.0,
        y: 0.0,
        rotation: 0,
        properties: map,
    }
}

fn w(id: &str, c1: &str, p1: &str, c2: &str, p2: &str) -> Wire {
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
fn empty_circuit_cannot_pass_any_curriculum_validator() {
    let doc = base_doc();
    let ids = [
        "practice-01-led",
        "practice-02-divider",
        "practice-03-series-parallel",
        "practice-04-rc",
        "practice-05-logic",
        "challenge-01-safe-led",
        "challenge-02-5v-divider",
        "challenge-03-parallel-power",
        "challenge-04-rc-beacon",
        "challenge-05-logic-lock",
        "challenge-06-blinking-signal",
        "challenge-07-power-budget",
        "challenge-08-sensor-threshold",
        "challenge-09-traffic-controller",
        "challenge-10-mini-circuit",
    ];
    for id in ids {
        let res = validate_objective(&doc, id, None);
        assert!(!res.passed, "Empty circuit must NOT pass {}", id);
    }
}

#[test]
fn all_five_practice_projects_pass_with_valid_circuits() {
    // Practice 01
    let mut p1 = base_doc();
    p1.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(220.0))]),
        c("d1", ComponentKind::Led, "LED1", vec![]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    p1.wires = vec![
        w("w1", "v1", "pos", "r1", "a"),
        w("w2", "r1", "b", "d1", "anode"),
        w("w3", "d1", "cathode", "g1", "gnd"),
        w("w4", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&p1, "practice-01-led", None).passed);

    // Practice 02
    let mut p2 = base_doc();
    p2.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(10.0))]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(1000.0))]),
        c("r2", ComponentKind::Resistor, "R2", vec![("resistance", PropertyValue::Number(1000.0))]),
        c("vp", ComponentKind::VoltageProbe, "VP1", vec![]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    p2.wires = vec![
        w("w1", "v1", "pos", "r1", "a"),
        w("w2", "r1", "b", "r2", "a"),
        w("w3", "r2", "a", "vp", "in"),
        w("w4", "r2", "b", "g1", "gnd"),
        w("w5", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&p2, "practice-02-divider", None).passed);

    // Practice 03
    let mut p3 = base_doc();
    p3.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(10.0))]),
        c("cp", ComponentKind::CurrentProbe, "CP1", vec![]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(1000.0))]),
        c("r2", ComponentKind::Resistor, "R2", vec![("resistance", PropertyValue::Number(1000.0))]),
        c("r3", ComponentKind::Resistor, "R3", vec![("resistance", PropertyValue::Number(1000.0))]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    p3.wires = vec![
        w("w1", "v1", "pos", "cp", "in"),
        w("w2", "cp", "out", "r1", "a"),
        w("w3", "cp", "out", "r3", "a"),
        w("w4", "r1", "b", "r2", "a"),
        w("w5", "r2", "b", "g1", "gnd"),
        w("w6", "r3", "b", "g1", "gnd"),
        w("w7", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&p3, "practice-03-series-parallel", None).passed);

    // Practice 04
    let mut p4 = base_doc();
    p4.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(10000.0))]),
        c("c1", ComponentKind::Capacitor, "C1", vec![("capacitance", PropertyValue::Number(100e-6))]),
        c("vp", ComponentKind::VoltageProbe, "VP1", vec![]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    p4.wires = vec![
        w("w1", "v1", "pos", "r1", "a"),
        w("w2", "r1", "b", "c1", "a"),
        w("w3", "c1", "a", "vp", "in"),
        w("w4", "c1", "b", "g1", "gnd"),
        w("w5", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&p4, "practice-04-rc", None).passed);

    // Practice 05
    let mut p5 = base_doc();
    p5.components = vec![
        c("in1", ComponentKind::LogicInput, "IN1", vec![]),
        c("in2", ComponentKind::LogicInput, "IN2", vec![]),
        c("u1", ComponentKind::AndGate, "U1", vec![]),
        c("lp", ComponentKind::LogicProbe, "LP1", vec![]),
    ];
    p5.wires = vec![
        w("w1", "in1", "out", "u1", "a"),
        w("w2", "in2", "out", "u1", "b"),
        w("w3", "u1", "out", "lp", "in"),
    ];
    assert!(validate_objective(&p5, "practice-05-logic", None).passed);
}

#[test]
fn all_ten_challenges_pass_with_valid_circuits() {
    // Challenge 01 (9V safe LED)
    let mut c1 = base_doc();
    c1.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(9.0))]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(470.0))]),
        c("d1", ComponentKind::Led, "LED1", vec![]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    c1.wires = vec![
        w("w1", "v1", "pos", "r1", "a"),
        w("w2", "r1", "b", "d1", "anode"),
        w("w3", "d1", "cathode", "g1", "gnd"),
        w("w4", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&c1, "challenge-01-safe-led", None).passed);

    // Challenge 02 (10V -> 5V divider)
    let mut c2 = base_doc();
    c2.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(10.0))]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(2000.0))]),
        c("r2", ComponentKind::Resistor, "R2", vec![("resistance", PropertyValue::Number(2000.0))]),
        c("vp", ComponentKind::VoltageProbe, "VP1", vec![]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    c2.wires = vec![
        w("w1", "v1", "pos", "r1", "a"),
        w("w2", "r1", "b", "r2", "a"),
        w("w3", "r2", "a", "vp", "in"),
        w("w4", "r2", "b", "g1", "gnd"),
        w("w5", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&c2, "challenge-02-5v-divider", None).passed);

    // Challenge 03 (Parallel 1k & 2k)
    let mut c3 = base_doc();
    c3.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(10.0))]),
        c("cp", ComponentKind::CurrentProbe, "CP1", vec![]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(1000.0))]),
        c("r2", ComponentKind::Resistor, "R2", vec![("resistance", PropertyValue::Number(2000.0))]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    c3.wires = vec![
        w("w1", "v1", "pos", "cp", "in"),
        w("w2", "cp", "out", "r1", "a"),
        w("w3", "cp", "out", "r2", "a"),
        w("w4", "r1", "b", "g1", "gnd"),
        w("w5", "r2", "b", "g1", "gnd"),
        w("w6", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&c3, "challenge-03-parallel-power", None).passed);

    // Challenge 04 (RC Beacon)
    let mut c4 = base_doc();
    c4.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(10000.0))]),
        c("c1", ComponentKind::Capacitor, "C1", vec![("capacitance", PropertyValue::Number(100e-6))]),
        c("vp", ComponentKind::VoltageProbe, "VP1", vec![]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    c4.wires = vec![
        w("w1", "v1", "pos", "r1", "a"),
        w("w2", "r1", "b", "c1", "a"),
        w("w3", "c1", "a", "vp", "in"),
        w("w4", "c1", "b", "g1", "gnd"),
        w("w5", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&c4, "challenge-04-rc-beacon", None).passed);

    // Challenge 05 (Logic Lock: IN1=1, IN2=0)
    let mut c5 = base_doc();
    c5.components = vec![
        c("in1", ComponentKind::LogicInput, "IN1", vec![]),
        c("in2", ComponentKind::LogicInput, "IN2", vec![]),
        c("u_not", ComponentKind::NotGate, "U1", vec![]),
        c("u_and", ComponentKind::AndGate, "U2", vec![]),
        c("lp", ComponentKind::LogicProbe, "LP1", vec![]),
    ];
    c5.wires = vec![
        w("w1", "in2", "out", "u_not", "a"),
        w("w2", "in1", "out", "u_and", "a"),
        w("w3", "u_not", "out", "u_and", "b"),
        w("w4", "u_and", "out", "lp", "in"),
    ];
    assert!(validate_objective(&c5, "challenge-05-logic-lock", None).passed);

    // Challenge 06 (Blinking Signal: 2 Hz, 30% duty)
    let mut c6 = base_doc();
    c6.components = vec![
        c("clk", ComponentKind::ClockSource, "CLK1", vec![
            ("frequency", PropertyValue::Number(2.0)),
            ("duty_cycle", PropertyValue::Number(0.3)),
        ]),
        c("lp", ComponentKind::LogicProbe, "LP1", vec![]),
    ];
    c6.wires = vec![w("w1", "clk", "out", "lp", "in")];
    assert!(validate_objective(&c6, "challenge-06-blinking-signal", None).passed);

    // Challenge 07 (Power budget <= 50mW at >=5V)
    let mut c7 = base_doc();
    c7.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(1500.0))]),
        c("r2", ComponentKind::Resistor, "R2", vec![("resistance", PropertyValue::Number(1500.0))]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    c7.wires = vec![
        w("w1", "v1", "pos", "r1", "a"),
        w("w2", "v1", "pos", "r2", "a"),
        w("w3", "r1", "b", "g1", "gnd"),
        w("w4", "r2", "b", "g1", "gnd"),
        w("w5", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&c7, "challenge-07-power-budget", None).passed);

    // Challenge 08 (Sensor Threshold)
    let mut c8 = base_doc();
    c8.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(3300.0))]),
        c("rs", ComponentKind::SensorResistor, "RS1", vec![
            ("resistance", PropertyValue::Number(1000.0)),
            ("low_resistance", PropertyValue::Number(1000.0)),
            ("high_resistance", PropertyValue::Number(10000.0)),
        ]),
        c("tp", ComponentKind::ThresholdProbe, "TP1", vec![("threshold_voltage", PropertyValue::Number(2.5))]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    c8.wires = vec![
        w("w1", "v1", "pos", "r1", "a"),
        w("w2", "r1", "b", "rs", "a"),
        w("w3", "rs", "a", "tp", "in"),
        w("w4", "rs", "b", "g1", "gnd"),
        w("w5", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&c8, "challenge-08-sensor-threshold", None).passed);

    // Challenge 09 (Traffic Controller)
    let mut c9 = base_doc();
    c9.components = vec![
        c("clk", ComponentKind::ClockSource, "CLK1", vec![("frequency", PropertyValue::Number(1.0))]),
        c("seq", ComponentKind::TrafficSequencer, "SEQ1", vec![]),
        c("lr", ComponentKind::LogicProbe, "LP_R", vec![]),
        c("ly", ComponentKind::LogicProbe, "LP_Y", vec![]),
        c("lg", ComponentKind::LogicProbe, "LP_G", vec![]),
    ];
    c9.wires = vec![
        w("w1", "clk", "out", "seq", "clk"),
        w("w2", "seq", "red", "lr", "in"),
        w("w3", "seq", "yellow", "ly", "in"),
        w("w4", "seq", "green", "lg", "in"),
    ];
    assert!(validate_objective(&c9, "challenge-09-traffic-controller", None).passed);

    // Challenge 10 (Mini Circuit: 3.3V divider rubric + custom title & note)
    let mut c10 = base_doc();
    c10.components = vec![
        c("v1", ComponentKind::DcVoltageSource, "V1", vec![("voltage", PropertyValue::Number(5.0))]),
        c("r1", ComponentKind::Resistor, "R1", vec![("resistance", PropertyValue::Number(1700.0))]),
        c("r2", ComponentKind::Resistor, "R2", vec![("resistance", PropertyValue::Number(3300.0))]),
        c("vp", ComponentKind::VoltageProbe, "VP1", vec![]),
        c("g1", ComponentKind::Ground, "GND1", vec![]),
    ];
    c10.wires = vec![
        w("w1", "v1", "pos", "r1", "a"),
        w("w2", "r1", "b", "r2", "a"),
        w("w3", "r2", "a", "vp", "in"),
        w("w4", "r2", "b", "g1", "gnd"),
        w("w5", "v1", "neg", "g1", "gnd"),
    ];
    assert!(validate_objective(&c10, "challenge-10-mini-circuit", Some("regulated_divider")).passed);
}
