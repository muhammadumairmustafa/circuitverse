use crate::{dc::solve_dc, digital::solve_digital, transient::solve_transient};
use circuit_core::{
    build_netlist, get_num_prop, CircuitDocument, ComponentKind, PropertyValue,
    SimulationStatus, SOLVER_VERSION,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValidationCriterion {
    pub id: String,
    pub label: String,
    pub passed: bool,
    pub actual: Option<String>,
    pub expected: Option<String>,
    pub explanation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValidationResult {
    pub validator_id: String,
    pub solver_version: String,
    pub passed: bool,
    pub summary: String,
    pub criteria: Vec<ValidationCriterion>,
    pub diagnostics: Vec<String>,
}

fn crit(
    id: &str,
    label: &str,
    passed: bool,
    actual: Option<String>,
    expected: Option<String>,
    explanation: &str,
) -> ValidationCriterion {
    ValidationCriterion {
        id: id.to_string(),
        label: label.to_string(),
        passed,
        actual,
        expected,
        explanation: explanation.to_string(),
    }
}

pub fn validate_objective(doc: &CircuitDocument, validator_id: &str, rubric_id: Option<&str>) -> ValidationResult {
    match validator_id {
        "practice-01-led" => validate_practice_01(doc),
        "practice-02-divider" => validate_practice_02(doc),
        "practice-03-series-parallel" => validate_practice_03(doc),
        "practice-04-rc" => validate_practice_04(doc),
        "practice-05-logic" => validate_practice_05(doc),
        "challenge-01-safe-led" => validate_challenge_01(doc),
        "challenge-02-5v-divider" => validate_challenge_02(doc),
        "challenge-03-parallel-power" => validate_challenge_03(doc),
        "challenge-04-rc-beacon" => validate_challenge_04(doc),
        "challenge-05-logic-lock" => validate_challenge_05(doc),
        "challenge-06-blinking-signal" => validate_challenge_06(doc),
        "challenge-07-power-budget" => validate_challenge_07(doc),
        "challenge-08-sensor-threshold" => validate_challenge_08(doc),
        "challenge-09-traffic-controller" => validate_challenge_09(doc),
        "challenge-10-mini-circuit" => validate_challenge_10(doc, rubric_id),
        _ => ValidationResult {
            validator_id: validator_id.to_string(),
            solver_version: SOLVER_VERSION.to_string(),
            passed: false,
            summary: format!("Unknown validator '{}'.", validator_id),
            criteria: vec![],
            diagnostics: vec![format!("No validator registered for {}", validator_id)],
        },
    }
}

fn finalize(validator_id: &str, criteria: Vec<ValidationCriterion>, diagnostics: Vec<String>, pass_msg: &str, fail_msg: &str) -> ValidationResult {
    let passed = !criteria.is_empty() && criteria.iter().all(|c| c.passed);
    ValidationResult {
        validator_id: validator_id.to_string(),
        solver_version: SOLVER_VERSION.to_string(),
        passed,
        summary: if passed { pass_msg.to_string() } else { fail_msg.to_string() },
        criteria,
        diagnostics,
    }
}

fn validate_led_circuit(doc: &CircuitDocument, validator_id: &str, target_v: f64, min_ma: f64, max_ma: f64) -> ValidationResult {
    let sim = solve_dc(doc);
    let netlist = build_netlist(doc);
    let src = doc.components.iter().find(|c| c.kind == ComponentKind::DcVoltageSource);
    let res_comp = doc.components.iter().find(|c| c.kind == ComponentKind::Resistor);
    let led = doc.components.iter().find(|c| c.kind == ComponentKind::Led);
    let gnd = doc.components.iter().find(|c| c.kind == ComponentKind::Ground);

    let has_parts = src.is_some() && res_comp.is_some() && led.is_some() && gnd.is_some();
    let v_src = src.map(|s| get_num_prop(s, "voltage", 0.0)).unwrap_or(0.0);
    let v_ok = (v_src - target_v).abs() <= 0.5;
    let r_val = res_comp.map(|r| get_num_prop(r, "resistance", 0.0)).unwrap_or(0.0);
    let r_ok = r_val >= 100.0;

    let sim_ok = sim.status != SimulationStatus::Error;
    let i_led_ma = led
        .and_then(|l| sim.branch_currents.get(&l.id))
        .copied()
        .unwrap_or(0.0)
        * 1000.0;

    let va = led
        .and_then(|l| netlist.pin_to_net.get(&format!("{}:anode", l.id)))
        .and_then(|n| sim.node_voltages.get(n))
        .copied()
        .unwrap_or(0.0);
    let vc = led
        .and_then(|l| netlist.pin_to_net.get(&format!("{}:cathode", l.id)))
        .and_then(|n| sim.node_voltages.get(n))
        .copied()
        .unwrap_or(0.0);

    let fwd_biased = sim_ok && (va - vc) > 1.2 && i_led_ma > 0.5;
    let safe_range = sim_ok && i_led_ma >= min_ma && i_led_ma <= max_ma;

    let criteria = vec![
        crit(
            "parts",
            "Required components present",
            has_parts,
            Some(format!("V:{}, R:{}, LED:{}, GND:{}", src.is_some(), res_comp.is_some(), led.is_some(), gnd.is_some())),
            Some("DC Source, Resistor, LED, Ground".into()),
            "All four basic parts must be placed in the circuit.",
        ),
        crit(
            "supply",
            &format!("Supply voltage ~{} V", target_v),
            v_ok,
            Some(format!("{:.2} V", v_src)),
            Some(format!("{:.1} V ±0.5 V", target_v)),
            "Configure the DC source to match the project specification.",
        ),
        crit(
            "resistor",
            "Current-limiting resistor in circuit",
            r_ok && sim_ok,
            Some(format!("{:.0} Ω", r_val)),
            Some(">= 100 Ω".into()),
            "A resistor limits LED current to prevent excess current.",
        ),
        crit(
            "polarity",
            "LED forward-biased (anode > cathode)",
            fwd_biased,
            Some(format!("Vd = {:.2} V, I = {:.2} mA", va - vc, i_led_ma)),
            Some("Vd > 1.2 V, I > 0.5 mA".into()),
            "Connect the LED anode toward positive supply and cathode toward ground.",
        ),
        crit(
            "current",
            "Safe visible LED current",
            safe_range,
            Some(format!("{:.2} mA", i_led_ma)),
            Some(format!("{:.1}–{:.1} mA", min_ma, max_ma)),
            "Current must be high enough to light the LED and below the safe limit.",
        ),
    ];

    let diags = sim.diagnostics.iter().map(|d| d.message.clone()).collect();
    finalize(
        validator_id,
        criteria,
        diags,
        "LED circuit verified: forward-biased with safe limiting current.",
        "LED circuit did not pass all electrical checks yet.",
    )
}

fn validate_practice_01(doc: &CircuitDocument) -> ValidationResult {
    validate_led_circuit(doc, "practice-01-led", 5.0, 2.0, 25.0)
}

fn validate_challenge_01(doc: &CircuitDocument) -> ValidationResult {
    validate_led_circuit(doc, "challenge-01-safe-led", 9.0, 3.0, 25.0)
}

fn validate_divider(doc: &CircuitDocument, validator_id: &str, min_v: f64, max_v: f64) -> ValidationResult {
    let sim = solve_dc(doc);
    let netlist = build_netlist(doc);
    let src = doc.components.iter().find(|c| c.kind == ComponentKind::DcVoltageSource);
    let resistors: Vec<_> = doc.components.iter().filter(|c| c.kind == ComponentKind::Resistor).collect();
    let probe = doc.components.iter().find(|c| c.kind == ComponentKind::VoltageProbe);

    let v_src = src.map(|s| get_num_prop(s, "voltage", 0.0)).unwrap_or(0.0);
    let v_src_ok = (v_src - 10.0).abs() <= 0.5;
    let sim_ok = sim.status != SimulationStatus::Error;

    let v_probe = probe
        .and_then(|p| netlist.pin_to_net.get(&format!("{}:in", p.id)))
        .and_then(|nid| sim.node_voltages.get(nid))
        .copied();

    let v_out_ok = sim_ok && v_probe.map(|v| v >= min_v && v <= max_v).unwrap_or(false);

    let criteria = vec![
        crit(
            "components",
            "10 V source, 2+ resistors, and Voltage Probe",
            src.is_some() && resistors.len() >= 2 && probe.is_some() && v_src_ok,
            Some(format!("V={:.1}V, R count={}, Probe={}", v_src, resistors.len(), probe.is_some())),
            Some("10 V source, >=2 resistors, Voltage Probe".into()),
            "A voltage divider requires two resistors in series and a midpoint probe.",
        ),
        crit(
            "simulation",
            "Valid closed DC circuit",
            sim_ok,
            Some(format!("{:?}", sim.status)),
            Some("Success".into()),
            "Circuit must solve cleanly without floating nodes or missing ground.",
        ),
        crit(
            "midpoint",
            "Midpoint output voltage",
            v_out_ok,
            v_probe.map(|v| format!("{:.2} V", v)),
            Some(format!("{:.2}–{:.2} V", min_v, max_v)),
            "Two equal resistors split the 10 V supply to approximately 5 V.",
        ),
    ];
    let diags = sim.diagnostics.iter().map(|d| d.message.clone()).collect();
    finalize(validator_id, criteria, diags, "Voltage divider produces ~5.0 V at the midpoint.", "Midpoint voltage or topology does not match 5 V divider criteria.")
}

fn validate_practice_02(doc: &CircuitDocument) -> ValidationResult {
    validate_divider(doc, "practice-02-divider", 4.75, 5.25)
}

fn validate_challenge_02(doc: &CircuitDocument) -> ValidationResult {
    validate_divider(doc, "challenge-02-5v-divider", 4.80, 5.20)
}

fn validate_practice_03(doc: &CircuitDocument) -> ValidationResult {
    let sim = solve_dc(doc);
    let sim_ok = sim.status != SimulationStatus::Error;
    let src = doc.components.iter().find(|c| c.kind == ComponentKind::DcVoltageSource);
    let resistors: Vec<_> = doc.components.iter().filter(|c| c.kind == ComponentKind::Resistor).collect();
    let probes = doc.components.iter().filter(|c| c.kind == ComponentKind::CurrentProbe).count();

    let active_r = resistors
        .iter()
        .filter(|r| sim.branch_currents.get(&r.id).map(|i| i.abs() > 1e-4).unwrap_or(false))
        .count();

    let v_src = src.map(|s| get_num_prop(s, "voltage", 0.0)).unwrap_or(0.0);
    let i_total = src.and_then(|s| sim.branch_currents.get(&s.id)).copied().unwrap_or(0.0);
    // Series pair (1k+1k=2k) in parallel with 1k => R_eq = 666.67 ohm => I_total = 15 mA at 10V
    let i_expected = v_src / (2000.0 / 3.0);
    let parallel_ok = sim_ok && active_r >= 3 && (i_total - i_expected).abs() <= 0.002;

    let criteria = vec![
        crit(
            "parts",
            "Source, 3 resistors, and Current Probe",
            src.is_some() && resistors.len() >= 3 && probes >= 1,
            Some(format!("R={}, Probes={}", resistors.len(), probes)),
            Some(">=3 Resistors, >=1 Current Probe".into()),
            "Include three resistors and at least one current probe.",
        ),
        crit(
            "active",
            "All 3 resistors carry simulated current",
            sim_ok && active_r >= 3,
            Some(format!("{} active resistors", active_r)),
            Some("3 active resistors".into()),
            "Ensure both the series branch and parallel branch form closed paths.",
        ),
        crit(
            "equivalent",
            "Parallel branch lowers equivalent resistance",
            parallel_ok,
            Some(format!("I_src = {:.2} mA", i_total * 1000.0)),
            Some(format!("~{:.2} mA (R_eq ≈ 667 Ω)", i_expected * 1000.0)),
            "Combining a 1 kΩ branch in parallel with a 2 kΩ series branch yields ~15 mA at 10 V.",
        ),
    ];
    let diags = sim.diagnostics.iter().map(|d| d.message.clone()).collect();
    finalize(validator_id_p03(), criteria, diags, "Series-parallel currents verified.", "Check branch wiring and resistor values (1 kΩ each at 10 V).")
}

fn validator_id_p03() -> &'static str {
    "practice-03-series-parallel"
}

fn validate_challenge_03(doc: &CircuitDocument) -> ValidationResult {
    let sim = solve_dc(doc);
    let netlist = build_netlist(doc);
    let sim_ok = sim.status != SimulationStatus::Error;
    let src = doc.components.iter().find(|c| c.kind == ComponentKind::DcVoltageSource);
    let resistors: Vec<_> = doc.components.iter().filter(|c| c.kind == ComponentKind::Resistor).collect();
    let probes = doc.components.iter().filter(|c| c.kind == ComponentKind::CurrentProbe).count();

    // Find resistors whose currents are non-zero and check two branches with ~1k and ~2k (2:1 current ratio)
    let mut r_currents: Vec<(f64, f64, Option<String>, Option<String>)> = vec![];
    for r in &resistors {
        let r_val = get_num_prop(r, "resistance", 0.0);
        let i_val = sim.branch_currents.get(&r.id).copied().unwrap_or(0.0).abs();
        let na = netlist.pin_to_net.get(&format!("{}:a", r.id)).cloned();
        let nb = netlist.pin_to_net.get(&format!("{}:b", r.id)).cloned();
        if i_val > 1e-4 {
            r_currents.push((r_val, i_val, na, nb));
        }
    }

    // Check inverse-resistance ratio between a ~1k and ~2k active branch
    let has_1k = r_currents.iter().find(|(r, _, _, _)| (*r - 1000.0).abs() <= 50.0);
    let has_2k = r_currents.iter().find(|(r, _, _, _)| (*r - 2000.0).abs() <= 100.0);
    let ratio_ok = match (has_1k, has_2k) {
        (Some((_, i1, _, _)), Some((_, i2, _, _))) if *i2 > 1e-6 => {
            let ratio = i1 / i2;
            (ratio - 2.0).abs() <= 0.15
        }
        _ => false,
    };

    let criteria = vec![
        crit(
            "setup",
            "DC source, parallel resistors (1 kΩ & 2 kΩ), and current probe(s)",
            src.is_some() && resistors.len() >= 2 && probes >= 1,
            Some(format!("R={}, Probes={}", resistors.len(), probes)),
            Some("Source, 1 kΩ + 2 kΩ branches, Current Probe(s)".into()),
            "Build two parallel resistor branches with current probe measurement.",
        ),
        crit(
            "ratio",
            "Branch currents follow inverse resistance (I_1k ≈ 2 × I_2k)",
            sim_ok && ratio_ok,
            match (has_1k, has_2k) {
                (Some((_, i1, _, _)), Some((_, i2, _, _))) => Some(format!("{:.2} mA vs {:.2} mA", i1 * 1000.0, i2 * 1000.0)),
                _ => None,
            },
            Some("I_1k / I_2k ≈ 2.0 ± 0.15".into()),
            "In parallel branches across the same voltage, half the resistance carries twice the current.",
        ),
    ];
    let diags = sim.diagnostics.iter().map(|d| d.message.clone()).collect();
    finalize("challenge-03-parallel-power", criteria, diags, "Parallel branch current division verified!", "Ensure 1 kΩ and 2 kΩ branches sit across the same supply rails with current probes.")
}

fn validate_practice_04(doc: &CircuitDocument) -> ValidationResult {
    let mut sim_doc = doc.clone();
    sim_doc.simulation.mode = circuit_core::SimulationMode::Transient;
    if sim_doc.simulation.duration_s < 1.0 {
        sim_doc.simulation.duration_s = 5.0;
    }
    let res = solve_transient(&sim_doc);
    let sim_ok = res.status != SimulationStatus::Error;
    let r_comp = doc.components.iter().find(|c| c.kind == ComponentKind::Resistor);
    let c_comp = doc.components.iter().find(|c| c.kind == ComponentKind::Capacitor);
    let src = doc.components.iter().find(|c| c.kind == ComponentKind::DcVoltageSource);
    let probe = doc.components.iter().find(|c| c.kind == ComponentKind::VoltageProbe);

    let r_val = r_comp.map(|r| get_num_prop(r, "resistance", 0.0)).unwrap_or(0.0);
    let c_val = c_comp.map(|c| get_num_prop(c, "capacitance", 0.0)).unwrap_or(0.0);
    let tau = r_val * c_val;
    let v_src = src.map(|s| get_num_prop(s, "voltage", 5.0)).unwrap_or(5.0);

    let wf = c_comp.and_then(|c| res.waveforms.iter().find(|w| w.signal_id == c.id));
    let mut charge_ok = false;
    let mut tau_ok = false;
    let mut max_v = 0.0_f64;
    let mut v_at_tau = 0.0_f64;

    if let Some(w) = wf {
        if let (Some(first), Some(last)) = (w.samples.first(), w.samples.last()) {
            max_v = w.samples.iter().map(|s| s.value).fold(0.0_f64, f64::max);
            let min_v = w.samples.iter().map(|s| s.value).fold(f64::INFINITY, f64::min);
            // Accepts either charging run (starts low, rises toward supply) or discharging run (starts high, decays toward 0)
            let is_charging = last.value > first.value + 0.5 && max_v >= 0.63 * v_src;
            let is_discharging = first.value > last.value + 0.5 && min_v <= 0.37 * first.value;
            charge_ok = is_charging || is_discharging;

            if tau > 0.0 {
                if let Some(s_tau) = w.samples.iter().min_by(|a, b| (a.t - tau).abs().partial_cmp(&(b.t - tau).abs()).unwrap()) {
                    v_at_tau = s_tau.value;
                    if is_charging {
                        let expected = v_src * (1.0 - (-1.0_f64).exp());
                        tau_ok = (v_at_tau - expected).abs() <= 0.15 * v_src;
                    } else if is_discharging {
                        let expected = first.value * (-1.0_f64).exp();
                        tau_ok = (v_at_tau - expected).abs() <= 0.15 * first.value.max(1.0);
                    }
                }
            }
        }
    }

    let criteria = vec![
        crit(
            "parts",
            "RC components and Voltage Probe placed",
            src.is_some() && r_comp.is_some() && c_comp.is_some() && probe.is_some(),
            None,
            Some("Source, Resistor, Capacitor, Voltage Probe, Ground".into()),
            "All RC circuit parts must be present.",
        ),
        crit(
            "transient",
            "Transient simulation succeeds",
            sim_ok && wf.is_some(),
            Some(format!("τ = {:.3} s", tau)),
            Some("Valid transient waveform".into()),
            "Transient analysis must compute capacitor voltage over time.",
        ),
        crit(
            "curve",
            "RC charge/discharge response matches time constant τ = R × C",
            sim_ok && charge_ok && tau_ok,
            Some(format!("V(τ) = {:.2} V, V_max = {:.2} V", v_at_tau, max_v)),
            Some("63.2% rise (or 36.8% decay) at t = τ".into()),
            "Capacitor voltage changes exponentially according to τ = R × C.",
        ),
    ];
    let diags = res.diagnostics.iter().map(|d| d.message.clone()).collect();
    finalize("practice-04-rc", criteria, diags, "RC transient curve and time constant verified!", "Configure 10 kΩ × 100 µF (τ = 1 s) and run transient analysis over ~5 s.")
}

fn validate_challenge_04(doc: &CircuitDocument) -> ValidationResult {
    let mut sim_doc = doc.clone();
    sim_doc.simulation.mode = circuit_core::SimulationMode::Transient;
    let res = solve_transient(&sim_doc);
    let sim_ok = res.status != SimulationStatus::Error;
    let probe = doc.components.iter().find(|c| c.kind == ComponentKind::VoltageProbe);

    // Target threshold: reaches >= 3.0 V inside window t in [0.5s, 2.5s]
    let target_v = 3.0;
    let wf = probe.and_then(|p| res.waveforms.iter().find(|w| w.signal_id == p.id));
    let crossing_t = wf.and_then(|w| w.samples.iter().find(|s| s.value >= target_v).map(|s| s.t));
    let in_window = crossing_t.map(|t| t >= 0.5 && t <= 2.5).unwrap_or(false);

    let criteria = vec![
        crit(
            "transient",
            "Transient simulation completes cleanly",
            sim_ok && probe.is_some() && wf.is_some(),
            None,
            Some("Voltage Probe with transient waveform".into()),
            "Wire a Voltage Probe across the capacitor node and run transient mode.",
        ),
        crit(
            "timing",
            "Beacon crosses 3.0 V between 0.5 s and 2.5 s",
            sim_ok && in_window,
            crossing_t.map(|t| format!("Crossed 3.0 V at t = {:.2} s", t)),
            Some("0.5 s <= t_cross <= 2.5 s".into()),
            "Choose R and C so the capacitor charges past 3.0 V inside the target delay window.",
        ),
    ];
    let diags = res.diagnostics.iter().map(|d| d.message.clone()).collect();
    finalize("challenge-04-rc-beacon", criteria, diags, "RC Timing Beacon hit the target threshold inside the window!", "Adjust R × C (e.g. 5 V source, 10 kΩ, 100 µF crosses 3.0 V at ~0.92 s).")
}

fn evaluate_2input_truth_table(doc: &CircuitDocument, expected_fn: impl Fn(u8, u8) -> u8) -> (bool, Vec<String>, Vec<String>) {
    let inputs: Vec<String> = doc
        .components
        .iter()
        .filter(|c| c.kind == ComponentKind::LogicInput)
        .map(|c| c.id.clone())
        .collect();
    let probe_id = doc
        .components
        .iter()
        .find(|c| c.kind == ComponentKind::LogicProbe)
        .map(|c| c.id.clone());

    if inputs.len() < 2 || probe_id.is_none() {
        return (false, vec!["Need 2 Logic Inputs and 1 Logic Probe".into()], vec![]);
    }
    let probe_id = probe_id.unwrap();
    let mut all_ok = true;
    let mut rows = vec![];
    let mut diags = vec![];

    for a in [0u8, 1u8] {
        for b in [0u8, 1u8] {
            let mut test_doc = doc.clone();
            for c in &mut test_doc.components {
                if c.id == inputs[0] {
                    c.properties.insert("state".into(), PropertyValue::Number(a as f64));
                } else if c.id == inputs[1] {
                    c.properties.insert("state".into(), PropertyValue::Number(b as f64));
                }
            }
            let res = solve_digital(&test_doc);
            if res.status == SimulationStatus::Error {
                all_ok = false;
                for d in res.diagnostics {
                    diags.push(d.message);
                }
            }
            let actual = res.logic_levels.get(&probe_id).copied().unwrap_or(0);
            let exp = expected_fn(a, b);
            if actual != exp {
                all_ok = false;
            }
            rows.push(format!("({},{})->{} (exp {})", a, b, actual, exp));
        }
    }
    (all_ok, rows, diags)
}

fn validate_practice_05(doc: &CircuitDocument) -> ValidationResult {
    let has_and = doc.components.iter().any(|c| c.kind == ComponentKind::AndGate);
    let (tt_ok, rows, diags) = evaluate_2input_truth_table(doc, |a, b| a & b);
    let criteria = vec![
        crit(
            "gate",
            "AND gate present in circuit",
            has_and,
            None,
            Some("AND Gate".into()),
            "Use an AND gate wired to two Logic Inputs and a Logic Probe.",
        ),
        crit(
            "truth_table",
            "All 4 truth-table combinations match AND",
            tt_ok,
            Some(rows.join("; ")),
            Some("(0,0)->0, (0,1)->0, (1,0)->0, (1,1)->1".into()),
            "Output must be HIGH only when both inputs are HIGH.",
        ),
    ];
    finalize("practice-05-logic", criteria, diags, "AND gate truth table verified across all 4 states!", "Check gate wiring so all 4 input states match AND.")
}

fn validate_challenge_05(doc: &CircuitDocument) -> ValidationResult {
    // Specified lock combination: IN1 = 1 AND IN2 = 0 => A && !B
    let (tt_ok, rows, diags) = evaluate_2input_truth_table(doc, |a, b| if a == 1 && b == 0 { 1 } else { 0 });
    let criteria = vec![
        crit(
            "lock_truth_table",
            "Logic Lock activates only for (IN1=1, IN2=0)",
            tt_ok,
            Some(rows.join("; ")),
            Some("(0,0)->0, (0,1)->0, (1,0)->1, (1,1)->0".into()),
            "Combine NOT and AND gates so only (1, 0) unlocks the output.",
        ),
    ];
    finalize("challenge-05-logic-lock", criteria, diags, "Logic Lock truth table verified across all 4 input combinations!", "Output must be 1 exclusively for IN1=1, IN2=0 across all 4 combinations.")
}

fn validate_challenge_06(doc: &CircuitDocument) -> ValidationResult {
    let mut sim_doc = doc.clone();
    sim_doc.simulation.mode = circuit_core::SimulationMode::Logic;
    if sim_doc.simulation.duration_s < 2.0 {
        sim_doc.simulation.duration_s = 2.0;
    }
    if sim_doc.simulation.timestep_s > 0.01 {
        sim_doc.simulation.timestep_s = 0.01;
    }
    let res = solve_digital(&sim_doc);
    let sim_ok = res.status != SimulationStatus::Error;
    let probe = doc.components.iter().find(|c| c.kind == ComponentKind::LogicProbe);
    let wf = probe.and_then(|p| res.waveforms.iter().find(|w| w.signal_id == p.id));

    // Target: 2.0 Hz (0.5 s period ± 10%) and ~30% duty cycle (0.20 .. 0.40)
    let mut measured_period: Option<f64> = None;
    let mut measured_duty: Option<f64> = None;

    if let Some(w) = wf {
        let mut rising_edges = vec![];
        let mut high_count = 0usize;
        for i in 0..w.samples.len() {
            if w.samples[i].value >= 0.5 {
                high_count += 1;
            }
            if i > 0 && w.samples[i - 1].value < 0.5 && w.samples[i].value >= 0.5 {
                rising_edges.push(w.samples[i].t);
            }
        }
        if rising_edges.len() >= 2 {
            measured_period = Some(rising_edges[1] - rising_edges[0]);
        }
        if !w.samples.is_empty() {
            measured_duty = Some(high_count as f64 / w.samples.len() as f64);
        }
    }

    let period_ok = measured_period.map(|p| (p - 0.5).abs() <= 0.06).unwrap_or(false);
    let duty_ok = measured_duty.map(|d| d >= 0.22 && d <= 0.38).unwrap_or(false);

    let criteria = vec![
        crit(
            "probe",
            "Clock connected to Logic Probe",
            sim_ok && probe.is_some() && wf.is_some(),
            None,
            Some("Clock waveform at Logic Probe".into()),
            "Connect a Clock Source to a Logic Probe.",
        ),
        crit(
            "period",
            "Observed period ≈ 0.50 s (2 Hz)",
            period_ok,
            measured_period.map(|p| format!("{:.3} s", p)),
            Some("0.44–0.56 s".into()),
            "Set Clock frequency to 2 Hz (period = 1 / f = 0.5 s).",
        ),
        crit(
            "duty",
            "Observed duty cycle ≈ 30%",
            duty_ok,
            measured_duty.map(|d| format!("{:.1}%", d * 100.0)),
            Some("22%–38%".into()),
            "Configure duty cycle near 0.30 (30%).",
        ),
    ];
    let diags = res.diagnostics.iter().map(|d| d.message.clone()).collect();
    finalize("challenge-06-blinking-signal", criteria, diags, "Clock signal period and duty cycle verified!", "Configure Clock to 2 Hz and 0.30 duty cycle, wired to a Logic Probe.")
}

fn validate_challenge_07(doc: &CircuitDocument) -> ValidationResult {
    let sim = solve_dc(doc);
    let sim_ok = sim.status != SimulationStatus::Error;
    let src = doc.components.iter().find(|c| c.kind == ComponentKind::DcVoltageSource);
    let resistors: Vec<_> = doc.components.iter().filter(|c| c.kind == ComponentKind::Resistor).collect();

    let v_src = src.map(|s| get_num_prop(s, "voltage", 0.0)).unwrap_or(0.0);
    let p_src = src.and_then(|s| sim.component_power.get(&s.id)).copied().unwrap_or(0.0);
    let active_branches = resistors
        .iter()
        .filter(|r| sim.branch_currents.get(&r.id).map(|i| i.abs() > 1e-5).unwrap_or(false))
        .count();

    let criteria = vec![
        crit(
            "supply",
            "Source >= 5 V and >= 2 active resistor branches",
            sim_ok && v_src >= 5.0 && active_branches >= 2,
            Some(format!("V={:.1} V, active branches={}", v_src, active_branches)),
            Some("V >= 5 V, >= 2 active resistors".into()),
            "Build a multi-resistor network powered by at least 5 V.",
        ),
        crit(
            "budget",
            "Total source power positive and <= 50 mW",
            sim_ok && p_src > 0.0 && p_src <= 0.050,
            Some(format!("{:.2} mW", p_src * 1000.0)),
            Some("0 < P <= 50.0 mW".into()),
            "Size your resistors so total delivered power stays within the 50 mW budget.",
        ),
    ];
    let diags = sim.diagnostics.iter().map(|d| d.message.clone()).collect();
    finalize("challenge-07-power-budget", criteria, diags, "Power budget satisfied with valid multi-branch network!", "Adjust resistor values so source power is > 0 mW and <= 50 mW.")
}

fn validate_challenge_08(doc: &CircuitDocument) -> ValidationResult {
    let sensor = doc.components.iter().find(|c| c.kind == ComponentKind::SensorResistor);
    let probe = doc
        .components
        .iter()
        .find(|c| matches!(c.kind, ComponentKind::ThresholdProbe | ComponentKind::VoltageProbe));
    let fixed_r = doc.components.iter().any(|c| c.kind == ComponentKind::Resistor);

    if sensor.is_none() || probe.is_none() || !fixed_r {
        return finalize(
            "challenge-08-sensor-threshold",
            vec![crit(
                "parts",
                "Source, Fixed Resistor, Sensor Resistor, and Threshold/Voltage Probe",
                false,
                None,
                Some("All sensor divider parts present".into()),
                "Build a divider with a Resistor, a Sensor Resistor, and a Threshold Probe.",
            )],
            vec![],
            "",
            "Missing required components for the sensor divider.",
        );
    }

    let sensor_id = sensor.unwrap().id.clone();
    let probe_id = probe.unwrap().id.clone();
    let thresh = get_num_prop(probe.unwrap(), "threshold_voltage", 2.5);
    let low_r = get_num_prop(sensor.unwrap(), "low_resistance", 1000.0);
    let high_r = get_num_prop(sensor.unwrap(), "high_resistance", 10000.0);

    let run_scenario = |r_val: f64| -> (bool, Option<f64>, Vec<String>) {
        let mut d = doc.clone();
        if let Some(c) = d.components.iter_mut().find(|c| c.id == sensor_id) {
            c.properties.insert("resistance".into(), PropertyValue::Number(r_val));
        }
        let sim = solve_dc(&d);
        let nl = build_netlist(&d);
        let v = nl
            .pin_to_net
            .get(&format!("{}:in", probe_id))
            .and_then(|nid| sim.node_voltages.get(nid))
            .copied();
        let diags = sim.diagnostics.iter().map(|x| x.message.clone()).collect();
        (sim.status != SimulationStatus::Error, v, diags)
    };

    let (ok_a, va_opt, mut diags) = run_scenario(low_r);
    let (ok_b, vb_opt, diags_b) = run_scenario(high_r);
    diags.extend(diags_b);

    let crossed = match (va_opt, vb_opt) {
        (Some(va), Some(vb)) => {
            (va < thresh - 0.3 && vb > thresh + 0.3) || (vb < thresh - 0.3 && va > thresh + 0.3)
        }
        _ => false,
    };

    let criteria = vec![
        crit(
            "scenarios",
            "Both sensor resistance scenarios solve cleanly",
            ok_a && ok_b,
            Some(format!("R_low={} Ω, R_high={} Ω", low_r, high_r)),
            Some("Clean DC operating points in both scenarios".into()),
            "Circuit must solve cleanly in both sensor states.",
        ),
        crit(
            "threshold",
            &format!("Probe crosses threshold ({:.2} V) between states", thresh),
            ok_a && ok_b && crossed,
            match (va_opt, vb_opt) {
                (Some(va), Some(vb)) => Some(format!("Low-R: {:.2} V, High-R: {:.2} V", va, vb)),
                _ => None,
            },
            Some(format!("One state < {:.2} V, other > {:.2} V", thresh - 0.3, thresh + 0.3)),
            "Choose divider resistor values so the midpoint cleanly crosses the threshold.",
        ),
    ];
    finalize("challenge-08-sensor-threshold", criteria, diags, "Sensor threshold switching verified across both scenarios!", "Adjust resistor or sensor values so output crosses the threshold.")
}

fn validate_challenge_09(doc: &CircuitDocument) -> ValidationResult {
    let mut sim_doc = doc.clone();
    sim_doc.simulation.mode = circuit_core::SimulationMode::Logic;
    if sim_doc.simulation.duration_s < 4.0 {
        sim_doc.simulation.duration_s = 4.0;
    }
    if sim_doc.simulation.timestep_s > 0.05 {
        sim_doc.simulation.timestep_s = 0.05;
    }

    let seq = doc.components.iter().find(|c| c.kind == ComponentKind::TrafficSequencer);
    let clk = doc.components.iter().find(|c| c.kind == ComponentKind::ClockSource);
    let res = solve_digital(&sim_doc);
    let sim_ok = res.status != SimulationStatus::Error;

    // Verify outputs connect to indicators (LogicProbe or Led) and cycle through R -> G -> Y
    let netlist = build_netlist(&sim_doc);
    let has_indicator_on = |pin: &str| -> bool {
        if let Some(s) = seq {
            if let Some(nid) = netlist.pin_to_net.get(&format!("{}:{}", s.id, pin)) {
                return doc.components.iter().any(|c| match c.kind {
                    ComponentKind::LogicProbe => netlist.pin_to_net.get(&format!("{}:in", c.id)) == Some(nid),
                    ComponentKind::Led => netlist.pin_to_net.get(&format!("{}:anode", c.id)) == Some(nid),
                    _ => false,
                });
            }
        }
        false
    };
    let wired_all = has_indicator_on("red") && has_indicator_on("yellow") && has_indicator_on("green");

    let mut observed_order: Vec<&'static str> = vec![];
    if let Some(s) = seq {
        let wr = res.waveforms.iter().find(|w| w.signal_id == format!("{}:red", s.id));
        let wg = res.waveforms.iter().find(|w| w.signal_id == format!("{}:green", s.id));
        let wy = res.waveforms.iter().find(|w| w.signal_id == format!("{}:yellow", s.id));
        if let (Some(r), Some(g), Some(y)) = (wr, wg, wy) {
            for i in 0..r.samples.len() {
                let state = match (
                    r.samples[i].value > 0.5,
                    g.samples[i].value > 0.5,
                    y.samples[i].value > 0.5,
                ) {
                    (true, false, false) => Some("R"),
                    (false, true, false) => Some("G"),
                    (false, false, true) => Some("Y"),
                    _ => None,
                };
                if let Some(st) = state {
                    if observed_order.last().copied() != Some(st) {
                        observed_order.push(st);
                    }
                }
            }
        }
    }

    let sequence_ok = observed_order.windows(3).any(|w| w == ["R", "G", "Y"]);

    let criteria = vec![
        crit(
            "wiring",
            "Clock, Sequence Controller, and 3 indicators (Red, Yellow, Green)",
            clk.is_some() && seq.is_some() && wired_all,
            None,
            Some("Clock -> Sequencer -> 3 LEDs/Logic Probes".into()),
            "Connect Clock to Sequencer clk, and connect red/yellow/green outputs to indicators.",
        ),
        crit(
            "sequence",
            "Full Red -> Green -> Yellow cycle observed",
            sim_ok && sequence_ok,
            Some(observed_order.join(" -> ")),
            Some("R -> G -> Y repeating sequence".into()),
            "Each light activates exclusively in the proper traffic cycle order.",
        ),
    ];
    let diags = res.diagnostics.iter().map(|d| d.message.clone()).collect();
    finalize("challenge-09-traffic-controller", criteria, diags, "Traffic controller cycles cleanly through Red -> Green -> Yellow!", "Wire Clock and all three indicators (R/Y/G) to the Sequence Controller.")
}

fn validate_challenge_10(doc: &CircuitDocument, rubric_id: Option<&str>) -> ValidationResult {
    let selected = rubric_id
        .or_else(|| doc.tags.iter().find(|t| t.starts_with("rubric:")).map(|s| &s[7..]))
        .unwrap_or("regulated_divider");

    let has_title = !doc.title.trim().is_empty() && doc.title.trim() != "Untitled Circuit";
    let has_note = doc.notes.trim().len() >= 12;

    let mut sub = match selected {
        "dual_led_indicator" => {
            let sim = solve_dc(doc);
            let leds: Vec<_> = doc.components.iter().filter(|c| c.kind == ComponentKind::Led).collect();
            let lit = leds
                .iter()
                .filter(|l| {
                    let i = sim.branch_currents.get(&l.id).copied().unwrap_or(0.0) * 1000.0;
                    i >= 2.0 && i <= 25.0
                })
                .count();
            ValidationResult {
                validator_id: "challenge-10-mini-circuit".into(),
                solver_version: SOLVER_VERSION.into(),
                passed: sim.status != SimulationStatus::Error && leds.len() >= 2 && lit >= 2,
                summary: String::new(),
                criteria: vec![crit(
                    "rubric_dual_led",
                    "Rubric: Dual Safe LED Indicator (2 LEDs at 2–25 mA)",
                    sim.status != SimulationStatus::Error && leds.len() >= 2 && lit >= 2,
                    Some(format!("{} / {} LEDs in safe range", lit, leds.len())),
                    Some("2 LEDs conducting 2–25 mA".into()),
                    "Power two LEDs safely with current-limiting resistors.",
                )],
                diagnostics: sim.diagnostics.iter().map(|d| d.message.clone()).collect(),
            }
        }
        "xor_guard" => {
            let (ok, rows, diags) = evaluate_2input_truth_table(doc, |a, b| a ^ b);
            ValidationResult {
                validator_id: "challenge-10-mini-circuit".into(),
                solver_version: SOLVER_VERSION.into(),
                passed: ok,
                summary: String::new(),
                criteria: vec![crit(
                    "rubric_xor",
                    "Rubric: 2-Input Parity / Difference Detector (XOR)",
                    ok,
                    Some(rows.join("; ")),
                    Some("(0,0)->0, (0,1)->1, (1,0)->1, (1,1)->0".into()),
                    "Output must be HIGH when the two inputs differ.",
                )],
                diagnostics: diags,
            }
        }
        _ => {
            // regulated_divider: 3.3V ± 0.2V output from any source >= 5V
            let sim = solve_dc(doc);
            let netlist = build_netlist(doc);
            let probe = doc.components.iter().find(|c| c.kind == ComponentKind::VoltageProbe);
            let v_out = probe
                .and_then(|p| netlist.pin_to_net.get(&format!("{}:in", p.id)))
                .and_then(|n| sim.node_voltages.get(n))
                .copied();
            let ok = sim.status != SimulationStatus::Error && v_out.map(|v| (v - 3.3).abs() <= 0.25).unwrap_or(false);
            ValidationResult {
                validator_id: "challenge-10-mini-circuit".into(),
                solver_version: SOLVER_VERSION.into(),
                passed: ok,
                summary: String::new(),
                criteria: vec![crit(
                    "rubric_3v3",
                    "Rubric: 3.3 V Reference Divider (3.05–3.55 V at probe)",
                    ok,
                    v_out.map(|v| format!("{:.2} V", v)),
                    Some("3.05–3.55 V".into()),
                    "Design a divider delivering ~3.3 V to a Voltage Probe.",
                )],
                diagnostics: sim.diagnostics.iter().map(|d| d.message.clone()).collect(),
            }
        }
    };

    sub.criteria.push(crit(
        "documentation",
        "Saved project title and design note (>= 12 chars)",
        has_title && has_note,
        Some(format!("Title: '{}', Note: {} chars", doc.title, doc.notes.trim().len())),
        Some("Custom title + design note".into()),
        "Document your circuit's design goal and values in the Design Notes field.",
    ));

    finalize(
        "challenge-10-mini-circuit",
        sub.criteria,
        sub.diagnostics,
        "Mini circuit design and documentation verified!",
        "Satisfy the selected engineering rubric and include a title & design note.",
    )
}
