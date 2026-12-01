use crate::mna::solve_linear_system;
use circuit_core::{
    build_netlist, get_bool_prop, get_num_prop, get_str_prop, pins_for_kind,
    validate_document_components, CircuitDocument, ComponentInstance, ComponentKind, Diagnostic,
    DiagnosticSeverity, Netlist, SimulationMode, SimulationResult, SimulationStatus, SOLVER_VERSION,
};
use std::collections::{BTreeMap, BTreeSet, VecDeque};

const THERMAL_VOLTAGE: f64 = 0.02585;
const DIODE_IDEALITY: f64 = 1.5;
const G_MIN: f64 = 1e-11;
const SINGULAR_TOL: f64 = 1e-12;

#[derive(Debug, Clone)]
pub struct NonlinearJunction {
    pub comp_id: String,
    pub channel_key: Option<String>,
    pub anode_idx: Option<usize>,
    pub internal_idx: Option<usize>,
    pub v_ref: f64,
    pub i_ref: f64,
    pub n_vt: f64,
}

#[derive(Debug, Clone)]
pub struct BoardPinDrive {
    pub pin_id: &'static str,
    pub voltage: f64,
    pub r_out: f64,
}

pub fn board_pin_drives(comp: &ComponentInstance, time_s: Option<f64>) -> Vec<BoardPinDrive> {
    let t = time_s.unwrap_or(0.0);
    let prog = get_str_prop(comp, "program", "default");
    let hz = get_num_prop(comp, "blink_hz", 1.0).clamp(0.1, 100.0);
    let period = 1.0 / hz;
    let phase = ((t % period) + period) % period / period;
    let blink_high = if phase < 0.5 { 1.0 } else { 0.0 };

    match comp.kind {
        ComponentKind::ArduinoUno => {
            let mut d2 = 0.0;
            let mut d3 = 0.0;
            let mut d4 = 0.0;
            let mut d5 = 0.0;
            let d13;
            match prog {
                "all_high" => {
                    d2 = 5.0; d3 = 5.0; d4 = 5.0; d5 = 5.0; d13 = 5.0;
                }
                "traffic_lights" => {
                    let step = ((t * hz).floor() as usize) % 3;
                    if step == 0 { d2 = 5.0; }
                    else if step == 1 { d4 = 5.0; }
                    else { d3 = 5.0; }
                    d13 = if step == 0 { 5.0 } else { 0.0 };
                }
                "pwm_d5" => {
                    let duty = get_num_prop(comp, "pwm_duty", 0.5).clamp(0.05, 0.95);
                    d5 = if phase < duty { 5.0 } else { 0.0 };
                    d13 = 5.0;
                }
                _ => {
                    // default: blink_d13
                    d13 = 5.0 * blink_high;
                    d2 = 5.0;
                }
            }
            vec![
                BoardPinDrive { pin_id: "5v", voltage: 5.0, r_out: 0.1 },
                BoardPinDrive { pin_id: "3v3", voltage: 3.3, r_out: 0.1 },
                BoardPinDrive { pin_id: "d2", voltage: d2, r_out: 40.0 },
                BoardPinDrive { pin_id: "d3", voltage: d3, r_out: 40.0 },
                BoardPinDrive { pin_id: "d4", voltage: d4, r_out: 40.0 },
                BoardPinDrive { pin_id: "d5", voltage: d5, r_out: 40.0 },
                BoardPinDrive { pin_id: "d13", voltage: d13, r_out: 40.0 },
            ]
        }
        ComponentKind::Esp32Devkit => {
            let dac_v = get_num_prop(comp, "dac_voltage", 1.65).clamp(0.0, 3.3);
            let g2;
            let mut g4 = 0.0;
            let mut g5 = 0.0;
            let mut g12 = 0.0;
            let mut dac1 = dac_v;
            match prog {
                "all_high" => {
                    g2 = 3.3; g4 = 3.3; g5 = 3.3; g12 = 3.3;
                }
                "dac_ramp" => {
                    dac1 = 3.3 * phase;
                    g2 = 3.3 * blink_high;
                }
                "wifi_beacon" => {
                    g2 = if phase < 0.25 { 3.3 } else { 0.0 };
                    g4 = if phase >= 0.25 && phase < 0.5 { 3.3 } else { 0.0 };
                    g5 = 3.3;
                }
                _ => {
                    // default: blink_gpio2
                    g2 = 3.3 * blink_high;
                    g4 = 3.3;
                }
            }
            vec![
                BoardPinDrive { pin_id: "3v3", voltage: 3.3, r_out: 0.1 },
                BoardPinDrive { pin_id: "vin", voltage: 5.0, r_out: 0.1 },
                BoardPinDrive { pin_id: "gpio2", voltage: g2, r_out: 40.0 },
                BoardPinDrive { pin_id: "gpio4", voltage: g4, r_out: 40.0 },
                BoardPinDrive { pin_id: "gpio5", voltage: g5, r_out: 40.0 },
                BoardPinDrive { pin_id: "gpio12", voltage: g12, r_out: 40.0 },
                BoardPinDrive { pin_id: "dac1", voltage: dac1, r_out: 100.0 },
            ]
        }
        ComponentKind::RpiPico => {
            let mut gp0 = 0.0;
            let mut gp1 = 0.0;
            let mut gp2 = 0.0;
            let mut gp15 = 0.0;
            let gp25;
            match prog {
                "all_high" => {
                    gp0 = 3.3; gp1 = 3.3; gp2 = 3.3; gp15 = 3.3; gp25 = 3.3;
                }
                "chaser" => {
                    let step = ((t * hz).floor() as usize) % 4;
                    if step == 0 { gp0 = 3.3; }
                    else if step == 1 { gp1 = 3.3; }
                    else if step == 2 { gp2 = 3.3; }
                    else { gp15 = 3.3; }
                    gp25 = 3.3 * blink_high;
                }
                _ => {
                    gp25 = 3.3 * blink_high;
                    gp0 = 3.3 * blink_high;
                }
            }
            vec![
                BoardPinDrive { pin_id: "vsys", voltage: 5.0, r_out: 0.1 },
                BoardPinDrive { pin_id: "3v3", voltage: 3.3, r_out: 0.1 },
                BoardPinDrive { pin_id: "gp0", voltage: gp0, r_out: 40.0 },
                BoardPinDrive { pin_id: "gp1", voltage: gp1, r_out: 40.0 },
                BoardPinDrive { pin_id: "gp2", voltage: gp2, r_out: 40.0 },
                BoardPinDrive { pin_id: "gp15", voltage: gp15, r_out: 40.0 },
                BoardPinDrive { pin_id: "gp25", voltage: gp25, r_out: 40.0 },
            ]
        }
        _ => vec![],
    }
}

