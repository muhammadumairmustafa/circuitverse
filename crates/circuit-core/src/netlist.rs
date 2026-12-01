use crate::catalog::pins_for_kind;
use crate::model::{
    CircuitDocument, ComponentKind, Diagnostic, DiagnosticSeverity, WireEndpoint,
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Net {
    pub id: String,
    pub is_ground: bool,
    pub pins: Vec<PinKey>,
    pub junctions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord, Hash)]
#[serde(rename_all = "camelCase")]
pub struct PinKey {
    pub component_id: String,
    pub pin_id: String,
}

impl PinKey {
    pub fn as_key(&self) -> String {
        format!("{}:{}", self.component_id, self.pin_id)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Netlist {
    pub nets: Vec<Net>,
    pub pin_to_net: BTreeMap<String, String>,
    pub junction_to_net: BTreeMap<String, String>,
    pub ground_net_id: Option<String>,
    pub diagnostics: Vec<Diagnostic>,
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
enum NodeItem {
    Pin(String, String),
    Junction(String),
}

struct UnionFind {
    parent: Vec<usize>,
}

impl UnionFind {
    fn new(n: usize) -> Self {
        Self {
            parent: (0..n).collect(),
        }
    }

    fn find(&mut self, mut x: usize) -> usize {
        while self.parent[x] != x {
            self.parent[x] = self.parent[self.parent[x]];
            x = self.parent[x];
        }
        x
    }

    fn union(&mut self, a: usize, b: usize) {
        let ra = self.find(a);
        let rb = self.find(b);
        if ra != rb {
            if ra < rb {
                self.parent[rb] = ra;
            } else {
                self.parent[ra] = rb;
            }
        }
    }
}

pub fn build_netlist(doc: &CircuitDocument) -> Netlist {
    let mut items: Vec<NodeItem> = Vec::new();
    let mut item_index: BTreeMap<NodeItem, usize> = BTreeMap::new();
    let mut diagnostics: Vec<Diagnostic> = Vec::new();

    // Deterministic ordering of components and pins
    let mut sorted_comps: Vec<_> = doc.components.iter().collect();
    sorted_comps.sort_by(|a, b| a.id.cmp(&b.id));

    for comp in &sorted_comps {
        for &pin in pins_for_kind(&comp.kind) {
            let node = NodeItem::Pin(comp.id.clone(), pin.to_string());
            if !item_index.contains_key(&node) {
                let idx = items.len();
                items.push(node.clone());
                item_index.insert(node, idx);
            }
        }
    }

    let mut sorted_junctions: Vec<_> = doc.junctions.iter().collect();
    sorted_junctions.sort_by(|a, b| a.id.cmp(&b.id));
    for j in &sorted_junctions {
        let node = NodeItem::Junction(j.id.clone());
        if !item_index.contains_key(&node) {
            let idx = items.len();
            items.push(node.clone());
            item_index.insert(node, idx);
        }
    }

    let mut uf = UnionFind::new(items.len());

    let mut resolve_endpoint = |ep: &WireEndpoint, wire_id: &str| -> Option<usize> {
        let node = match ep {
            WireEndpoint::Pin {
                component_id,
                pin_id,
            } => NodeItem::Pin(component_id.clone(), pin_id.clone()),
            WireEndpoint::Junction { junction_id } => NodeItem::Junction(junction_id.clone()),
        };
        let found = item_index.get(&node).copied();
        if found.is_none() {
            diagnostics.push(Diagnostic {
                severity: DiagnosticSeverity::Warning,
                code: "DANGLING_WIRE".to_string(),
                message: format!("Wire {} references a missing terminal or junction.", wire_id),
                related_ids: vec![wire_id.to_string()],
                suggested_fix: Some("Delete and redraw the disconnected wire.".to_string()),
            });
        }
        found
    };

    for wire in &doc.wires {
        let a = resolve_endpoint(&wire.from, &wire.id);
        let b = resolve_endpoint(&wire.to, &wire.id);
        if let (Some(ia), Some(ib)) = (a, b) {
            uf.union(ia, ib);
        }
    }

    // Internal solderless breadboard terminal bus connections
    let breadboard_buses = [
        ("vcc_1", "vcc_2"),
        ("gnd_1", "gnd_2"),
        ("bus1_a", "bus1_b"),
        ("bus2_a", "bus2_b"),
        ("bus3_a", "bus3_b"),
        ("bus4_a", "bus4_b"),
    ];
    for comp in &sorted_comps {
        if comp.kind == ComponentKind::Breadboard {
            for (p1, p2) in breadboard_buses {
                if let (Some(&ia), Some(&ib)) = (
                    item_index.get(&NodeItem::Pin(comp.id.clone(), p1.to_string())),
                    item_index.get(&NodeItem::Pin(comp.id.clone(), p2.to_string())),
                ) {
                    uf.union(ia, ib);
                }
            }
        }
    }

    // Group items by root
    let mut groups: BTreeMap<usize, Vec<NodeItem>> = BTreeMap::new();
    for (idx, item) in items.iter().enumerate() {
        let root = uf.find(idx);
        groups.entry(root).or_default().push(item.clone());
    }

    // Identify ground roots (explicit Ground component, or a wired microcontroller board's GND pin)
    let mut ground_roots: BTreeSet<usize> = BTreeSet::new();
    for comp in &sorted_comps {
        if comp.kind == ComponentKind::Ground {
            if let Some(&idx) = item_index.get(&NodeItem::Pin(comp.id.clone(), "gnd".to_string())) {
                ground_roots.insert(uf.find(idx));
            }
        } else if comp.kind.is_board() {
            if let Some(&idx) = item_index.get(&NodeItem::Pin(comp.id.clone(), "gnd".to_string())) {
                ground_roots.insert(uf.find(idx));
            }
        }
    }

    // Assign deterministic net IDs:
    // Ground-connected components share the "gnd" net name (if multiple separate GND symbols exist, they all tie to reference 0V).
    let mut nets: Vec<Net> = Vec::new();
    let mut pin_to_net: BTreeMap<String, String> = BTreeMap::new();
    let mut junction_to_net: BTreeMap<String, String> = BTreeMap::new();

    // Sort groups by first NodeItem deterministically
    let mut ordered_groups: Vec<(usize, Vec<NodeItem>)> = groups.into_iter().collect();
    ordered_groups.sort_by(|(_, a), (_, b)| a.cmp(b));

    let mut ground_pins: Vec<PinKey> = Vec::new();
    let mut ground_junctions: Vec<String> = Vec::new();
    let mut has_ground = false;
    let mut non_ground_idx = 1usize;

    for (root, members) in ordered_groups {
        let is_gnd = ground_roots.contains(&root);
        let mut pins = Vec::new();
        let mut junctions = Vec::new();

        for m in members {
            match m {
                NodeItem::Pin(cid, pid) => {
                    pins.push(PinKey {
                        component_id: cid,
                        pin_id: pid,
                    });
                }
                NodeItem::Junction(jid) => junctions.push(jid),
            }
        }

        if is_gnd {
            has_ground = true;
            for p in &pins {
                pin_to_net.insert(p.as_key(), "gnd".to_string());
                ground_pins.push(p.clone());
            }
            for j in &junctions {
                junction_to_net.insert(j.clone(), "gnd".to_string());
                ground_junctions.push(j.clone());
            }
        } else {
            // Skip completely isolated unconnected single pins? Keep them in pin_to_net so floating detection works!
            let net_id = format!("net_{}", non_ground_idx);
            non_ground_idx += 1;
            for p in &pins {
                pin_to_net.insert(p.as_key(), net_id.clone());
            }
            for j in &junctions {
                junction_to_net.insert(j.clone(), net_id.clone());
            }
            nets.push(Net {
                id: net_id,
                is_ground: false,
                pins,
                junctions,
            });
        }
    }

    if has_ground {
        ground_pins.sort();
        ground_junctions.sort();
        nets.insert(
            0,
            Net {
                id: "gnd".to_string(),
                is_ground: true,
                pins: ground_pins,
                junctions: ground_junctions,
            },
        );
    }

    Netlist {
        nets,
        pin_to_net,
        junction_to_net,
        ground_net_id: if has_ground {
            Some("gnd".to_string())
        } else {
            None
        },
        diagnostics,
    }
}
