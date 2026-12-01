import React, { useRef, useState } from 'react';
import { COMPONENT_CATALOG, formatEng, getPinWorld2D } from '../data/components';
import type { CircuitDocument, ComponentInstance, SimulationResult, WireEndpoint } from '../types/circuit';
import type { EditorTool } from '../scene3d/CircuitScene3D';

interface Schematic2DProps {
  document: CircuitDocument;
  simResult: SimulationResult | null;
  tool: EditorTool;
  selectedComponentId: string | null;
  selectedWireId: string | null;
  highlightedKinds?: string[];
  onSelectComponent: (id: string | null) => void;
  onSelectWire: (id: string | null) => void;
  onMoveComponent: (id: string, x: number, y: number) => void;
  onCommitMove: () => void;
  onAddWire: (from: WireEndpoint, to: WireEndpoint) => void;
  onSplitWireWithJunction: (wireId: string, x: number, y: number) => void;
}

function snap(v: number, grid: number, enabled: boolean) {
  return enabled ? Math.round(v / grid) * grid : Math.round(v);
}

function resolveEndpoint2D(doc: CircuitDocument, ep: WireEndpoint): { x: number; y: number } | null {
  if (ep.type === 'pin') {
    const c = doc.components.find((x) => x.id === ep.componentId);
    return c ? getPinWorld2D(c, ep.pinId) : null;
  }
  const j = doc.junctions.find((x) => x.id === ep.junctionId);
  return j ? { x: j.x, y: j.y } : null;
}

