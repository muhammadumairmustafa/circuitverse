pub mod catalog;
pub mod model;
pub mod netlist;

pub use catalog::*;
pub use model::*;
pub use netlist::*;

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    fn make_comp(id: &str, kind: ComponentKind, designator: &str) -> ComponentInstance {
        ComponentInstance {
            id: id.to_string(),
            kind,
            designator: designator.to_string(),
            x: 0.0,
            y: 0.0,
            rotation: 0,
            properties: BTreeMap::new(),
        }
    }

    fn empty_doc() -> CircuitDocument {
        CircuitDocument {
            schema_version: CURRENT_SCHEMA_VERSION,
            document_id: "doc1".to_string(),
            title: "Test".to_string(),
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
            canvas: CanvasSettings::default(),
            components: vec![],
            wires: vec![],
            junctions: vec![],
            net_labels: BTreeMap::new(),
            simulation: SimulationSettings::default(),
            notes: String::new(),
            tags: vec![],
        }
    }

    #[test]
    fn two_terminals_connected_by_wire_resolve_to_same_net() {
        let mut doc = empty_doc();
        doc.components.push(make_comp("v1", ComponentKind::DcVoltageSource, "V1"));
        doc.components.push(make_comp("r1", ComponentKind::Resistor, "R1"));
        doc.wires.push(Wire {
            id: "w1".to_string(),
            from: WireEndpoint::Pin {
                component_id: "v1".into(),
                pin_id: "pos".into(),
            },
            to: WireEndpoint::Pin {
                component_id: "r1".into(),
                pin_id: "a".into(),
            },
            points: vec![],
        });

        let nl = build_netlist(&doc);
        assert_eq!(nl.pin_to_net.get("v1:pos"), nl.pin_to_net.get("r1:a"));
        assert_ne!(nl.pin_to_net.get("v1:pos"), nl.pin_to_net.get("r1:b"));
    }

    #[test]
    fn multiple_wires_and_junctions_merge_correctly() {
        let mut doc = empty_doc();
        doc.components.push(make_comp("v1", ComponentKind::DcVoltageSource, "V1"));
        doc.components.push(make_comp("r1", ComponentKind::Resistor, "R1"));
        doc.components.push(make_comp("r2", ComponentKind::Resistor, "R2"));
        doc.junctions.push(Junction {
            id: "j1".into(),
            x: 100.0,
            y: 100.0,
            label: None,
        });
        doc.wires.push(Wire {
            id: "w1".into(),
            from: WireEndpoint::Pin {
                component_id: "v1".into(),
                pin_id: "pos".into(),
            },
            to: WireEndpoint::Junction {
                junction_id: "j1".into(),
            },
            points: vec![],
        });
        doc.wires.push(Wire {
            id: "w2".into(),
            from: WireEndpoint::Junction {
                junction_id: "j1".into(),
            },
            to: WireEndpoint::Pin {
                component_id: "r1".into(),
                pin_id: "a".into(),
            },
            points: vec![],
        });
        doc.wires.push(Wire {
            id: "w3".into(),
            from: WireEndpoint::Junction {
                junction_id: "j1".into(),
            },
            to: WireEndpoint::Pin {
                component_id: "r2".into(),
                pin_id: "a".into(),
            },
            points: vec![],
        });

        let nl = build_netlist(&doc);
        let n = nl.pin_to_net.get("v1:pos").unwrap();
        assert_eq!(nl.pin_to_net.get("r1:a").unwrap(), n);
        assert_eq!(nl.pin_to_net.get("r2:a").unwrap(), n);
    }

    #[test]
    fn visual_crossing_without_junction_does_not_connect() {
        let mut doc = empty_doc();
        doc.components.push(make_comp("r1", ComponentKind::Resistor, "R1"));
        doc.components.push(make_comp("r2", ComponentKind::Resistor, "R2"));
        doc.components.push(make_comp("r3", ComponentKind::Resistor, "R3"));
        doc.components.push(make_comp("r4", ComponentKind::Resistor, "R4"));
        doc.wires.push(Wire {
            id: "w1".into(),
            from: WireEndpoint::Pin {
                component_id: "r1".into(),
                pin_id: "a".into(),
            },
            to: WireEndpoint::Pin {
                component_id: "r2".into(),
                pin_id: "a".into(),
            },
            points: vec![Point { x: 0.0, y: 100.0 }, Point { x: 200.0, y: 100.0 }],
        });
        doc.wires.push(Wire {
            id: "w2".into(),
            from: WireEndpoint::Pin {
                component_id: "r3".into(),
                pin_id: "a".into(),
            },
            to: WireEndpoint::Pin {
                component_id: "r4".into(),
                pin_id: "a".into(),
            },
            points: vec![Point { x: 100.0, y: 0.0 }, Point { x: 100.0, y: 200.0 }],
        });

        let nl = build_netlist(&doc);
        assert_ne!(nl.pin_to_net.get("r1:a"), nl.pin_to_net.get("r3:a"));
    }

    #[test]
    fn deterministic_net_ids_for_identical_documents() {
        let mut doc1 = empty_doc();
        doc1.components.push(make_comp("v1", ComponentKind::DcVoltageSource, "V1"));
        doc1.components.push(make_comp("r1", ComponentKind::Resistor, "R1"));
        doc1.components.push(make_comp("g1", ComponentKind::Ground, "GND1"));
        doc1.wires.push(Wire {
            id: "w1".into(),
            from: WireEndpoint::Pin {
                component_id: "v1".into(),
                pin_id: "neg".into(),
            },
            to: WireEndpoint::Pin {
                component_id: "g1".into(),
                pin_id: "gnd".into(),
            },
            points: vec![],
        });

        let nl1 = build_netlist(&doc1);
        let nl2 = build_netlist(&doc1);
        assert_eq!(nl1.pin_to_net, nl2.pin_to_net);
        assert_eq!(nl1.nets, nl2.nets);
    }
}