pub fn active_switch_edges(comp: &ComponentInstance, time_s: Option<f64>) -> Vec<(&'static str, &'static str)> {
    match comp.kind {
        ComponentKind::Switch => {
            let mut closed = get_bool_prop(comp, "closed", true);
            let auto_t = get_num_prop(comp, "auto_toggle_time", 0.0);
            if let Some(t) = time_s {
                if auto_t > 0.0 && t >= auto_t {
                    closed = !closed;
                }
            }
            if closed {
                vec![("a", "b")]
            } else {
                vec![]
            }
        }
        ComponentKind::SpdtSwitch => {
            let mut pos = get_str_prop(comp, "position", "a");
            let auto_t = get_num_prop(comp, "auto_toggle_time", 0.0);
            if let Some(t) = time_s {
                if auto_t > 0.0 && t >= auto_t {
                    pos = if pos == "a" { "b" } else { "a" };
                }
            }
            if pos == "b" {
                vec![("com", "b")]
            } else {
                vec![("com", "a")]
            }
        }
        _ => vec![],
    }
}

pub fn check_analog_topology(
    doc: &CircuitDocument,
    netlist: &Netlist,
    include_reactive: bool,
    time_s: Option<f64>,
) -> Vec<Diagnostic> {
    let mut diags = Vec::new();
    diags.extend(netlist.diagnostics.clone());

    if netlist.ground_net_id.is_none() {
        diags.push(Diagnostic {
            severity: DiagnosticSeverity::Error,
            code: "NO_GROUND".to_string(),
            message: "No ground reference node found in the circuit.".to_string(),
            related_ids: vec![],
            suggested_fix: Some(
                "Place a Ground component and wire it to your circuit's negative reference net."
                    .to_string(),
            ),
        });
        return diags;
    }

    let mut adj: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
    let mut active_nets: BTreeSet<String> = BTreeSet::new();

    let net_of = |cid: &str, pid: &str| -> Option<String> {
        netlist.pin_to_net.get(&format!("{}:{}", cid, pid)).cloned()
    };

    let mut net_member_count: BTreeMap<String, usize> = BTreeMap::new();
    for net in &netlist.nets {
        net_member_count.insert(net.id.clone(), net.pins.len());
    }

    for comp in &doc.components {
        let mut connect = |p1: &str, p2: &str| {
            if let (Some(n1), Some(n2)) = (net_of(&comp.id, p1), net_of(&comp.id, p2)) {
                active_nets.insert(n1.clone());
                active_nets.insert(n2.clone());
                adj.entry(n1.clone()).or_default().insert(n2.clone());
                adj.entry(n2).or_default().insert(n1);
            }
        };

        match comp.kind {
            ComponentKind::Resistor | ComponentKind::SensorResistor | ComponentKind::Inductor => {
                connect("a", "b")
            }
            ComponentKind::Potentiometer => {
                connect("ccw", "wiper");
                connect("wiper", "cw");
            }
            ComponentKind::Diode | ComponentKind::Led => connect("anode", "cathode"),
            ComponentKind::RgbLed => {
                connect("r", "cathode");
                connect("g", "cathode");
                connect("b", "cathode");
            }
            ComponentKind::DcVoltageSource | ComponentKind::Buzzer | ComponentKind::DcMotor => {
                connect("pos", "neg")
            }
            ComponentKind::DcCurrentSource => connect("out", "in"),
            ComponentKind::CurrentProbe => connect("in", "out"),
            ComponentKind::Capacitor => {
                if include_reactive {
                    connect("a", "b");
                } else {
                    if let Some(n1) = net_of(&comp.id, "a") {
                        active_nets.insert(n1);
                    }
                    if let Some(n2) = net_of(&comp.id, "b") {
                        active_nets.insert(n2);
                    }
                }
            }
            ComponentKind::Switch | ComponentKind::SpdtSwitch => {
                for (p1, p2) in active_switch_edges(comp, time_s) {
                    connect(p1, p2);
                }
            }
            ComponentKind::Ground => {
                if let Some(ng) = net_of(&comp.id, "gnd") {
                    active_nets.insert(ng);
                }
            }
            ComponentKind::ArduinoUno | ComponentKind::Esp32Devkit | ComponentKind::RpiPico => {
                for drv in board_pin_drives(comp, time_s) {
                    if let Some(n) = net_of(&comp.id, drv.pin_id) {
                        if net_member_count.get(&n).copied().unwrap_or(0) > 1 {
                            connect("gnd", drv.pin_id);
                        }
                    }
                }
            }
            ComponentKind::VoltageProbe | ComponentKind::ThresholdProbe => {
                if let Some(n) = net_of(&comp.id, "in") {
                    if net_member_count.get(&n).copied().unwrap_or(0) <= 1 {
                        diags.push(Diagnostic {
                            severity: DiagnosticSeverity::Warning,
                            code: "FLOATING_NODE".to_string(),
                            message: format!("{} is not wired to any circuit node.", comp.designator),
                            related_ids: vec![comp.id.clone()],
                            suggested_fix: Some("Wire the probe input to the node you want to measure.".to_string()),
                        });
                    }
                }
            }
            _ => {}
        }

        // Check unconnected terminals on standard passive/active components (skip boards, breadboards, SPDT, RGB LED unused colors, probes)
        if !matches!(
            comp.kind,
            ComponentKind::Ground
                | ComponentKind::VoltageProbe
                | ComponentKind::ThresholdProbe
                | ComponentKind::SpdtSwitch
                | ComponentKind::RgbLed
                | ComponentKind::Breadboard
                | ComponentKind::ArduinoUno
                | ComponentKind::Esp32Devkit
                | ComponentKind::RpiPico
                | ComponentKind::Potentiometer
        ) {
            for &pin in pins_for_kind(&comp.kind) {
                if let Some(n) = net_of(&comp.id, pin) {
                    if net_member_count.get(&n).copied().unwrap_or(0) <= 1 {
                        diags.push(Diagnostic {
                            severity: DiagnosticSeverity::Error,
                            code: "FLOATING_NODE".to_string(),
                            message: format!(
                                "Terminal '{}' on {} is unconnected (floating node).",
                                pin, comp.designator
                            ),
                            related_ids: vec![comp.id.clone()],
                            suggested_fix: Some(format!(
                                "Connect pin '{}' of {} to complete the circuit path.",
                                pin, comp.designator
                            )),
                        });
                    }
                }
            }
        }
    }

    if !diags.iter().any(|d| d.severity == DiagnosticSeverity::Error) {
        let mut visited: BTreeSet<String> = BTreeSet::new();
        let mut q = VecDeque::new();
        visited.insert("gnd".to_string());
        q.push_back("gnd".to_string());
        while let Some(cur) = q.pop_front() {
            if let Some(neighbors) = adj.get(&cur) {
                for nxt in neighbors {
                    if visited.insert(nxt.clone()) {
                        q.push_back(nxt.clone());
                    }
                }
            }
        }

        for net_id in &active_nets {
            if !visited.contains(net_id) {
                diags.push(Diagnostic {
                    severity: DiagnosticSeverity::Error,
                    code: "FLOATING_NODE".to_string(),
                    message: format!("Net '{}' has no DC conductive path to Ground.", net_id),
                    related_ids: vec![net_id.clone()],
                    suggested_fix: Some(
                        "Connect a return path or Ground reference to the isolated subcircuit."
                            .to_string(),
                    ),
                });
            }
        }
    }

    diags
}