export const Schematic2D: React.FC<Schematic2DProps> = ({
  document: doc,
  simResult,
  tool,
  selectedComponentId,
  selectedWireId,
  highlightedKinds,
  onSelectComponent,
  onSelectWire,
  onMoveComponent,
  onCommitMove,
  onAddWire,
  onSplitWireWithJunction,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [wireStart, setWireStart] = useState<WireEndpoint | null>(null);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(null);
  const [dragState, setDragState] = useState<{
    mode: 'component' | 'pan';
    id?: string;
    startWorldX: number;
    startWorldY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = clientX - rect.left - rect.width / 2 - pan.x;
    const sy = clientY - rect.top - rect.height / 2 - pan.y;
    return { x: sx / zoom, y: sy / zoom };
  };

  const handleSvgPointerDown = (ev: React.PointerEvent<SVGSVGElement>) => {
    if (ev.target === svgRef.current) {
      if (wireStart) {
        setWireStart(null);
        return;
      }
      onSelectComponent(null);
      onSelectWire(null);
      setDragState({
        mode: 'pan',
        startWorldX: ev.clientX,
        startWorldY: ev.clientY,
        origX: pan.x,
        origY: pan.y,
      });
    }
  };

  const handleSvgPointerMove = (ev: React.PointerEvent<SVGSVGElement>) => {
    const w = clientToWorld(ev.clientX, ev.clientY);
    setCursorWorld(w);
    if (!dragState) return;
    if (dragState.mode === 'pan') {
      setPan({
        x: dragState.origX + (ev.clientX - dragState.startWorldX),
        y: dragState.origY + (ev.clientY - dragState.startWorldY),
      });
    } else if (dragState.mode === 'component' && dragState.id) {
      const dx = w.x - dragState.startWorldX;
      const dy = w.y - dragState.startWorldY;
      onMoveComponent(
        dragState.id,
        snap(dragState.origX + dx, doc.canvas.gridSize, doc.canvas.snapToGrid),
        snap(dragState.origY + dy, doc.canvas.gridSize, doc.canvas.snapToGrid)
      );
    }
  };

  const handleSvgPointerUp = () => {
    if (dragState?.mode === 'component') {
      onCommitMove();
    }
    setDragState(null);
  };

  const handlePinClick = (ev: React.MouseEvent, ep: WireEndpoint) => {
    ev.stopPropagation();
    if (!wireStart) {
      setWireStart(ep);
    } else {
      const same =
        wireStart.type === 'pin' &&
        ep.type === 'pin' &&
        wireStart.componentId === ep.componentId &&
        wireStart.pinId === ep.pinId;
      if (!same) {
        onAddWire(wireStart, ep);
      }
      setWireStart(null);
    }
  };

  const wireStartPt = wireStart ? resolveEndpoint2D(doc, wireStart) : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[var(--cv-bg)]" data-testid="circuit-2d-viewport">
      <svg
        ref={svgRef}
        className="h-full w-full select-none"
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onWheel={(e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.1 : 0.9;
          setZoom((z) => Math.max(0.35, Math.min(2.6, Number((z * factor).toFixed(2)))));
        }}
      >
        <defs>
          <pattern
            id="cv-grid-2d"
            width={doc.canvas.gridSize * zoom}
            height={doc.canvas.gridSize * zoom}
            patternUnits="userSpaceOnUse"
            x={pan.x % (doc.canvas.gridSize * zoom)}
            y={pan.y % (doc.canvas.gridSize * zoom)}
          >
            <circle cx="1" cy="1" r="1" fill="#29384e" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#cv-grid-2d)" />

        <g
          transform={`translate(${(svgRef.current?.clientWidth ?? 800) / 2 + pan.x}, ${(svgRef.current?.clientHeight ?? 500) / 2 + pan.y}) scale(${zoom})`}
        >
          {/* Wires */}
          {doc.wires.map((w) => {
            const p1 = resolveEndpoint2D(doc, w.from);
            const p2 = resolveEndpoint2D(doc, w.to);
            if (!p1 || !p2) return null;
            const isSel = w.id === selectedWireId;
            return (
              <g key={w.id}>
                <polyline
                  points={`${p1.x},${p1.y} ${p2.x},${p1.y} ${p2.x},${p2.y}`}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  className="cursor-pointer"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    if (tool === 'junction' || ev.shiftKey) {
                      const pt = clientToWorld(ev.clientX, ev.clientY);
                      onSplitWireWithJunction(
                        w.id,
                        snap(pt.x, doc.canvas.gridSize, doc.canvas.snapToGrid),
                        snap(pt.y, doc.canvas.gridSize, doc.canvas.snapToGrid)
                      );
                    } else {
                      onSelectWire(w.id);
                      onSelectComponent(null);
                    }
                  }}
                />
                <polyline
                  points={`${p1.x},${p1.y} ${p2.x},${p1.y} ${p2.x},${p2.y}`}
                  fill="none"
                  stroke={isSel ? '#fbbf24' : '#38bdf8'}
                  strokeWidth={isSel ? 3.5 : 2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              </g>
            );
          })}

          {/* Wire Preview */}
          {wireStartPt && cursorWorld && (
            <polyline
              points={`${wireStartPt.x},${wireStartPt.y} ${cursorWorld.x},${wireStartPt.y} ${cursorWorld.x},${cursorWorld.y}`}
              fill="none"
              stroke="#22d3ee"
              strokeDasharray="5 4"
              strokeWidth={2}
              pointerEvents="none"
            />
          )}

          {/* Junctions */}
          {doc.junctions.map((j) => (
            <circle
              key={j.id}
              cx={j.x}
              cy={j.y}
              r={5.5}
              fill="#38bdf8"
              stroke="#0b0f14"
              strokeWidth={1.5}
              className="cursor-pointer"
              onClick={(ev) => handlePinClick(ev, { type: 'junction', junctionId: j.id })}
            />
          ))}

          {/* Components */}
          {doc.components.map((comp) => {
            const spec = COMPONENT_CATALOG[comp.kind];
            const isSel = comp.id === selectedComponentId;
            const isHi = highlightedKinds?.includes(comp.kind) ?? false;
            return (
              <g
                key={comp.id}
                transform={`translate(${comp.x}, ${comp.y})`}
                data-testid={`comp-2d-${comp.id}`}
              >
                <g
                  transform={`rotate(${comp.rotation})`}
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(ev) => {
                    ev.stopPropagation();
                    onSelectComponent(comp.id);
                    onSelectWire(null);
                    if (tool === 'select') {
                      const w = clientToWorld(ev.clientX, ev.clientY);
                      setDragState({
                        mode: 'component',
                        id: comp.id,
                        startWorldX: w.x,
                        startWorldY: w.y,
                        origX: comp.x,
                        origY: comp.y,
                      });
                    }
                  }}
                >
                  <rect
                    x={COMPONENT_CATALOG[comp.kind].category === 'boards' ? -52 : -28}
                    y={COMPONENT_CATALOG[comp.kind].category === 'boards' ? -36 : -18}
                    width={COMPONENT_CATALOG[comp.kind].category === 'boards' ? 104 : 56}
                    height={COMPONENT_CATALOG[comp.kind].category === 'boards' ? 72 : 36}
                    rx={6}
                    fill={
                      comp.kind === 'arduino_uno'
                        ? '#0b4f58'
                        : comp.kind === 'rpi_pico'
                          ? '#135536'
                          : comp.kind === 'breadboard'
                            ? '#334155'
                            : '#161e2a'
                    }
                    stroke={isSel ? '#22d3ee' : isHi ? '#34d399' : '#475569'}
                    strokeWidth={isSel ? 2.4 : 1.5}
                  />
                  {renderSchematicGlyph(comp, simResult)}
                </g>

                {/* Pins (unrotated wrapper uses getPinWorld2D delta) */}
                {spec.pins.map((pin) => {
                  const pt = getPinWorld2D(comp, pin.id);
                  const dx = pt.x - comp.x;
                  const dy = pt.y - comp.y;
                  const connected = doc.wires.some(
                    (w) =>
                      (w.from.type === 'pin' && w.from.componentId === comp.id && w.from.pinId === pin.id) ||
                      (w.to.type === 'pin' && w.to.componentId === comp.id && w.to.pinId === pin.id)
                  );
                  return (
                    <g
                      key={pin.id}
                      transform={`translate(${dx}, ${dy})`}
                      className="cursor-crosshair"
                      data-testid={`pin-${comp.id}-${pin.id}`}
                      onClick={(ev) =>
                        handlePinClick(ev, { type: 'pin', componentId: comp.id, pinId: pin.id })
                      }
                    >
                      <circle r={11} fill="transparent" />
                      <circle
                        r={4.5}
                        fill={connected ? '#22d3ee' : '#0b0f14'}
                        stroke={pin.role === 'positive' ? '#f87171' : '#94a3b8'}
                        strokeWidth={2}
                      />
                      <text
                        y={-8}
                        textAnchor="middle"
                        fontSize={9}
                        fill="#93a4b8"
                        className="font-mono-tech pointer-events-none"
                      >
                        {pin.label}
                      </text>
                    </g>
                  );
                })}

                <text
                  y={-26}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={600}
                  fill="#e6edf3"
                  className="font-mono-tech pointer-events-none"
                >
                  {comp.designator}
                </text>
                <SimReadout2D comp={comp} simResult={simResult} />
              </g>
            );
          })}
        </g>
      </svg>

      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-[var(--cv-border)] bg-[var(--cv-surface)]/90 px-2.5 py-1 text-[11px] text-[var(--cv-text-muted)]">
        {wireStart ? 'Click target terminal pin to connect wire' : '2D Schematic View · Drag background to pan · Scroll to zoom · Click pins to wire'}
      </div>
    </div>
  );
};

