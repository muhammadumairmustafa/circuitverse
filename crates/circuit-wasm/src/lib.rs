use circuit_core::{build_netlist, validate_document_components, CircuitDocument};
use circuit_io::{export_json, export_svg, import_json};
use circuit_solver::{simulate, validators::validate_objective};
use serde::{Deserialize, Serialize};
use std::cell::RefCell;

thread_local! {
    static LAST_OUTPUT: RefCell<Vec<u8>> = RefCell::new(Vec::new());
}

#[derive(Deserialize)]
#[serde(tag = "cmd", rename_all = "snake_case")]
enum WasmRequest {
    ValidateDocument {
        document: CircuitDocument,
    },
    BuildNetlist {
        document: CircuitDocument,
    },
    Simulate {
        document: CircuitDocument,
    },
    ValidateObjective {
        document: CircuitDocument,
        #[serde(rename = "validatorId")]
        validator_id: String,
        #[serde(rename = "rubricId", default)]
        rubric_id: Option<String>,
    },
    ExportSvg {
        document: CircuitDocument,
    },
    ExportJson {
        document: CircuitDocument,
    },
    ImportJson {
        raw: String,
    },
}

#[derive(Serialize)]
struct ErrorEnvelope {
    error: String,
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        unsafe {
            let _ = Vec::from_raw_parts(ptr, 0, len);
        }
    }
}

#[no_mangle]
pub extern "C" fn last_len() -> usize {
    LAST_OUTPUT.with(|cell| cell.borrow().len())
}

#[no_mangle]
pub extern "C" fn dispatch(ptr: *const u8, len: usize) -> *const u8 {
    let input_bytes = unsafe { std::slice::from_raw_parts(ptr, len) };
    let out_json = match serde_json::from_slice::<WasmRequest>(input_bytes) {
        Ok(req) => handle_request(req),
        Err(e) => serde_json::to_vec(&ErrorEnvelope {
            error: format!("Malformed WASM request: {}", e),
        })
        .unwrap_or_default(),
    };

    LAST_OUTPUT.with(|cell| {
        let mut guard = cell.borrow_mut();
        *guard = out_json;
        guard.as_ptr()
    })
}

fn handle_request(req: WasmRequest) -> Vec<u8> {
    match req {
        WasmRequest::ValidateDocument { document } => {
            serde_json::to_vec(&validate_document_components(&document)).unwrap_or_default()
        }
        WasmRequest::BuildNetlist { document } => {
            serde_json::to_vec(&build_netlist(&document)).unwrap_or_default()
        }
        WasmRequest::Simulate { document } => {
            serde_json::to_vec(&simulate(&document)).unwrap_or_default()
        }
        WasmRequest::ValidateObjective {
            document,
            validator_id,
            rubric_id,
        } => serde_json::to_vec(&validate_objective(
            &document,
            &validator_id,
            rubric_id.as_deref(),
        ))
        .unwrap_or_default(),
        WasmRequest::ExportSvg { document } => {
            serde_json::to_vec(&serde_json::json!({ "svg": export_svg(&document) }))
                .unwrap_or_default()
        }
        WasmRequest::ExportJson { document } => match export_json(&document) {
            Ok(json) => serde_json::to_vec(&serde_json::json!({ "json": json })).unwrap_or_default(),
            Err(e) => serde_json::to_vec(&ErrorEnvelope {
                error: e.to_string(),
            })
            .unwrap_or_default(),
        },
        WasmRequest::ImportJson { raw } => match import_json(&raw) {
            Ok(doc) => serde_json::to_vec(&serde_json::json!({ "document": doc })).unwrap_or_default(),
            Err(e) => serde_json::to_vec(&ErrorEnvelope { error: e }).unwrap_or_default(),
        },
    }
}
