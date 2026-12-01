import React, { useMemo, useState } from 'react';
import { formatEng } from '../data/components';
import type { SimulationResult } from '../types/circuit';

interface OscilloscopeProps {
  simResult: SimulationResult | null;
}

const TRACE_COLORS = ['#22d3ee', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'];

export const Oscilloscope: React.FC<OscilloscopeProps> = ({ simResult }) => {
  const waveforms = simResult?.waveforms ?? [];
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const bounds = useMemo(() => {
    let minT = Infinity;
    let maxT = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const wf of waveforms) {
      for (const s of wf.samples) {
        if (s.t < minT) minT = s.t;
        if (s.t > maxT) maxT = s.t;
        if (s.value < minV) minV = s.value;
        if (s.value > maxV) maxV = s.value;
      }
    }
    if (!Number.isFinite(minT)) return { minT: 0, maxT: 1, minV: 0, maxV: 5 };
    if (maxT <= minT) maxT = minT + 1;
    if (Math.abs(maxV - minV) < 1e-6) {
      minV -= 1;
      maxV += 1;
    } else {
      const pad = (maxV - minV) * 0.12;
      minV -= pad;
      maxV += pad;
    }
    return { minT, maxT, minV, maxV };
  }, [waveforms]);

  if (!simResult) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-[var(--cv-text-muted)]">
        Run a Transient or Clock/Logic simulation to inspect real sampled waveforms.
      </div>
    );
  }

  if (waveforms.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 text-center text-xs text-[var(--cv-text-muted)]">
        <span>No time-domain waveforms in the current {simResult.modeUsed.toUpperCase()} result.</span>
        <span>Add a Capacitor or Clock Source and run in Transient or Logic mode to capture oscilloscope traces.</span>
      </div>
    );
  }

  const W = 720;
  const H = 180;
  const padL = 52;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (t: number) => padL + ((t - bounds.minT) / (bounds.maxT - bounds.minT)) * plotW;
  const toY = (v: number) => padT + (1 - (v - bounds.minV) / (bounds.maxV - bounds.minV)) * plotH;

  const firstWf = waveforms[0];
  const cursorSample =
    hoverIdx !== null && firstWf?.samples[hoverIdx] ? firstWf.samples[hoverIdx] : null;

  return (
    <div className="flex h-full flex-col gap-2" data-testid="oscilloscope-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {waveforms.map((wf, i) => (
            <span key={wf.signalId} className="font-mono-tech flex items-center gap-1.5 text-[11px]">
              <span
                className="rounded px-1 py-0.5 text-[9px] font-bold text-[#081018]"
                style={{ backgroundColor: TRACE_COLORS[i % TRACE_COLORS.length] }}
              >
                CH{i + 1}
              </span>
              <span className="text-[var(--cv-text)]">{wf.label}</span>
              <span className="text-[var(--cv-text-muted)]">({wf.unit})</span>
            </span>
          ))}
        </div>
        {cursorSample && (
          <div className="font-mono-tech flex items-center gap-3 text-[11px] text-[var(--cv-accent)]">
            <span>t = {cursorSample.t.toFixed(3)} s</span>
            {waveforms.map((wf) => {
              const s = wf.samples[hoverIdx!];
              if (!s) return null;
              return (
                <span key={wf.signalId}>
                  {wf.label}: {wf.unit === 'logic' ? (s.value >= 0.5 ? '1' : '0') : formatEng(s.value, wf.unit)}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-full w-full rounded border border-[var(--cv-border)] bg-[#090d12]"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * W;
          const frac = Math.max(0, Math.min(1, (relX - padL) / plotW));
          if (firstWf && firstWf.samples.length > 0) {
            setHoverIdx(Math.round(frac * (firstWf.samples.length - 1)));
          }
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + f * plotH;
          const val = bounds.maxV - f * (bounds.maxV - bounds.minV);
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#1b2535" strokeWidth={1} />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize={9} fill="#64748b" className="font-mono-tech">
                {val.toFixed(2)}
              </text>
            </g>
          );
        })}

        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const x = padL + f * plotW;
          const t = bounds.minT + f * (bounds.maxT - bounds.minT);
          return (
            <g key={f}>
              <line x1={x} y1={padT} x2={x} y2={H - padB} stroke="#1b2535" strokeWidth={1} />
              <text x={x} y={H - 8} textAnchor="middle" fontSize={9} fill="#64748b" className="font-mono-tech">
                {t.toFixed(2)}s
              </text>
            </g>
          );
        })}

        {waveforms.map((wf, idx) => {
          // Decimate display points conservatively if > 400 samples for smooth low-end rendering
          const step = Math.max(1, Math.floor(wf.samples.length / 400));
          const pts: string[] = [];
          for (let i = 0; i < wf.samples.length; i += step) {
            const s = wf.samples[i];
            pts.push(`${toX(s.t).toFixed(1)},${toY(s.value).toFixed(1)}`);
          }
          const last = wf.samples[wf.samples.length - 1];
          if (last) pts.push(`${toX(last.t).toFixed(1)},${toY(last.value).toFixed(1)}`);
          return (
            <polyline
              key={wf.signalId}
              points={pts.join(' ')}
              fill="none"
              stroke={TRACE_COLORS[idx % TRACE_COLORS.length]}
              strokeWidth={2}
            />
          );
        })}

        {cursorSample && (
          <line
            x1={toX(cursorSample.t)}
            y1={padT}
            x2={toX(cursorSample.t)}
            y2={H - padB}
            stroke="#94a3b8"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
        )}
      </svg>
    </div>
  );
};