function renderSchematicGlyph(comp: ComponentInstance, simResult: SimulationResult | null) {
  switch (comp.kind) {
    case 'dc_voltage_source':
      return (
        <text x={0} y={4} textAnchor="middle" fontSize={11} fill="#f87171" className="font-mono-tech">
          {comp.properties.voltage ?? 5}V
        </text>
      );
    case 'resistor':
    case 'sensor_resistor':
      return (
        <text x={0} y={4} textAnchor="middle" fontSize={10} fill="#e2e8f0" className="font-mono-tech">
          {formatEng(Number(comp.properties.resistance ?? 1000), 'Ω')}
        </text>
      );
    case 'led': {
      const curr = simResult?.branchCurrents[comp.id] ?? 0;
      const lvl = simResult?.logicLevels[comp.id] ?? 0;
      const lit = (simResult && simResult.status !== 'error') && (curr > 0.0005 || lvl > 0);
      return (
        <circle cx={0} cy={0} r={8} fill={lit ? '#22d3ee' : '#334155'} stroke="#94a3b8" strokeWidth={1.5} />
      );
    }
    default:
      return (
        <text x={0} y={4} textAnchor="middle" fontSize={10} fill="#cbd5e1" className="font-mono-tech">
          {COMPONENT_CATALOG[comp.kind].shortLabel}
        </text>
      );
  }
}

const SimReadout2D: React.FC<{ comp: ComponentInstance; simResult: SimulationResult | null }> = ({
  comp,
  simResult,
}) => {
  if (!simResult || simResult.status === 'error') return null;
  let text: string | null = null;
  if (comp.kind === 'voltage_probe' || comp.kind === 'threshold_probe') {
    const nid = simResult.pinNets[`${comp.id}:in`];
    const v = nid ? simResult.nodeVoltages[nid] : undefined;
    if (v !== undefined) text = formatEng(v, 'V');
  } else if (comp.kind === 'logic_probe') {
    const l = simResult.logicLevels[comp.id];
    if (l !== undefined) text = l > 0 ? 'HIGH' : 'LOW';
  } else if (simResult.branchCurrents[comp.id] !== undefined) {
    text = formatEng(simResult.branchCurrents[comp.id], 'A');
  }
  if (!text) return null;
  return (
    <text
      y={32}
      textAnchor="middle"
      fontSize={10}
      fill="#22d3ee"
      className="font-mono-tech pointer-events-none"
    >
      {text}
    </text>
  );
};
