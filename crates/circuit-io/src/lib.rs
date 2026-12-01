use circuit_core::{CircuitDocument, ComponentKind, WireEndpoint, CURRENT_SCHEMA_VERSION};
use std::collections::BTreeMap;

pub fn export_json(doc: &CircuitDocument) -> Result<String, serde_json::Error> {
    serde_json::to_string_pretty(doc)
}

pub fn import_json(raw: &str) -> Result<CircuitDocument, String> {
    let mut doc: CircuitDocument =
        serde_json::from_str(raw).map_err(|e| format!("Invalid circuit JSON: {}", e))?;
    if doc.schema_version == 0 {
        doc.schema_version = CURRENT_SCHEMA_VERSION;
    }
    if doc.schema_version > CURRENT_SCHEMA_VERSION {
        return Err(format!(
            "Unsupported schema version {} (current is {}).",
            doc.schema_version, CURRENT_SCHEMA_VERSION
        ));
    }
    Ok(doc)
}

fn pin_offset(kind: &ComponentKind, pin_id: &str) -> (f64, f64) {
    match kind {
        ComponentKind::Ground => (0.0, -24.0),
        ComponentKind::VoltageProbe | ComponentKind::ThresholdProbe | ComponentKind::LogicProbe => {
            (-24.0, 0.0)
        }
        ComponentKind::LogicInput | ComponentKind::ClockSource => (24.0, 0.0),
        ComponentKind::AndGate
        | ComponentKind::OrGate
        | ComponentKind::NandGate
        | ComponentKind::NorGate
        | ComponentKind::XorGate => match pin_id {
            "a" => (-36.0, -14.0),
            "b" => (-36.0, 14.0),
            "out" => (36.0, 0.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::NotGate => match pin_id {
            "a" => (-32.0, 0.0),
            "out" => (32.0, 0.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::SpdtSwitch => match pin_id {
            "com" => (-36.0, 0.0),
            "a" => (36.0, -16.0),
            "b" => (36.0, 16.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::Potentiometer => match pin_id {
            "ccw" => (-36.0, -14.0),
            "wiper" => (36.0, 0.0),
            "cw" => (-36.0, 14.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::RgbLed => match pin_id {
            "r" => (-36.0, -18.0),
            "g" => (-36.0, 0.0),
            "b" => (-36.0, 18.0),
            "cathode" => (36.0, 0.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::ArduinoUno => match pin_id {
            "5v" => (-56.0, -32.0),
            "3v3" => (-56.0, -12.0),
            "gnd" => (-56.0, 12.0),
            "a0" => (-56.0, 32.0),
            "d2" => (56.0, -36.0),
            "d3" => (56.0, -18.0),
            "d4" => (56.0, 0.0),
            "d5" => (56.0, 18.0),
            "d13" => (56.0, 36.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::Esp32Devkit => match pin_id {
            "3v3" => (-48.0, -30.0),
            "vin" => (-48.0, -10.0),
            "gnd" => (-48.0, 10.0),
            "dac1" => (-48.0, 30.0),
            "gpio2" => (48.0, -30.0),
            "gpio4" => (48.0, -10.0),
            "gpio5" => (48.0, 10.0),
            "gpio12" => (48.0, 30.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::RpiPico => match pin_id {
            "vsys" => (-48.0, -30.0),
            "3v3" => (-48.0, -10.0),
            "gnd" => (-48.0, 10.0),
            "gp25" => (-48.0, 30.0),
            "gp0" => (48.0, -30.0),
            "gp1" => (48.0, -10.0),
            "gp2" => (48.0, 10.0),
            "gp15" => (48.0, 30.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::Breadboard => match pin_id {
            "vcc_1" => (-60.0, -36.0),
            "vcc_2" => (60.0, -36.0),
            "bus1_a" => (-40.0, -14.0),
            "bus1_b" => (-40.0, 14.0),
            "bus2_a" => (-14.0, -14.0),
            "bus2_b" => (-14.0, 14.0),
            "bus3_a" => (14.0, -14.0),
            "bus3_b" => (14.0, 14.0),
            "bus4_a" => (40.0, -14.0),
            "bus4_b" => (40.0, 14.0),
            "gnd_1" => (-60.0, 36.0),
            "gnd_2" => (60.0, 36.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::TrafficSequencer => match pin_id {
            "clk" => (-44.0, 0.0),
            "red" => (44.0, -20.0),
            "yellow" => (44.0, 0.0),
            "green" => (44.0, 20.0),
            _ => (0.0, 0.0),
        },
        ComponentKind::NpnTransistor => match pin_id {
            "base" => (-32.0, 0.0),
            "collector" => (20.0, -28.0),
            "emitter" => (20.0, 28.0),
            _ => (0.0, 0.0),
        },
        _ => match pin_id {
            "pos" | "a" | "anode" | "in" | "out" if pin_id != "out" => (-36.0, 0.0),
            "neg" | "b" | "cathode" | "out" => (36.0, 0.0),
            _ => (-36.0, 0.0),
        },
    }
}

fn rotate_point(dx: f64, dy: f64, deg: i32) -> (f64, f64) {
    let norm = ((deg % 360) + 360) % 360;
    match norm {
        90 => (-dy, dx),
        180 => (-dx, -dy),
        270 => (dy, -dx),
        _ => (dx, dy),
    }
}

pub fn export_svg(doc: &CircuitDocument) -> String {
    let mut min_x = f64::INFINITY;
    let mut min_y = f64::INFINITY;
    let mut max_x = f64::NEG_INFINITY;
    let mut max_y = f64::NEG_INFINITY;

    for c in &doc.components {
        min_x = min_x.min(c.x - 60.0);
        min_y = min_y.min(c.y - 60.0);
        max_x = max_x.max(c.x + 60.0);
        max_y = max_y.max(c.y + 60.0);
    }
    if !min_x.is_finite() {
        min_x = 0.0;
        min_y = 0.0;
        max_x = 400.0;
        max_y = 300.0;
    }

    let width = (max_x - min_x).max(240.0);
    let height = (max_y - min_y).max(180.0);

    let comp_map: BTreeMap<&str, _> = doc.components.iter().map(|c| (c.id.as_str(), c)).collect();
    let junc_map: BTreeMap<&str, _> = doc.junctions.iter().map(|j| (j.id.as_str(), j)).collect();

    let resolve_xy = |ep: &WireEndpoint| -> Option<(f64, f64)> {
        match ep {
            WireEndpoint::Pin {
                component_id,
                pin_id,
            } => {
                let c = comp_map.get(component_id.as_str())?;
                let (ox, oy) = pin_offset(&c.kind, pin_id);
                let (rx, ry) = rotate_point(ox, oy, c.rotation);
                Some((c.x + rx, c.y + ry))
            }
            WireEndpoint::Junction { junction_id } => {
                let j = junc_map.get(junction_id.as_str())?;
                Some((j.x, j.y))
            }
        }
    };

    let mut svg = String::new();
    svg.push_str(&format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"{} {} {} {}\" width=\"{}\" height=\"{}\">\n",
        min_x, min_y, width, height, width, height
    ));
    svg.push_str(&format!(
        "  <rect x=\"{}\" y=\"{}\" width=\"{}\" height=\"{}\" fill=\"#0d1117\"/>\n",
        min_x, min_y, width, height
    ));

    for w in &doc.wires {
        if let (Some((x1, y1)), Some((x2, y2))) = (resolve_xy(&w.from), resolve_xy(&w.to)) {
            let mid_x = x2;
            svg.push_str(&format!(
                "  <polyline points=\"{},{} {},{} {},{}\" fill=\"none\" stroke=\"#38bdf8\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n",
                x1, y1, mid_x, y1, x2, y2
            ));
        }
    }

    for j in &doc.junctions {
        svg.push_str(&format!(
            "  <circle cx=\"{}\" cy=\"{}\" r=\"4\" fill=\"#38bdf8\"/>\n",
            j.x, j.y
        ));
    }

    for c in &doc.components {
        svg.push_str(&format!(
            "  <g transform=\"translate({}, {}) rotate({})\">\n",
            c.x, c.y, c.rotation
        ));
        svg.push_str("    <rect x=\"-28\" y=\"-18\" width=\"56\" height=\"36\" rx=\"6\" fill=\"#161b22\" stroke=\"#94a3b8\" stroke-width=\"1.8\"/>\n");
        svg.push_str(&format!(
            "    <text x=\"0\" y=\"4\" fill=\"#f8fafc\" font-family=\"monospace\" font-size=\"11\" text-anchor=\"middle\">{}</text>\n",
            c.designator
        ));
        svg.push_str("  </g>\n");
    }

    svg.push_str("</svg>\n");
    svg
}
