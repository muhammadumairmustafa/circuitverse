use circuit_core::{
    build_netlist, get_num_prop, get_str_prop, validate_document_components, CircuitDocument,
    ComponentKind, Diagnostic, DiagnosticSeverity, SimulationMode, SimulationResult,
    SimulationStatus, Waveform, WaveformSample, WaveformUnit, SOLVER_VERSION,
};
use std::collections::BTreeMap;

pub fn solve_digital(doc: &CircuitDocument) -> SimulationResult {
    let mut diags = validate_document_components(doc);
    if diags.iter().any(|d| d.severity == DiagnosticSeverity::Error) {
        return SimulationResult::error(SimulationMode::Logic, diags);
    }

    let netlist = build_netlist(doc);
    diags.extend(netlist.diagnostics.clone());

    // Warn on unconnected gate inputs
    for comp in &doc.components {
        let required_inputs: &[&str] = match comp.kind {
            ComponentKind::AndGate
            | ComponentKind::OrGate
            | ComponentKind::NandGate
            | ComponentKind::NorGate
            | ComponentKind::XorGate => &["a", "b"],
            ComponentKind::NotGate => &["a"],
            ComponentKind::TrafficSequencer => &["clk"],
            _ => &[],
        };
        for pin in required_inputs {
            if let Some(net_id) = netlist.pin_to_net.get(&format!("{}:{}", comp.id, pin)) {
                let member_count = netlist
                    .nets
                    .iter()
                    .find(|n| &n.id == net_id)
                    .map(|n| n.pins.len())
                    .unwrap_or(0);
                if member_count <= 1 {
                    diags.push(Diagnostic {
                        severity: DiagnosticSeverity::Error,
                        code: "FLOATING_NODE".to_string(),
                        message: format!(
                            "Input pin '{}' of {} is unconnected.",
                            pin, comp.designator
                        ),
                        related_ids: vec![comp.id.clone()],
                        suggested_fix: Some(format!(
                            "Connect a Logic Input, Clock, or gate output to pin '{}' of {}.",
                            pin, comp.designator
                        )),
                    });
                }
            }
        }
    }

    if diags.iter().any(|d| d.severity == DiagnosticSeverity::Error) {
        return SimulationResult::error(SimulationMode::Logic, diags);
    }

    let has_clock = doc
        .components
        .iter()
        .any(|c| matches!(c.kind, ComponentKind::ClockSource | ComponentKind::TrafficSequencer));

    let dt = doc.simulation.timestep_s.max(0.001);
    let duration = doc.simulation.duration_s.max(dt);
    let max_samples = doc.simulation.max_samples.max(1);

    let sample_times: Vec<f64> = if has_clock {
        let steps = (duration / dt).ceil() as usize;
        if steps + 1 > max_samples {
            diags.push(Diagnostic {
                severity: DiagnosticSeverity::Error,
                code: "MAX_SAMPLES_EXCEEDED".to_string(),
                message: format!(
                    "Requested {} samples exceeds maximum allowed limit of {} samples.",
                    steps + 1,
                    max_samples
                ),
                related_ids: vec![],
                suggested_fix: Some("Increase timestep or reduce simulation duration.".to_string()),
            });
            return SimulationResult::error(SimulationMode::Logic, diags);
        }
        (0..=steps).map(|s| (s as f64 * dt).min(duration)).collect()
    } else {
        vec![0.0]
    };

    // State for TrafficSequencer instances: (prev_clk, step_index)
    let mut seq_state: BTreeMap<String, (u8, usize)> = BTreeMap::new();
    for comp in &doc.components {
        if comp.kind == ComponentKind::TrafficSequencer {
            seq_state.insert(comp.id.clone(), (0, 0));
        }
    }

    // Prepare waveform recording
    let mut wave_map: BTreeMap<String, (String, Vec<WaveformSample>)> = BTreeMap::new();
    for comp in &doc.components {
        match comp.kind {
            ComponentKind::LogicInput
            | ComponentKind::ClockSource
            | ComponentKind::LogicProbe => {
                let label = get_str_prop(comp, "label", &comp.designator).to_string();
                wave_map.insert(comp.id.clone(), (label, Vec::with_capacity(sample_times.len())));
            }
            ComponentKind::TrafficSequencer => {
                for color in ["red", "yellow", "green"] {
                    wave_map.insert(
                        format!("{}:{}", comp.id, color),
                        (
                            format!("{}.{}", comp.designator, color.to_uppercase()),
                            Vec::with_capacity(sample_times.len()),
                        ),
                    );
                }
            }
            _ => {}
        }
    }

    let mut final_net_levels: BTreeMap<String, u8> = BTreeMap::new();
    let mut final_comp_levels: BTreeMap<String, u8> = BTreeMap::new();
    let mut oscillation_detected = false;

    for (step_idx, &t) in sample_times.iter().enumerate() {
        let mut net_levels: BTreeMap<String, u8> = BTreeMap::new();

        // 1. Drive primary sources (LogicInput, ClockSource)
        for comp in &doc.components {
            let level_opt = match comp.kind {
                ComponentKind::LogicInput => {
                    let s = get_num_prop(comp, "state", 0.0);
                    Some(if s >= 0.5 { 1 } else { 0 })
                }
                ComponentKind::ClockSource => {
                    let freq = get_num_prop(comp, "frequency", 1.0);
                    let duty = get_num_prop(comp, "duty_cycle", 0.5);
                    let period = 1.0 / freq;
                    let phase = ((t % period) + period) % period / period;
                    Some(if phase < duty { 1 } else { 0 })
                }
                _ => None,
            };

            if let Some(level) = level_opt {
                if let Some(nid) = netlist.pin_to_net.get(&format!("{}:out", comp.id)) {
                    net_levels.insert(nid.clone(), level);
                }
            }
        }

        // 2. Advance TrafficSequencer on clock rising edges (after reading clock)
        for comp in &doc.components {
            if comp.kind == ComponentKind::TrafficSequencer {
                let clk_level = netlist
                    .pin_to_net
                    .get(&format!("{}:clk", comp.id))
                    .and_then(|nid| net_levels.get(nid))
                    .copied()
                    .unwrap_or(0);

                let entry = seq_state.entry(comp.id.clone()).or_insert((0, 0));
                if step_idx > 0 && entry.0 == 0 && clk_level == 1 {
                    entry.1 = entry.1.wrapping_add(1);
                }
                entry.0 = clk_level;

                let sequence_str = get_str_prop(comp, "sequence", "red,green,yellow");
                let phases: Vec<&str> = sequence_str
                    .split(',')
                    .map(|s| s.trim())
                    .filter(|s| !s.is_empty())
                    .collect();
                let active_phase = if phases.is_empty() {
                    "red"
                } else {
                    phases[entry.1 % phases.len()]
                };

                let r = if active_phase.eq_ignore_ascii_case("red")
                    || active_phase.eq_ignore_ascii_case("red+yellow")
                {
                    1
                } else {
                    0
                };
                let y = if active_phase.eq_ignore_ascii_case("yellow")
                    || active_phase.eq_ignore_ascii_case("red+yellow")
                {
                    1
                } else {
                    0
                };
                let g = if active_phase.eq_ignore_ascii_case("green") {
                    1
                } else {
                    0
                };

                for (pin, val) in [("red", r), ("yellow", y), ("green", g)] {
                    if let Some(nid) = netlist.pin_to_net.get(&format!("{}:{}", comp.id, pin)) {
                        net_levels.insert(nid.clone(), val);
                    }
                }
            }
        }

        // 3. Iterative combinational gate relaxation
        let mut converged = false;
        for _ in 0..64 {
            let mut changed = false;
            for comp in &doc.components {
                let get_in = |pin: &str, levels: &BTreeMap<String, u8>| -> u8 {
                    netlist
                        .pin_to_net
                        .get(&format!("{}:{}", comp.id, pin))
                        .and_then(|nid| levels.get(nid))
                        .copied()
                        .unwrap_or(0)
                };

                let out_val = match comp.kind {
                    ComponentKind::AndGate => Some(get_in("a", &net_levels) & get_in("b", &net_levels)),
                    ComponentKind::OrGate => Some(get_in("a", &net_levels) | get_in("b", &net_levels)),
                    ComponentKind::NotGate => Some(1 - get_in("a", &net_levels)),
                    ComponentKind::NandGate => {
                        Some(1 - (get_in("a", &net_levels) & get_in("b", &net_levels)))
                    }
                    ComponentKind::NorGate => {
                        Some(1 - (get_in("a", &net_levels) | get_in("b", &net_levels)))
                    }
                    ComponentKind::XorGate => Some(get_in("a", &net_levels) ^ get_in("b", &net_levels)),
                    _ => None,
                };

                if let Some(val) = out_val {
                    if let Some(nid) = netlist.pin_to_net.get(&format!("{}:out", comp.id)) {
                        if net_levels.get(nid).copied() != Some(val) {
                            net_levels.insert(nid.clone(), val);
                            changed = true;
                        }
                    }
                }
            }
            if !changed {
                converged = true;
                break;
            }
        }

        if !converged {
            oscillation_detected = true;
        }

        // Record waveform samples
        for comp in &doc.components {
            match comp.kind {
                ComponentKind::LogicInput | ComponentKind::ClockSource => {
                    let val = netlist
                        .pin_to_net
                        .get(&format!("{}:out", comp.id))
                        .and_then(|nid| net_levels.get(nid))
                        .copied()
                        .unwrap_or(0);
                    if let Some((_, samples)) = wave_map.get_mut(&comp.id) {
                        samples.push(WaveformSample {
                            t,
                            value: val as f64,
                        });
                    }
                }
                ComponentKind::LogicProbe => {
                    let val = netlist
                        .pin_to_net
                        .get(&format!("{}:in", comp.id))
                        .and_then(|nid| net_levels.get(nid))
                        .copied()
                        .unwrap_or(0);
                    if let Some((_, samples)) = wave_map.get_mut(&comp.id) {
                        samples.push(WaveformSample {
                            t,
                            value: val as f64,
                        });
                    }
                }
                ComponentKind::TrafficSequencer => {
                    for color in ["red", "yellow", "green"] {
                        let val = netlist
                            .pin_to_net
                            .get(&format!("{}:{}", comp.id, color))
                            .and_then(|nid| net_levels.get(nid))
                            .copied()
                            .unwrap_or(0);
                        if let Some((_, samples)) = wave_map.get_mut(&format!("{}:{}", comp.id, color)) {
                            samples.push(WaveformSample {
                                t,
                                value: val as f64,
                            });
                        }
                    }
                }
                _ => {}
            }
        }

        final_net_levels = net_levels;
    }

    if oscillation_detected {
        diags.push(Diagnostic {
            severity: DiagnosticSeverity::Warning,
            code: "LOGIC_OSCILLATION".to_string(),
            message: "Combinational feedback loop did not settle within 64 iterations.".to_string(),
            related_ids: vec![],
            suggested_fix: Some("Break combinational feedback loops or use a clocked sequencer.".to_string()),
        });
    }

    // Populate node_voltages as 5.0V (HIGH) / 0.0V (LOW) for overlay clarity, plus logic_levels
    let mut node_voltages = BTreeMap::new();
    for (nid, &lvl) in &final_net_levels {
        node_voltages.insert(nid.clone(), if lvl > 0 { 5.0 } else { 0.0 });
    }
    for comp in &doc.components {
        let pin = match comp.kind {
            ComponentKind::LogicProbe => Some("in"),
            ComponentKind::LogicInput | ComponentKind::ClockSource => Some("out"),
            ComponentKind::AndGate
            | ComponentKind::OrGate
            | ComponentKind::NotGate
            | ComponentKind::NandGate
            | ComponentKind::NorGate
            | ComponentKind::XorGate => Some("out"),
            ComponentKind::Led => Some("anode"),
            _ => None,
        };
        if let Some(p) = pin {
            let lvl = netlist
                .pin_to_net
                .get(&format!("{}:{}", comp.id, p))
                .and_then(|nid| final_net_levels.get(nid))
                .copied()
                .unwrap_or(0);
            final_comp_levels.insert(comp.id.clone(), lvl);
        }
    }

    let waveforms = if has_clock {
        wave_map
            .into_iter()
            .map(|(signal_id, (label, samples))| Waveform {
                signal_id,
                label,
                unit: WaveformUnit::Logic,
                samples,
            })
            .collect()
    } else {
        vec![]
    };

    let status = if diags.iter().any(|d| d.severity == DiagnosticSeverity::Error) {
        SimulationStatus::Error
    } else if diags.iter().any(|d| d.severity == DiagnosticSeverity::Warning) {
        SimulationStatus::Warning
    } else {
        SimulationStatus::Success
    };

    SimulationResult {
        status,
        mode_used: SimulationMode::Logic,
        solver_version: SOLVER_VERSION.to_string(),
        elapsed_ms: 0.0,
        node_voltages,
        branch_currents: BTreeMap::new(),
        component_power: BTreeMap::new(),
        pin_nets: netlist.pin_to_net,
        logic_levels: final_comp_levels,
        waveforms,
        diagnostics: diags,
    }
}
