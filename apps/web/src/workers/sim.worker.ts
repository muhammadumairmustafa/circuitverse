/// <reference lib="webworker" />

interface WasmExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  alloc: (len: number) => number;
  dealloc: (ptr: number, len: number) => void;
  dispatch: (ptr: number, len: number) => number;
  last_len: () => number;
}

let wasmInstance: WasmExports | null = null;
let wasmInitPromise: Promise<WasmExports> | null = null;

async function getWasm(): Promise<WasmExports> {
  if (wasmInstance) return wasmInstance;
  if (!wasmInitPromise) {
    wasmInitPromise = (async () => {
      const base = import.meta.env.BASE_URL || '/';
      const cleanBase = base.endsWith('/') ? base : `${base}/`;
      const url = new URL(`${cleanBase}wasm/circuit_wasm.wasm`, self.location.origin);
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Failed to fetch WASM solver (${res.status})`);
      }
      const bytes = await res.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      wasmInstance = instance.exports as WasmExports;
      return wasmInstance;
    })();
  }
  return wasmInitPromise;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function callWasm(payload: unknown): Promise<unknown> {
  const wasm = await getWasm();
  const jsonBytes = encoder.encode(JSON.stringify(payload));
  const inPtr = wasm.alloc(jsonBytes.length);
  try {
    new Uint8Array(wasm.memory.buffer, inPtr, jsonBytes.length).set(jsonBytes);
    const outPtr = wasm.dispatch(inPtr, jsonBytes.length);
    const outLen = wasm.last_len();
    const outBytes = new Uint8Array(wasm.memory.buffer, outPtr, outLen);
    const text = decoder.decode(outBytes);
    return JSON.parse(text);
  } finally {
    wasm.dealloc(inPtr, jsonBytes.length);
  }
}

self.onmessage = async (ev: MessageEvent<{ id: number; payload: unknown }>) => {
  const { id, payload } = ev.data;
  const start = performance.now();
  try {
    const result = await callWasm(payload);
    const elapsedMs = performance.now() - start;
    if (result && typeof result === 'object' && 'elapsedMs' in (result as Record<string, unknown>)) {
      (result as Record<string, unknown>).elapsedMs = Number(elapsedMs.toFixed(2));
    }
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
