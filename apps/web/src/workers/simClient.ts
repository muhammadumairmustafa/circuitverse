import type { CircuitDocument, Diagnostic, Netlist, SimulationResult, ValidationResult } from '../types/circuit';

type PendingEntry = {
  resolve: (val: unknown) => void;
  reject: (err: Error) => void;
  cancelled: boolean;
};

class SimClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingEntry>();
  private cache = new Map<string, SimulationResult>();
  private latestSimReqId = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
        const entry = this.pending.get(ev.data.id);
        if (!entry) return;
        this.pending.delete(ev.data.id);
        if (entry.cancelled) {
          entry.reject(new Error('CANCELLED'));
          return;
        }
        if (ev.data.ok) {
          entry.resolve(ev.data.result);
        } else {
          entry.reject(new Error(ev.data.error ?? 'WASM worker error'));
        }
      };
      this.worker.onerror = (ev) => {
        for (const [, entry] of this.pending) {
          entry.reject(new Error(ev.message || 'Worker crashed'));
        }
        this.pending.clear();
        this.worker = null;
      };
    }
    return this.worker;
  }

  private request<T>(payload: unknown, supersedeSim = false): Promise<T> {
    const id = this.nextId++;
    if (supersedeSim) {
      if (this.latestSimReqId > 0) {
        const prev = this.pending.get(this.latestSimReqId);
        if (prev) prev.cancelled = true;
      }
      this.latestSimReqId = id;
    }

    const worker = this.ensureWorker();
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (val: unknown) => void,
        reject,
        cancelled: false,
      });
      worker.postMessage({ id, payload });
    });
  }

  cancelPendingSimulation(): void {
    if (this.latestSimReqId > 0) {
      const prev = this.pending.get(this.latestSimReqId);
      if (prev) prev.cancelled = true;
    }
    // Terminate and respawn worker if a long calculation is actively running
    if (this.worker && this.pending.size > 0) {
      this.worker.terminate();
      this.worker = null;
      for (const [, entry] of this.pending) {
        entry.reject(new Error('CANCELLED'));
      }
      this.pending.clear();
    }
  }

  private hashDocument(doc: CircuitDocument): string {
    return JSON.stringify({
      components: doc.components,
      wires: doc.wires,
      junctions: doc.junctions,
      simulation: doc.simulation,
    });
  }

  async simulate(doc: CircuitDocument): Promise<SimulationResult> {
    const key = this.hashDocument(doc);
    const cached = this.cache.get(key);
    if (cached) return cached;

    const result = await this.request<SimulationResult>({ cmd: 'simulate', document: doc }, true);
    if (this.cache.size > 40) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) this.cache.delete(firstKey);
    }
    this.cache.set(key, result);
    return result;
  }

  async buildNetlist(doc: CircuitDocument): Promise<Netlist> {
    return this.request<Netlist>({ cmd: 'build_netlist', document: doc });
  }

  async validateDocument(doc: CircuitDocument): Promise<Diagnostic[]> {
    return this.request<Diagnostic[]>({ cmd: 'validate_document', document: doc });
  }

  async validateObjective(
    doc: CircuitDocument,
    validatorId: string,
    rubricId?: string
  ): Promise<ValidationResult> {
    return this.request<ValidationResult>({
      cmd: 'validate_objective',
      document: doc,
      validatorId,
      rubricId: rubricId ?? null,
    });
  }

  async exportSvg(doc: CircuitDocument): Promise<string> {
    const res = await this.request<{ svg: string }>({ cmd: 'export_svg', document: doc });
    return res.svg;
  }

  async exportJson(doc: CircuitDocument): Promise<string> {
    const res = await this.request<{ json: string }>({ cmd: 'export_json', document: doc });
    return res.json;
  }

  async importJson(raw: string): Promise<CircuitDocument> {
    const res = await this.request<{ document?: CircuitDocument; error?: string }>({
      cmd: 'import_json',
      raw,
    });
    if (res.error || !res.document) {
      throw new Error(res.error ?? 'Failed to import circuit JSON');
    }
    return res.document;
  }
}

export const simClient = new SimClient();