pub fn solve_dc(doc: &CircuitDocument) -> SimulationResult {
    let mut diags = validate_document_components(doc);
    if diags.iter().any(|d| d.severity == DiagnosticSeverity::Error) {
        return SimulationResult::error(SimulationMode::Dc, diags);
    }

    let netlist = build_netlist(doc);
    let topo_diags = check_analog_topology(doc, &netlist, false, None);
    diags.extend(topo_diags);

    if diags.iter().any(|d| d.severity == DiagnosticSeverity::Error) {
        return SimulationResult::error(SimulationMode::Dc, diags);
    }

    solve_operating_point(
        doc,
        &netlist,
        &BTreeMap::new(),
        &BTreeMap::new(),
        None,
        diags,
        SimulationMode::Dc,
    )
}

#[derive(Debug, Clone)]
pub struct ReactiveCompanion {
    pub g_eq: f64,
    pub i_eq: f64,
}

pub fn solve_operating_point(
    doc: &CircuitDocument,
    netlist: &Netlist,
    cap_companions: &BTreeMap<String, ReactiveCompanion>,
    ind_companions: &BTreeMap<String, ReactiveCompanion>,
    time_s: Option<f64>,
    mut diags: Vec<Diagnostic>,
    mode: SimulationMode,
) -> SimulationResult {
    let mut net_to_idx: BTreeMap<String, usize> = BTreeMap::new();
    let mut idx_to_net: Vec<String> = Vec::new();
    for net in &netlist.nets {
        if !net.is_ground {
            let idx = idx_to_net.len();
            net_to_idx.insert(net.id.clone(), idx);
            idx_to_net.push(net.id.clone());
        }
    }

    let mut diode_internal_idx: BTreeMap<String, usize> = BTreeMap::new();
    let mut junctions: Vec<NonlinearJunction> = Vec::new();
    let mut board_pin_internal_idx: BTreeMap<String, usize> = BTreeMap::new();

    let net_idx = |cid: &str, pid: &str, map: &BTreeMap<String, usize>| -> Option<usize> {
        let net_id = netlist.pin_to_net.get(&format!("{}:{}", cid, pid))?;
        if net_id == "gnd" {
            None
        } else {
            map.get(net_id).copied()
        }
    };

    for comp in &doc.components {
        if matches!(comp.kind, ComponentKind::Diode | ComponentKind::Led) {
            let int_node = idx_to_net.len();
            idx_to_net.push(format!("__int_{}", comp.id));
            diode_internal_idx.insert(comp.id.clone(), int_node);

            let (vf, i_ref, default_rs) = if comp.kind == ComponentKind::Led {
                (get_num_prop(comp, "forward_voltage", 2.0), 0.015, 10.0)
            } else {
                (get_num_prop(comp, "forward_voltage", 0.7), 0.010, 0.5)
            };
            let rs = get_num_prop(comp, "series_resistance", default_rs).max(0.05);
            let v_ref = (vf - i_ref * rs).max(0.1);
            junctions.push(NonlinearJunction {
                comp_id: comp.id.clone(),
                channel_key: None,
                anode_idx: net_idx(&comp.id, "anode", &net_to_idx),
                internal_idx: Some(int_node),
                v_ref,
                i_ref,
                n_vt: DIODE_IDEALITY * THERMAL_VOLTAGE,
            });
        } else if comp.kind == ComponentKind::RgbLed {
            for (ch, vf) in [("r", 2.0_f64), ("g", 2.2_f64), ("b", 3.0_f64)] {
                let int_node = idx_to_net.len();
                let key = format!("{}:{}", comp.id, ch);
                idx_to_net.push(format!("__int_{}", key));
                diode_internal_idx.insert(key.clone(), int_node);
                let rs = 10.0_f64;
                let i_ref = 0.015_f64;
                let v_ref = (vf - i_ref * rs).max(0.1_f64);
                junctions.push(NonlinearJunction {
                    comp_id: comp.id.clone(),
                    channel_key: Some(ch.to_string()),
                    anode_idx: net_idx(&comp.id, ch, &net_to_idx),
                    internal_idx: Some(int_node),
                    v_ref,
                    i_ref,
                    n_vt: DIODE_IDEALITY * THERMAL_VOLTAGE,
                });
            }
        } else if comp.kind.is_board() {
            for drv in board_pin_drives(comp, time_s) {
                let int_node = idx_to_net.len();
                let key = format!("{}:{}", comp.id, drv.pin_id);
                idx_to_net.push(format!("__brd_{}", key));
                board_pin_internal_idx.insert(key, int_node);
            }
        }
    }

    enum AuxKind {
        VoltageSource {
            comp_id: String,
            pos: Option<usize>,
            neg: Option<usize>,
            voltage: f64,
        },
        CurrentProbe {
            comp_id: String,
            pin_in: Option<usize>,
            pin_out: Option<usize>,
        },
        ClosedSwitch {
            pos: Option<usize>,
            neg: Option<usize>,
        },
    }

    let mut aux_items: Vec<AuxKind> = Vec::new();
    let mut comp_aux_idx: BTreeMap<String, usize> = BTreeMap::new();

    for comp in &doc.components {
        match comp.kind {
            ComponentKind::DcVoltageSource => {
                let idx = idx_to_net.len() + aux_items.len();
                comp_aux_idx.insert(comp.id.clone(), idx);
                aux_items.push(AuxKind::VoltageSource {
                    comp_id: comp.id.clone(),
                    pos: net_idx(&comp.id, "pos", &net_to_idx),
                    neg: net_idx(&comp.id, "neg", &net_to_idx),
                    voltage: get_num_prop(comp, "voltage", 5.0),
                });
            }
            ComponentKind::CurrentProbe => {
                let idx = idx_to_net.len() + aux_items.len();
                comp_aux_idx.insert(comp.id.clone(), idx);
                aux_items.push(AuxKind::CurrentProbe {
                    comp_id: comp.id.clone(),
                    pin_in: net_idx(&comp.id, "in", &net_to_idx),
                    pin_out: net_idx(&comp.id, "out", &net_to_idx),
                });
            }
            ComponentKind::Switch | ComponentKind::SpdtSwitch => {
                for (p1, p2) in active_switch_edges(comp, time_s) {
                    let idx = idx_to_net.len() + aux_items.len();
                    comp_aux_idx.insert(comp.id.clone(), idx);
                    aux_items.push(AuxKind::ClosedSwitch {
                        pos: net_idx(&comp.id, p1, &net_to_idx),
                        neg: net_idx(&comp.id, p2, &net_to_idx),
                    });
                }
            }
            _ if comp.kind.is_board() => {
                let gnd_n = net_idx(&comp.id, "gnd", &net_to_idx);
                for drv in board_pin_drives(comp, time_s) {
                    let key = format!("{}:{}", comp.id, drv.pin_id);
                    let int_n = board_pin_internal_idx.get(&key).copied();
                    let idx = idx_to_net.len() + aux_items.len();
                    comp_aux_idx.insert(key, idx);
                    aux_items.push(AuxKind::VoltageSource {
                        comp_id: comp.id.clone(),
                        pos: int_n,
                        neg: gnd_n,
                        voltage: drv.voltage,
                    });
                }
            }
            _ => {}
        }
    }

    let num_nodes = idx_to_net.len();
    let dim = num_nodes + aux_items.len();

    let mut x = vec![0.0; dim];
    let max_iters = if junctions.is_empty() { 1 } else { 80 };

    for iter in 0..max_iters {
        let mut a = vec![vec![0.0; dim]; dim];
        let mut b = vec![0.0; dim];

        for i in 0..num_nodes {
            a[i][i] += G_MIN;
        }

        let stamp_conductance = |mat: &mut Vec<Vec<f64>>, n1: Option<usize>, n2: Option<usize>, g: f64| {
            if let Some(i) = n1 {
                mat[i][i] += g;
                if let Some(j) = n2 {
                    mat[i][j] -= g;
                    mat[j][i] -= g;
                }
            }
            if let Some(j) = n2 {
                mat[j][j] += g;
            }
        };

        let stamp_current = |rhs: &mut Vec<f64>, from: Option<usize>, to: Option<usize>, curr: f64| {
            if let Some(i) = from {
                rhs[i] -= curr;
            }
            if let Some(j) = to {
                rhs[j] += curr;
            }
        };

        for comp in &doc.components {
            match comp.kind {
                ComponentKind::Resistor | ComponentKind::SensorResistor => {
                    let r = get_num_prop(comp, "resistance", 1000.0);
                    let n1 = net_idx(&comp.id, "a", &net_to_idx);
                    let n2 = net_idx(&comp.id, "b", &net_to_idx);
                    stamp_conductance(&mut a, n1, n2, 1.0 / r);
                }
                ComponentKind::Potentiometer => {
                    let r_tot = get_num_prop(comp, "total_resistance", 10000.0);
                    let alpha = get_num_prop(comp, "wiper_position", 0.5).clamp(0.0, 1.0);
                    let r1 = (alpha * r_tot).max(1.0);
                    let r2 = ((1.0 - alpha) * r_tot).max(1.0);
                    let n_ccw = net_idx(&comp.id, "ccw", &net_to_idx);
                    let n_wip = net_idx(&comp.id, "wiper", &net_to_idx);
                    let n_cw = net_idx(&comp.id, "cw", &net_to_idx);
                    stamp_conductance(&mut a, n_ccw, n_wip, 1.0 / r1);
                    stamp_conductance(&mut a, n_wip, n_cw, 1.0 / r2);
                }
                ComponentKind::Buzzer => {
                    let r = get_num_prop(comp, "resistance", 150.0).max(1.0);
                    let n1 = net_idx(&comp.id, "pos", &net_to_idx);
                    let n2 = net_idx(&comp.id, "neg", &net_to_idx);
                    stamp_conductance(&mut a, n1, n2, 1.0 / r);
                }
                ComponentKind::DcMotor => {
                    let r = get_num_prop(comp, "armature_resistance", 12.0).max(0.5);
                    let n1 = net_idx(&comp.id, "pos", &net_to_idx);
                    let n2 = net_idx(&comp.id, "neg", &net_to_idx);
                    stamp_conductance(&mut a, n1, n2, 1.0 / r);
                }
                ComponentKind::DcCurrentSource => {
                    let i_val = get_num_prop(comp, "current", 0.01);
                    let n_in = net_idx(&comp.id, "in", &net_to_idx);
                    let n_out = net_idx(&comp.id, "out", &net_to_idx);
                    stamp_current(&mut b, n_in, n_out, i_val);
                }
                ComponentKind::Capacitor => {
                    if let Some(cap) = cap_companions.get(&comp.id) {
                        let n1 = net_idx(&comp.id, "a", &net_to_idx);
                        let n2 = net_idx(&comp.id, "b", &net_to_idx);
                        stamp_conductance(&mut a, n1, n2, cap.g_eq);
                        stamp_current(&mut b, n2, n1, cap.i_eq);
                    }
                }
                ComponentKind::Inductor => {
                    let n1 = net_idx(&comp.id, "a", &net_to_idx);
                    let n2 = net_idx(&comp.id, "b", &net_to_idx);
                    if let Some(ind) = ind_companions.get(&comp.id) {
                        stamp_conductance(&mut a, n1, n2, ind.g_eq);
                        // I_L = g_eq*(Va - Vb) + i_eq leaves `a`, enters `b`
                        stamp_current(&mut b, n1, n2, ind.i_eq);
                    } else {
                        // DC steady state: low winding resistance (0.05 Ohm)
                        stamp_conductance(&mut a, n1, n2, 1.0 / 0.05);
                    }
                }
                ComponentKind::Diode | ComponentKind::Led => {
                    let default_rs = if comp.kind == ComponentKind::Led { 10.0 } else { 0.5 };
                    let rs = get_num_prop(comp, "series_resistance", default_rs).max(0.05);
                    let int_node = diode_internal_idx.get(&comp.id).copied();
                    let cat_node = net_idx(&comp.id, "cathode", &net_to_idx);
                    stamp_conductance(&mut a, int_node, cat_node, 1.0 / rs);
                }
                ComponentKind::RgbLed => {
                    let cat_node = net_idx(&comp.id, "cathode", &net_to_idx);
                    for ch in ["r", "g", "b"] {
                        let int_node = diode_internal_idx.get(&format!("{}:{}", comp.id, ch)).copied();
                        stamp_conductance(&mut a, int_node, cat_node, 1.0 / 10.0);
                    }
                }
                _ if comp.kind.is_board() => {
                    for drv in board_pin_drives(comp, time_s) {
                        let key = format!("{}:{}", comp.id, drv.pin_id);
                        let int_n = board_pin_internal_idx.get(&key).copied();
                        let ext_n = net_idx(&comp.id, drv.pin_id, &net_to_idx);
                        stamp_conductance(&mut a, int_n, ext_n, 1.0 / drv.r_out);
                    }
                }
                _ => {}
            }
        }

        for jn in &junctions {
            let va = jn.anode_idx.map(|i| x[i]).unwrap_or(0.0);
            let vj = jn.internal_idx.map(|i| x[i]).unwrap_or(0.0);
            let vd = va - vj;

            let delta = (vd - jn.v_ref) / jn.n_vt;
            let (id, gd) = if delta <= 12.0 {
                let exp_term = delta.clamp(-60.0, 12.0).exp();
                let i_s = jn.i_ref * (-jn.v_ref / jn.n_vt).clamp(-60.0, 0.0).exp();
                let curr = jn.i_ref * exp_term - i_s + G_MIN * vd;
                let cond = (jn.i_ref / jn.n_vt) * exp_term + G_MIN;
                (curr, cond)
            } else {
                let exp12 = 12.0_f64.exp();
                let g12 = (jn.i_ref / jn.n_vt) * exp12 + G_MIN;
                let i12 = jn.i_ref * exp12 + G_MIN * (jn.v_ref + 12.0 * jn.n_vt);
                let excess_v = vd - (jn.v_ref + 12.0 * jn.n_vt);
                (i12 + g12 * excess_v, g12)
            };

            let i_eq = id - gd * vd;
            stamp_conductance(&mut a, jn.anode_idx, jn.internal_idx, gd);
            stamp_current(&mut b, jn.anode_idx, jn.internal_idx, i_eq);
        }

        for (offset, item) in aux_items.iter().enumerate() {
            let k = num_nodes + offset;
            match item {
                AuxKind::VoltageSource { pos, neg, voltage, .. } => {
                    if let Some(p) = *pos {
                        a[p][k] -= 1.0;
                        a[k][p] += 1.0;
                    }
                    if let Some(n) = *neg {
                        a[n][k] += 1.0;
                        a[k][n] -= 1.0;
                    }
                    b[k] = *voltage;
                }
                AuxKind::CurrentProbe { pin_in, pin_out, .. } => {
                    if let Some(p) = *pin_in {
                        a[p][k] += 1.0;
                        a[k][p] += 1.0;
                    }
                    if let Some(n) = *pin_out {
                        a[n][k] -= 1.0;
                        a[k][n] -= 1.0;
                    }
                    b[k] = 0.0;
                }
                AuxKind::ClosedSwitch { pos, neg } => {
                    if let Some(p) = *pos {
                        a[p][k] -= 1.0;
                        a[k][p] += 1.0;
                    }
                    if let Some(n) = *neg {
                        a[n][k] += 1.0;
                        a[k][n] -= 1.0;
                    }
                    b[k] = 0.0;
                }
            }
        }

        let next_x = match solve_linear_system(a, b, SINGULAR_TOL) {
            Ok(sol) => sol,
            Err(bad_col) => {
                if bad_col >= num_nodes {
                    let aux_item = &aux_items[bad_col - num_nodes];
                    let rel = match aux_item {
                        AuxKind::VoltageSource { comp_id, .. }
                        | AuxKind::CurrentProbe { comp_id, .. } => vec![comp_id.clone()],
                        AuxKind::ClosedSwitch { .. } => vec![],
                    };
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "SHORTED_SOURCE".to_string(),
                        message: "Ideal voltage source loop or direct short circuit detected.".to_string(),
                        related_ids: rel,
                        suggested_fix: Some(
                            "Ensure ideal voltage sources are not shorted directly together or across a zero-ohm path."
                                .to_string(),
                        ),
                    });
                } else {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "SINGULAR_MATRIX".to_string(),
                        message: "Circuit equations cannot be solved (singular matrix).".to_string(),
                        related_ids: vec![],
                        suggested_fix: Some(
                            "Check for floating subcircuits, open loops, or contradictory ideal sources."
                                .to_string(),
                        ),
                    });
                }
                return SimulationResult::error(mode, diags);
            }
        };

        if junctions.is_empty() {
            x = next_x;
            break;
        } else {
            let mut max_diff = 0.0_f64;
            for i in 0..dim {
                max_diff = max_diff.max((next_x[i] - x[i]).abs());
            }
            let mut alpha = 1.0_f64;
            for jn in &junctions {
                let va_old = jn.anode_idx.map(|i| x[i]).unwrap_or(0.0);
                let vj_old = jn.internal_idx.map(|i| x[i]).unwrap_or(0.0);
                let vd_old = va_old - vj_old;
                let va_new = jn.anode_idx.map(|i| next_x[i]).unwrap_or(0.0);
                let vj_new = jn.internal_idx.map(|i| next_x[i]).unwrap_or(0.0);
                let vd_new = va_new - vj_new;
                let dv = (vd_new - vd_old).abs();
                if dv > 0.25 {
                    alpha = alpha.min(0.25 / dv);
                }
            }
            for i in 0..dim {
                x[i] = x[i] + alpha * (next_x[i] - x[i]);
            }
            if max_diff < 1e-7 && iter > 0 {
                break;
            }
        }
    }

    let mut node_voltages: BTreeMap<String, f64> = BTreeMap::new();
    node_voltages.insert("gnd".to_string(), 0.0);
    for (idx, net_id) in idx_to_net.iter().enumerate() {
        if !net_id.starts_with("__int_") && !net_id.starts_with("__brd_") {
            node_voltages.insert(net_id.clone(), x[idx]);
        }
    }

    let get_v = |cid: &str, pid: &str| -> f64 {
        netlist
            .pin_to_net
            .get(&format!("{}:{}", cid, pid))
            .and_then(|nid| node_voltages.get(nid))
            .copied()
            .unwrap_or(0.0)
    };

    let mut branch_currents: BTreeMap<String, f64> = BTreeMap::new();
    let mut component_power: BTreeMap<String, f64> = BTreeMap::new();
    let mut logic_levels: BTreeMap<String, u8> = BTreeMap::new();

    for comp in &doc.components {
        match comp.kind {
            ComponentKind::Resistor | ComponentKind::SensorResistor => {
                let r = get_num_prop(comp, "resistance", 1000.0);
                let va = get_v(&comp.id, "a");
                let vb = get_v(&comp.id, "b");
                let curr = (va - vb) / r;
                branch_currents.insert(comp.id.clone(), curr);
                component_power.insert(comp.id.clone(), (va - vb) * curr);
            }
            ComponentKind::Potentiometer => {
                let r_tot = get_num_prop(comp, "total_resistance", 10000.0);
                let alpha = get_num_prop(comp, "wiper_position", 0.5).clamp(0.0, 1.0);
                let r1 = (alpha * r_tot).max(1.0);
                let r2 = ((1.0 - alpha) * r_tot).max(1.0);
                let v_ccw = get_v(&comp.id, "ccw");
                let v_wip = get_v(&comp.id, "wiper");
                let v_cw = get_v(&comp.id, "cw");
                let i1 = (v_ccw - v_wip) / r1;
                let i2 = (v_wip - v_cw) / r2;
                branch_currents.insert(comp.id.clone(), i1);
                component_power.insert(comp.id.clone(), (v_ccw - v_wip) * i1 + (v_wip - v_cw) * i2);
            }
            ComponentKind::Buzzer => {
                let r = get_num_prop(comp, "resistance", 150.0).max(1.0);
                let va = get_v(&comp.id, "pos");
                let vb = get_v(&comp.id, "neg");
                let curr = (va - vb) / r;
                branch_currents.insert(comp.id.clone(), curr);
                component_power.insert(comp.id.clone(), (va - vb) * curr);
            }
            ComponentKind::DcMotor => {
                let r = get_num_prop(comp, "armature_resistance", 12.0).max(0.5);
                let va = get_v(&comp.id, "pos");
                let vb = get_v(&comp.id, "neg");
                let curr = (va - vb) / r;
                branch_currents.insert(comp.id.clone(), curr);
                component_power.insert(comp.id.clone(), (va - vb) * curr);
            }
            ComponentKind::DcVoltageSource => {
                let v = get_num_prop(comp, "voltage", 5.0);
                let curr = comp_aux_idx.get(&comp.id).map(|&idx| x[idx]).unwrap_or(0.0);
                branch_currents.insert(comp.id.clone(), curr);
                component_power.insert(comp.id.clone(), v * curr);
            }
            ComponentKind::DcCurrentSource => {
                let curr = get_num_prop(comp, "current", 0.01);
                let v_out = get_v(&comp.id, "out");
                let v_in = get_v(&comp.id, "in");
                branch_currents.insert(comp.id.clone(), curr);
                component_power.insert(comp.id.clone(), (v_out - v_in) * curr);
            }
            ComponentKind::CurrentProbe => {
                let curr = comp_aux_idx.get(&comp.id).map(|&idx| x[idx]).unwrap_or(0.0);
                branch_currents.insert(comp.id.clone(), curr);
                component_power.insert(comp.id.clone(), 0.0);
            }
            ComponentKind::Switch | ComponentKind::SpdtSwitch => {
                let curr = comp_aux_idx.get(&comp.id).map(|&idx| x[idx]).unwrap_or(0.0);
                branch_currents.insert(comp.id.clone(), curr);
                component_power.insert(comp.id.clone(), 0.0);
            }
            ComponentKind::Diode | ComponentKind::Led => {
                let default_rs = if comp.kind == ComponentKind::Led { 10.0 } else { 0.5 };
                let rs = get_num_prop(comp, "series_resistance", default_rs).max(0.05);
                let va = get_v(&comp.id, "anode");
                let vc = get_v(&comp.id, "cathode");
                let vj = diode_internal_idx.get(&comp.id).map(|&idx| x[idx]).unwrap_or(vc);
                let curr = (vj - vc) / rs;
                branch_currents.insert(comp.id.clone(), curr);
                component_power.insert(comp.id.clone(), (va - vc) * curr);

                if comp.kind == ComponentKind::Led {
                    let max_i = get_num_prop(comp, "max_current", 0.030);
                    if curr > max_i {
                        diags.push(Diagnostic {
                            severity: DiagnosticSeverity::Warning,
                            code: "LED_OVERCURRENT".to_string(),
                            message: format!(
                                "{} current is {:.1} mA (exceeds {:.0} mA safe limit).",
                                comp.designator,
                                curr * 1000.0,
                                max_i * 1000.0
                            ),
                            related_ids: vec![comp.id.clone()],
                            suggested_fix: Some(
                                "Increase the series current-limiting resistor to keep LED current below 25 mA."
                                    .to_string(),
                            ),
                        });
                    }
                }
            }
            ComponentKind::RgbLed => {
                let vc = get_v(&comp.id, "cathode");
                let mut total_i = 0.0;
                let mut total_p = 0.0;
                for ch in ["r", "g", "b"] {
                    let key = format!("{}:{}", comp.id, ch);
                    let va = get_v(&comp.id, ch);
                    let vj = diode_internal_idx.get(&key).map(|&idx| x[idx]).unwrap_or(vc);
                    let curr = (vj - vc) / 10.0;
                    branch_currents.insert(key, curr);
                    total_i += curr;
                    total_p += (va - vc) * curr;
                }
                branch_currents.insert(comp.id.clone(), total_i);
                component_power.insert(comp.id.clone(), total_p);
            }
            ComponentKind::Capacitor => {
                if let Some(cap) = cap_companions.get(&comp.id) {
                    let va = get_v(&comp.id, "a");
                    let vb = get_v(&comp.id, "b");
                    let curr = cap.g_eq * (va - vb) - cap.i_eq;
                    branch_currents.insert(comp.id.clone(), curr);
                    component_power.insert(comp.id.clone(), (va - vb) * curr);
                } else {
                    branch_currents.insert(comp.id.clone(), 0.0);
                    component_power.insert(comp.id.clone(), 0.0);
                }
            }
            ComponentKind::Inductor => {
                let va = get_v(&comp.id, "a");
                let vb = get_v(&comp.id, "b");
                let curr = if let Some(ind) = ind_companions.get(&comp.id) {
                    ind.g_eq * (va - vb) + ind.i_eq
                } else {
                    (va - vb) / 0.05
                };
                branch_currents.insert(comp.id.clone(), curr);
                component_power.insert(comp.id.clone(), (va - vb) * curr);
            }
            _ if comp.kind.is_board() => {
                let mut total_p = 0.0;
                let mut total_i = 0.0;
                for drv in board_pin_drives(comp, time_s) {
                    let key = format!("{}:{}", comp.id, drv.pin_id);
                    let curr = comp_aux_idx.get(&key).map(|&idx| x[idx]).unwrap_or(0.0);
                    branch_currents.insert(key, curr);
                    total_i += curr;
                    total_p += drv.voltage * curr;
                    // Onboard LED state for board visualization
                    if matches!(drv.pin_id, "d13" | "gpio2" | "gp25") {
                        logic_levels.insert(comp.id.clone(), if drv.voltage >= 1.5 { 1 } else { 0 });
                    }
                }
                branch_currents.insert(comp.id.clone(), total_i);
                component_power.insert(comp.id.clone(), total_p);
            }
            _ => {}
        }
    }

    let status = if diags.iter().any(|d| d.severity == DiagnosticSeverity::Error) {
        SimulationStatus::Error
    } else if diags.iter().any(|d| d.severity == DiagnosticSeverity::Warning) {
        SimulationStatus::Warning
    } else {
        SimulationStatus::Success
    };

    SimulationResult {
        status,
        mode_used: mode,
        solver_version: SOLVER_VERSION.to_string(),
        elapsed_ms: 0.0,
        node_voltages,
        branch_currents,
        component_power,
        pin_nets: netlist.pin_to_net.clone(),
        logic_levels,
        waveforms: vec![],
        diagnostics: diags,
    }
}
