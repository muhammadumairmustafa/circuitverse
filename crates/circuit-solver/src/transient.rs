use crate::dc::{board_pin_drives, check_analog_topology, solve_operating_point, ReactiveCompanion};
use circuit_core::{
    build_netlist, get_num_prop, get_str_prop, validate_document_components, CircuitDocument,
    ComponentKind, Diagnostic, DiagnosticSeverity, SimulationMode, SimulationResult,
    SimulationStatus, Waveform, WaveformSample, WaveformUnit, SOLVER_VERSION,
};
use std::collections::BTreeMap;

pub fn solve_transient(doc: &CircuitDocument) -> SimulationResult {
    let mut diags = validate_document_components(doc);
    if diags.iter().any(|d| d.severity == DiagnosticSeverity::Error) {
        return SimulationResult::error(SimulationMode::Transient, diags);
    }

    let dt = doc.simulation.timestep_s;
    let duration = doc.simulation.duration_s;
    let max_samples = doc.simulation.max_samples.max(1);

    if !dt.is_finite() || !duration.is_finite() || dt <= 0.0 || duration <= 0.0 || dt >= duration {
        diags.push(Diagnostic {
            severity: DiagnosticSeverity::Error,
            code: "TIMESTEP_INVALID".to_string(),
            message: format!(
                "Invalid transient parameters: timestep ({} s) must be positive and smaller than duration ({} s).",
                dt, duration
            ),
            related_ids: vec![],
            suggested_fix: Some("Set a positive timestep smaller than the simulation duration.".to_string()),
        });
        return SimulationResult::error(SimulationMode::Transient, diags);
    }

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
            suggested_fix: Some(
                "Increase timestep or shorten duration so total samples stay within max_samples."
                    .to_string(),
            ),
        });
        return SimulationResult::error(SimulationMode::Transient, diags);
    }

    let netlist = build_netlist(doc);
    let topo_diags = check_analog_topology(doc, &netlist, true, Some(0.0));
    diags.extend(topo_diags);
    if diags.iter().any(|d| d.severity == DiagnosticSeverity::Error) {
        return SimulationResult::error(SimulationMode::Transient, diags);
    }

    let mut cap_voltages: BTreeMap<String, f64> = BTreeMap::new();
    let mut ind_currents: BTreeMap<String, f64> = BTreeMap::new();
    for comp in &doc.components {
        if comp.kind == ComponentKind::Capacitor {
            cap_voltages.insert(comp.id.clone(), get_num_prop(comp, "initial_voltage", 0.0));
        } else if comp.kind == ComponentKind::Inductor {
            ind_currents.insert(comp.id.clone(), get_num_prop(comp, "initial_current", 0.0));
        }
    }

    let mut probe_samples: BTreeMap<String, (String, WaveformUnit, Vec<WaveformSample>)> =
        BTreeMap::new();

    for comp in &doc.components {
        match comp.kind {
            ComponentKind::VoltageProbe | ComponentKind::ThresholdProbe => {
                let label = get_str_prop(comp, "label", &comp.designator).to_string();
                probe_samples.insert(
                    comp.id.clone(),
                    (format!("V({})", label), WaveformUnit::V, Vec::with_capacity(steps + 1)),
                );
            }
            ComponentKind::CurrentProbe => {
                let label = get_str_prop(comp, "label", &comp.designator).to_string();
                probe_samples.insert(
                    comp.id.clone(),
                    (format!("I({})", label), WaveformUnit::A, Vec::with_capacity(steps + 1)),
                );
            }
            ComponentKind::Capacitor => {
                probe_samples.insert(
                    comp.id.clone(),
                    (format!("V({})", comp.designator), WaveformUnit::V, Vec::with_capacity(steps + 1)),
                );
            }
            ComponentKind::Inductor => {
                probe_samples.insert(
                    comp.id.clone(),
                    (format!("I({})", comp.designator), WaveformUnit::A, Vec::with_capacity(steps + 1)),
                );
            }
            _ if comp.kind.is_board() => {
                let main_pin = match comp.kind {
                    ComponentKind::ArduinoUno => "d13",
                    ComponentKind::Esp32Devkit => "gpio2",
                    ComponentKind::RpiPico => "gp25",
                    _ => "5v",
                };
                probe_samples.insert(
                    format!("{}:{}", comp.id, main_pin),
                    (
                        format!("{}.{}", comp.designator, main_pin.to_uppercase()),
                        WaveformUnit::V,
                        Vec::with_capacity(steps + 1),
                    ),
                );
            }
            _ => {}
        }
    }

    let mut last_result = SimulationResult::error(SimulationMode::Transient, vec![]);

    for step in 0..=steps {
        let t = (step as f64 * dt).min(duration);

        let mut cap_companions: BTreeMap<String, ReactiveCompanion> = BTreeMap::new();
        let mut ind_companions: BTreeMap<String, ReactiveCompanion> = BTreeMap::new();
        for comp in &doc.components {
            if comp.kind == ComponentKind::Capacitor {
                let c = get_num_prop(comp, "capacitance", 100e-6);
                let g_eq = c / dt;
                let v_prev = cap_voltages.get(&comp.id).copied().unwrap_or(0.0);
                cap_companions.insert(
                    comp.id.clone(),
                    ReactiveCompanion {
                        g_eq,
                        i_eq: g_eq * v_prev,
                    },
                );
            } else if comp.kind == ComponentKind::Inductor {
                let l = get_num_prop(comp, "inductance", 10e-3);
                let g_eq = dt / l;
                let i_prev = ind_currents.get(&comp.id).copied().unwrap_or(0.0);
                ind_companions.insert(
                    comp.id.clone(),
                    ReactiveCompanion {
                        g_eq,
                        i_eq: i_prev,
                    },
                );
            }
        }

        let step_res = solve_operating_point(
            doc,
            &netlist,
            &cap_companions,
            &ind_companions,
            Some(t),
            vec![],
            SimulationMode::Transient,
        );

        if step_res.status == SimulationStatus::Error {
            return step_res;
        }

        for comp in &doc.components {
            match comp.kind {
                ComponentKind::Capacitor => {
                    let va = netlist
                        .pin_to_net
                        .get(&format!("{}:a", comp.id))
                        .and_then(|nid| step_res.node_voltages.get(nid))
                        .copied()
                        .unwrap_or(0.0);
                    let vb = netlist
                        .pin_to_net
                        .get(&format!("{}:b", comp.id))
                        .and_then(|nid| step_res.node_voltages.get(nid))
                        .copied()
                        .unwrap_or(0.0);
                    let vc = if step == 0 {
                        get_num_prop(comp, "initial_voltage", 0.0)
                    } else {
                        va - vb
                    };
                    cap_voltages.insert(comp.id.clone(), vc);
                    if let Some((_, _, samples)) = probe_samples.get_mut(&comp.id) {
                        samples.push(WaveformSample { t, value: vc });
                    }
                }
                ComponentKind::Inductor => {
                    let i_l = if step == 0 {
                        get_num_prop(comp, "initial_current", 0.0)
                    } else {
                        step_res.branch_currents.get(&comp.id).copied().unwrap_or(0.0)
                    };
                    ind_currents.insert(comp.id.clone(), i_l);
                    if let Some((_, _, samples)) = probe_samples.get_mut(&comp.id) {
                        samples.push(WaveformSample { t, value: i_l });
                    }
                }
                ComponentKind::VoltageProbe | ComponentKind::ThresholdProbe => {
                    let v = netlist
                        .pin_to_net
                        .get(&format!("{}:in", comp.id))
                        .and_then(|nid| step_res.node_voltages.get(nid))
                        .copied()
                        .unwrap_or(0.0);
                    if let Some((_, _, samples)) = probe_samples.get_mut(&comp.id) {
                        samples.push(WaveformSample { t, value: v });
                    }
                }
                ComponentKind::CurrentProbe => {
                    let i = step_res.branch_currents.get(&comp.id).copied().unwrap_or(0.0);
                    if let Some((_, _, samples)) = probe_samples.get_mut(&comp.id) {
                        samples.push(WaveformSample { t, value: i });
                    }
                }
                _ if comp.kind.is_board() => {
                    let main_pin = match comp.kind {
                        ComponentKind::ArduinoUno => "d13",
                        ComponentKind::Esp32Devkit => "gpio2",
                        ComponentKind::RpiPico => "gp25",
                        _ => "5v",
                    };
                    let key = format!("{}:{}", comp.id, main_pin);
                    let v = netlist
                        .pin_to_net
                        .get(&key)
                        .and_then(|nid| step_res.node_voltages.get(nid))
                        .copied()
                        .unwrap_or_else(|| {
                            board_pin_drives(comp, Some(t))
                                .into_iter()
                                .find(|d| d.pin_id == main_pin)
                                .map(|d| d.voltage)
                                .unwrap_or(0.0)
                        });
                    if let Some((_, _, samples)) = probe_samples.get_mut(&key) {
                        samples.push(WaveformSample { t, value: v });
                    }
                }
                _ => {}
            }
        }

        last_result = step_res;
    }

    let waveforms = probe_samples
        .into_iter()
        .map(|(signal_id, (label, unit, samples))| Waveform {
            signal_id,
            label,
            unit,
            samples,
        })
        .collect();

    last_result.waveforms = waveforms;
    last_result.diagnostics.extend(diags);
    last_result.solver_version = SOLVER_VERSION.to_string();
    last_result.status = if last_result
        .diagnostics
        .iter()
        .any(|d| d.severity == DiagnosticSeverity::Warning)
    {
        SimulationStatus::Warning
    } else {
        SimulationStatus::Success
    };
    last_result
}
