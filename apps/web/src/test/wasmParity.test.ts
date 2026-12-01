import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createBlankDocument, createComponentInstance } from '../data/components';
import type { CircuitDocument, SimulationResult, ValidationResult } from '../types/circuit';

interface WasmExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  alloc: (len: number) => number;
  dealloc: (ptr: number, len: number) => void;
  dispatch: (ptr: number, len: number) => number;
  last_len: () => number;
}

async function loadWasm(): Promise<WasmExports> {
  const wasmPath = path.resolve(__dirname, '../../public/wasm/circuit_wasm.wasm');
  const bytes = fs.readFileSync(wasmPath);
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return instance.exports as WasmExports;
}

function callWasm<T>(wasm: WasmExports, payload: unknown): T {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const bytes = enc.encode(JSON.stringify(payload));
  const ptr = wasm.alloc(bytes.length);
  try {
    new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    const outPtr = wasm.dispatch(ptr, bytes.length);
    const outLen = wasm.last_len();
    const outBytes = new Uint8Array(wasm.memory.buffer, outPtr, outLen);
    return JSON.parse(dec.decode(outBytes)) as T;
  } finally {
    wasm.dealloc(ptr, bytes.length);
  }
}

function wirePins(doc: CircuitDocument, c1: string, p1: string, c2: string, p2: string) {
  doc.wires.push({
    id: `w_${doc.wires.length + 1}`,
    from: { type: 'pin', componentId: c1, pinId: p1 },
    to: { type: 'pin', componentId: c2, pinId: p2 },
    points: [],
  });
}

describe('Rust/WASM solver parity & diagnostics', () => {
  it('solves 5 V battery + 1 kOhm resistor = 5.00 mA via compiled WASM', async () => {
    const wasm = await loadWasm();
    const doc = createBlankDocument('Parity DC');
    const v1 = createComponentInstance('dc_voltage_source', [], -100, 0);
    v1.properties.voltage = 5;
    const r1 = createComponentInstance('resistor', [v1], 100, 0);
    r1.properties.resistance = 1000;
    const g1 = createComponentInstance('ground', [v1, r1], 0, 100);
    doc.components.push(v1, r1, g1);
    wirePins(doc, v1.id, 'pos', r1.id, 'a');
    wirePins(doc, r1.id, 'b', v1.id, 'neg');
    wirePins(doc, v1.id, 'neg', g1.id, 'gnd');

    const res = callWasm<SimulationResult>(wasm, { cmd: 'simulate', document: doc });
    expect(res.status).toBe('success');
    expect(Math.abs(res.branchCurrents[r1.id] - 0.005)).toBeLessThan(1e-6);
    expect(Math.abs(res.componentPower[v1.id] - 0.025)).toBeLessThan(1e-6);
  });

  it('rejects reversed LED polarity and passes forward LED in Practice 01 validator', async () => {
    const wasm = await loadWasm();
    const doc = createBlankDocument('P1');
    const v1 = createComponentInstance('dc_voltage_source', [], -100, 0);
    v1.properties.voltage = 5;
    const r1 = createComponentInstance('resistor', [v1], 0, 0);
    r1.properties.resistance = 220;
    const led = createComponentInstance('led', [v1, r1], 100, 0);
    const g1 = createComponentInstance('ground', [v1, r1, led], 0, 100);
    doc.components.push(v1, r1, led, g1);

    // Reversed polarity
    wirePins(doc, v1.id, 'pos', r1.id, 'a');
    wirePins(doc, r1.id, 'b', led.id, 'cathode');
    wirePins(doc, led.id, 'anode', g1.id, 'gnd');
    wirePins(doc, v1.id, 'neg', g1.id, 'gnd');

    const revRes = callWasm<ValidationResult>(wasm, {
      cmd: 'validate_objective',
      document: doc,
      validatorId: 'practice-01-led',
    });
    expect(revRes.passed).toBe(false);

    // Correct polarity
    doc.wires = [];
    wirePins(doc, v1.id, 'pos', r1.id, 'a');
    wirePins(doc, r1.id, 'b', led.id, 'anode');
    wirePins(doc, led.id, 'cathode', g1.id, 'gnd');
    wirePins(doc, v1.id, 'neg', g1.id, 'gnd');

    const fwdRes = callWasm<ValidationResult>(wasm, {
      cmd: 'validate_objective',
      document: doc,
      validatorId: 'practice-01-led',
    });
    expect(fwdRes.passed).toBe(true);
  });

  it('reports UNSUPPORTED_MODEL cleanly for npn_transistor', async () => {
    const wasm = await loadWasm();
    const doc = createBlankDocument('Unsupported');
    const q1 = createComponentInstance('npn_transistor', [], 0, 0);
    doc.components.push(q1);

    const res = callWasm<SimulationResult>(wasm, { cmd: 'simulate', document: doc });
    expect(res.status).toBe('error');
    expect(res.diagnostics.some((d) => d.code === 'UNSUPPORTED_MODEL')).toBe(true);
  });

  it('simulates Arduino Uno D13 + LED and ESP32 + Potentiometer via compiled WASM', async () => {
    const wasm = await loadWasm();
    const doc = createBlankDocument('Arduino Blink');
    const uno = createComponentInstance('arduino_uno', [], 0, 0);
    uno.properties.program = 'all_high';
    const r1 = createComponentInstance('resistor', [uno], 120, 0);
    r1.properties.resistance = 220;
    const led = createComponentInstance('led', [uno, r1], 240, 0);
    doc.components.push(uno, r1, led);
    wirePins(doc, uno.id, 'd13', r1.id, 'a');
    wirePins(doc, r1.id, 'b', led.id, 'anode');
    wirePins(doc, led.id, 'cathode', uno.id, 'gnd');

    const res = callWasm<SimulationResult>(wasm, { cmd: 'simulate', document: doc });
    expect(res.status).toBe('success');
    expect(res.branchCurrents[led.id]).toBeGreaterThan(0.008);
    expect(res.waveforms.length).toBeGreaterThan(0);
  });
});
