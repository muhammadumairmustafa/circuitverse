import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  FileJson,
  FolderPlus,
  Grid,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Search,
  Square,
  Trash2,
  Undo2,
  Upload,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  COMPONENT_CATALOG,
  COMPONENT_LIST,
  createBlankDocument,
  createComponentInstance,
  formatEng,
  type ComponentCategory,
} from '../data/components';
import { createStarterTemplate, type ChallengeDefinition, type PracticeProject } from '../data/curriculum';
import type { EditorTool } from '../scene3d/CircuitScene3D';
const CircuitScene3D = lazy(() =>
  import('../scene3d/CircuitScene3D').then((m) => ({ default: m.CircuitScene3D }))
);
import { Schematic2D } from './Schematic2D';
import { Oscilloscope } from './Oscilloscope';
import { simClient } from '../workers/simClient';
import { storage } from '../storage/db';
import type {
  AppSettings,
  CameraPreset,
  CircuitDocument,
  ComponentKind,
  Netlist,
  QualityMode,
  SimulationMode,
  SimulationResult,
  ValidationResult,
  ViewMode,
  WireEndpoint,
} from '../types/circuit';

interface CircuitWorkbenchProps {
  initialDocument: CircuitDocument;
  autosaveScope: string;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  practice?: PracticeProject;
  practiceCompleted?: boolean;
  onPracticeValidated?: (res: ValidationResult, doc: CircuitDocument) => void;
  onResetPractice?: () => void;
  challenge?: ChallengeDefinition;
  challengeCompleted?: boolean;
  onChallengeValidated?: (res: ValidationResult, doc: CircuitDocument) => void;
  onResetChallenge?: () => void;
  onSavedProject?: (doc: CircuitDocument) => void;
}

const CATEGORIES: Array<{ id: ComponentCategory; label: string }> = [
  { id: 'boards', label: 'Microcontroller Boards & Breadboard' },
  { id: 'sources', label: 'Sources & Ground' },
  { id: 'passive', label: 'Passive & Switches' },
  { id: 'semiconductors', label: 'Diodes & LEDs' },
  { id: 'actuators', label: 'Motors & Buzzers' },
  { id: 'probes', label: 'Probes' },
  { id: 'digital', label: 'Digital Logic' },
  { id: 'roadmap', label: 'Roadmap (No Model)' },
];

export const CircuitWorkbench: React.FC<CircuitWorkbenchProps> = ({
  initialDocument,
  autosaveScope,
  settings,
  onUpdateSettings,
  practice,
  practiceCompleted,
  onPracticeValidated,
  onResetPractice,
  challenge,
  challengeCompleted,
  onChallengeValidated,
  onResetChallenge,
  onSavedProject,
}) => {
  const [doc, setDoc] = useState<CircuitDocument>(initialDocument);
  const [history, setHistory] = useState<CircuitDocument[]>([]);
  const [redoStack, setRedoStack] = useState<CircuitDocument[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [saveLabel, setSaveLabel] = useState<string>('Ready');

  const [tool, setTool] = useState<EditorTool>('select');
  const [viewMode, setViewMode] = useState<ViewMode>(settings.prefer2DFallback ? '2d' : '3d');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometric');
  const [cameraResetTrigger, setCameraResetTrigger] = useState(0);
  const [telemetry, setTelemetry] = useState<{ fps: number; drawCalls: number; activeQuality: string } | null>(null);

  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [showInspector, setShowInspector] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [rightTab, setRightTab] = useState<'guide' | 'inspector'>(practice || challenge ? 'guide' : 'inspector');
  const [bottomOpen, setBottomOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight >= 580 : true
  );
  const [bottomTab, setBottomTab] = useState<'diagnostics' | 'measurements' | 'oscilloscope' | 'netlist'>('measurements');

  const [simState, setSimState] = useState<'idle' | 'preparing' | 'running' | 'paused' | 'complete' | 'error'>('idle');
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [netlist, setNetlist] = useState<Netlist | null>(null);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [selectedRubric, setSelectedRubric] = useState<string>(
    challenge?.rubrics?.[0]?.id ?? 'regulated_divider'
  );
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const preDragRef = useRef<CircuitDocument | null>(null);

  // Sync when switching practice/challenge/project route
  useEffect(() => {
    setDoc(initialDocument);
    setHistory([]);
    setRedoStack([]);
    setIsDirty(false);
    setSimResult(null);
    setSimState('idle');
    setValidationResult(null);
    setSelectedComponentId(null);
    setSelectedWireId(null);
  }, [initialDocument.documentId]);

  // Guard unsaved work on browser close/refresh
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Debounced autosave
  useEffect(() => {
    if (!isDirty) return;
    const t = window.setTimeout(() => {
      storage.saveAutosave(autosaveScope, doc);
      setSaveLabel('Autosaved locally');
    }, 600);
    return () => window.clearTimeout(t);
  }, [doc, isDirty, autosaveScope]);

  const commitDoc = useCallback((updater: (prev: CircuitDocument) => CircuitDocument) => {
    setDoc((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-49), prev]);
      setRedoStack([]);
      setIsDirty(true);
      setSaveLabel('Unsaved changes');
      return { ...next, updatedAt: new Date().toISOString() };
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setDoc((cur) => {
        setRedoStack((r) => [...r, cur]);
        return previous;
      });
      setIsDirty(true);
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setDoc((cur) => {
        setHistory((h) => [...h.slice(-49), cur]);
        return next;
      });
      setIsDirty(true);
      return r.slice(0, -1);
    });
  }, []);

  const handlePlaceComponent = useCallback(
    (kind: ComponentKind) => {
      let offsetX = 0;
      let offsetY = 0;
      for (let slot = 0; slot < 32; slot++) {
        const cx = Math.round(((slot % 3) - 1) * 140);
        const cy = Math.round((Math.floor(slot / 3) - 1) * 100);
        const occupied = doc.components.some(
          (c) => Math.abs(c.x - cx) < 60 && Math.abs(c.y - cy) < 50
        );
        if (!occupied) {
          offsetX = cx;
          offsetY = cy;
          break;
        }
      }
      const comp = createComponentInstance(kind, doc.components, offsetX, offsetY);
      commitDoc((prev) => ({
        ...prev,
        components: [...prev.components, comp],
      }));
      setSelectedComponentId(comp.id);
      setSelectedWireId(null);
      if (!practice && !challenge) setRightTab('inspector');
    },
    [doc.components, commitDoc, practice, challenge]
  );

  const handleRotateSelected = useCallback(() => {
    if (!selectedComponentId) return;
    commitDoc((prev) => ({
      ...prev,
      components: prev.components.map((c) =>
        c.id === selectedComponentId ? { ...c, rotation: (c.rotation + 90) % 360 } : c
      ),
    }));
  }, [selectedComponentId, commitDoc]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedComponentId) {
      commitDoc((prev) => ({
        ...prev,
        components: prev.components.filter((c) => c.id !== selectedComponentId),
        wires: prev.wires.filter(
          (w) =>
            !(w.from.type === 'pin' && w.from.componentId === selectedComponentId) &&
            !(w.to.type === 'pin' && w.to.componentId === selectedComponentId)
        ),
      }));
      setSelectedComponentId(null);
    } else if (selectedWireId) {
      commitDoc((prev) => ({
        ...prev,
        wires: prev.wires.filter((w) => w.id !== selectedWireId),
      }));
      setSelectedWireId(null);
    }
  }, [selectedComponentId, selectedWireId, commitDoc]);

  const handleMoveComponent = useCallback((id: string, x: number, y: number) => {
    setDoc((prev) => {
      if (!preDragRef.current) preDragRef.current = prev;
      return {
        ...prev,
        components: prev.components.map((c) => (c.id === id ? { ...c, x, y } : c)),
      };
    });
  }, []);

  const handleCommitMove = useCallback(() => {
    if (preDragRef.current) {
      const snap = preDragRef.current;
      preDragRef.current = null;
      setHistory((h) => [...h.slice(-49), snap]);
      setRedoStack([]);
      setIsDirty(true);
      setSaveLabel('Unsaved changes');
    }
  }, []);

  const handleAddWire = useCallback(
    (from: WireEndpoint, to: WireEndpoint) => {
      const id = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      commitDoc((prev) => ({
        ...prev,
        wires: [...prev.wires, { id, from, to, points: [] }],
      }));
    },
    [commitDoc]
  );

  const handleSplitWireWithJunction = useCallback(
    (wireId: string, x: number, y: number) => {
      commitDoc((prev) => {
        const w = prev.wires.find((x) => x.id === wireId);
        if (!w) return prev;
        const jId = `j_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        const jEp: WireEndpoint = { type: 'junction', junctionId: jId };
        return {
          ...prev,
          junctions: [...prev.junctions, { id: jId, x, y }],
          wires: [
            ...prev.wires.filter((x) => x.id !== wireId),
            { id: `${w.id}_a`, from: w.from, to: jEp, points: [] },
            { id: `${w.id}_b`, from: jEp, to: w.to, points: [] },
          ],
        };
      });
    },
    [commitDoc]
  );

  const handleRunSimulation = useCallback(async () => {
    setSimState('preparing');
    try {
      const nl = await simClient.buildNetlist(doc);
      setNetlist(nl);
      const res = await simClient.simulate(doc);
      setSimResult(res);
      if (res.status === 'error') {
        setSimState('error');
        setBottomOpen(true);
        setBottomTab('diagnostics');
      } else {
        setSimState('running');
        if (res.waveforms.length > 0) {
          setBottomOpen(true);
          setBottomTab('oscilloscope');
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'CANCELLED') {
        setSimState('paused');
      } else {
        setSimState('error');
      }
    }
  }, [doc]);

  const handleStopSimulation = useCallback(() => {
    simClient.cancelPendingSimulation();
    setSimState('idle');
    setSimResult(null);
  }, []);

  const handlePauseSimulation = useCallback(() => {
    simClient.cancelPendingSimulation();
    setSimState((s) => (s === 'running' ? 'paused' : 'idle'));
  }, []);

  const handleSaveProject = useCallback(async () => {
    const saved = await storage.saveProject(doc);
    setDoc(saved);
    setIsDirty(false);
    setSaveLabel('Saved to Projects');
    onSavedProject?.(saved);
  }, [doc, onSavedProject]);

  const handleCheckObjective = useCallback(async () => {
    const validatorId = practice?.validatorId ?? challenge?.validatorId;
    if (!validatorId) return;
    setIsChecking(true);
    try {
      // Ensure simulation runs and populates UI alongside validation
      const sim = await simClient.simulate(doc);
      setSimResult(sim);
      setSimState(sim.status === 'error' ? 'error' : 'complete');

      const docToValidate =
        challenge?.id === 'challenge-10'
          ? {
              ...doc,
              tags: [
                ...doc.tags.filter((t) => !t.startsWith('rubric:')),
                `rubric:${selectedRubric}`,
              ],
            }
          : doc;

      const vRes = await simClient.validateObjective(
        docToValidate,
        validatorId,
        challenge?.id === 'challenge-10' ? selectedRubric : undefined
      );
      setValidationResult(vRes);
      if (practice) onPracticeValidated?.(vRes, docToValidate);
      if (challenge) onChallengeValidated?.(vRes, docToValidate);
      if (vRes.passed) {
        setIsDirty(false);
        setSaveLabel('Verified & saved');
      }
    } finally {
      setIsChecking(false);
    }
  }, [doc, practice, challenge, selectedRubric, onPracticeValidated, onChallengeValidated]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveProject();
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleRotateSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key.toLowerCase() === 'v') {
        setTool('select');
      } else if (e.key.toLowerCase() === 'w') {
        setTool('wire');
      } else if (e.key.toLowerCase() === 'j') {
        setTool('junction');
      } else if (e.key === ' ') {
        e.preventDefault();
        if (simState === 'running') handlePauseSimulation();
        else handleRunSimulation();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleSaveProject,
    handleRotateSelected,
    handleDeleteSelected,
    simState,
    handlePauseSimulation,
    handleRunSimulation,
  ]);

  // Export handlers
  const triggerDownload = (filename: string, content: BlobPart, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = async () => {
    const json = await simClient.exportJson(doc);
    triggerDownload(`${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'circuit'}.circuitverse.json`, json, 'application/json');
    setExportMsg('Exported JSON');
    setTimeout(() => setExportMsg(null), 2000);
  };

  const handleExportSvg = async () => {
    const svg = await simClient.exportSvg(doc);
    triggerDownload(`${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'circuit'}.svg`, svg, 'image/svg+xml');
    setExportMsg('Exported SVG');
    setTimeout(() => setExportMsg(null), 2000);
  };

  const handleExportPng = () => {
    const canvas = document.querySelector('[data-testid="circuit-3d-viewport"] canvas') as HTMLCanvasElement | null;
    if (!canvas) {
      setExportMsg('Switch to 3D View to export PNG snapshot');
      setTimeout(() => setExportMsg(null), 2500);
      return;
    }
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'circuit'}.png`;
    a.click();
    setExportMsg('Exported PNG');
    setTimeout(() => setExportMsg(null), 2000);
  };

  const handleImportJson = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const imported = await simClient.importJson(raw);
      commitDoc(() => imported);
      setSimResult(null);
      setSimState('idle');
      setExportMsg('Imported circuit');
    } catch (err) {
      setExportMsg(err instanceof Error ? err.message : 'Import failed');
    } finally {
      ev.target.value = '';
      setTimeout(() => setExportMsg(null), 3000);
    }
  };

  const selectedComp = useMemo(
    () => doc.components.find((c) => c.id === selectedComponentId) ?? null,
    [doc.components, selectedComponentId]
  );

  const filteredComponents = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    return COMPONENT_LIST.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.shortLabel.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
    );
  }, [paletteQuery]);

  const activePracticeStepIndex = useMemo(() => {
    if (!practice) return -1;
    const idx = practice.steps.findIndex((s) => !s.check(doc, simResult !== null));
    return idx === -1 ? practice.steps.length - 1 : idx;
  }, [practice, doc, simResult]);

  const highlightedKinds = useMemo(() => {
    if (!practice) return undefined;
    const req = practice.requiredComponents.map((r) => r.type);
    return req;
  }, [practice]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-[var(--cv-bg)] text-[var(--cv-text)]">
      {/* Top Workbench Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cv-border)] bg-[var(--cv-surface)] px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileLeftOpen((o) => !o)}
            className="flex items-center gap-1 rounded-md border border-[var(--cv-border)] bg-[var(--cv-surface-elevated)] px-2 py-1 text-xs font-medium lg:hidden"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--cv-accent)]" />
            Parts
          </button>
          <input
            aria-label="Project title"
            value={doc.title}
            onChange={(e) =>
              commitDoc((prev) => ({ ...prev, title: e.target.value }))
            }
            className="w-36 rounded border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-[var(--cv-text)] hover:border-[var(--cv-border)] focus:border-[var(--cv-accent)] focus:bg-[var(--cv-bg)] focus:outline-none sm:w-52"
          />
          <span
            data-testid="save-status"
            style={{
              backgroundColor: isDirty ? 'var(--cv-warning-bg)' : 'var(--cv-success-bg)',
              color: isDirty ? 'var(--cv-warning-fg)' : 'var(--cv-success-fg)',
            }}
            className="rounded-full px-2 py-0.5 text-[11px] font-medium"
          >
            {saveLabel}
          </span>
          <button
            type="button"
            onClick={handleSaveProject}
            title="Save circuit to My Projects (Ctrl+S)"
            className="flex items-center gap-1 rounded-md border border-[var(--cv-border)] bg-[var(--cv-surface-elevated)] px-2.5 py-1 text-xs font-medium hover:border-[var(--cv-accent)]"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>

          {!practice && !challenge && (
            <select
              aria-label="Load starter template"
              value=""
              onChange={(e) => {
                const v = e.target.value as Parameters<typeof createStarterTemplate>[0];
                if (!v) return;
                if (isDirty && !window.confirm('Replace current unsaved circuit with a starter template?')) {
                  return;
                }
                const next = createStarterTemplate(v);
                setDoc(next);
                setHistory([]);
                setRedoStack([]);
                setIsDirty(false);
                setSimResult(null);
                setSimState('idle');
              }}
              className="rounded-md border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-1 text-xs text-[var(--cv-text-muted)]"
            >
              <option value="">Templates…</option>
              <option value="blank">Blank Workbench</option>
              <option value="arduino_blink">Arduino Uno Blink + LED</option>
              <option value="esp32_dac">ESP32 DAC + Potentiometer</option>
              <option value="pico_rgb">Raspberry Pi Pico RGB Chaser</option>
              <option value="breadboard_motor">Breadboard + Motor + Buzzer</option>
              <option value="battery_resistor">5 V Battery + Resistor</option>
              <option value="divider">10 V Voltage Divider</option>
              <option value="rc_transient">RC Transient (τ = 1 s)</option>
              <option value="logic_and">AND Gate Logic Lab</option>
            </select>
          )}
        </div>

        {/* Editing + Camera Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center rounded-md border border-[var(--cv-border)] bg-[var(--cv-bg)] p-0.5">
            <button
              type="button"
              onClick={() => setTool('select')}
              title="Select & Move (V)"
              className={`rounded px-2 py-1 text-xs font-medium ${tool === 'select' ? 'bg-[var(--cv-accent)] text-[#081018]' : 'text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]'}`}
            >
              Select
            </button>
            <button
              type="button"
              onClick={() => setTool('wire')}
              title="Wire Pins (W)"
              className={`rounded px-2 py-1 text-xs font-medium ${tool === 'wire' ? 'bg-[var(--cv-accent)] text-[#081018]' : 'text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]'}`}
            >
              Wire
            </button>
            <button
              type="button"
              onClick={() => setTool('junction')}
              title="Split Wire / Add Junction (J)"
              className={`rounded px-2 py-1 text-xs font-medium ${tool === 'junction' ? 'bg-[var(--cv-accent)] text-[#081018]' : 'text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]'}`}
            >
              Junction
            </button>
          </div>

          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)] disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)] disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRotateSelected}
            disabled={!selectedComponentId}
            title="Rotate 90° (R)"
            aria-label="Rotate selected component"
            className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)] disabled:opacity-35"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDeleteSelected}
            disabled={!selectedComponentId && !selectedWireId}
            title="Delete selected (Del)"
            aria-label="Delete selected"
            className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-error)] disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              commitDoc((prev) => ({
                ...prev,
                canvas: { ...prev.canvas, snapToGrid: !prev.canvas.snapToGrid },
              }))
            }
            title="Toggle Snap to Grid"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-xs ${
              doc.canvas.snapToGrid
                ? 'border-[var(--cv-accent)]/60 bg-[var(--cv-accent-dim)] text-[var(--cv-accent)]'
                : 'border-[var(--cv-border)] text-[var(--cv-text-muted)]'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            Snap
          </button>

          {/* 3D / 2D View Switcher + Camera Presets */}
          <div className="flex items-center rounded-md border border-[var(--cv-border)] bg-[var(--cv-bg)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${viewMode === '3d' ? 'bg-[var(--cv-surface-elevated)] text-[var(--cv-accent)]' : 'text-[var(--cv-text-muted)]'}`}
            >
              <Box className="h-3.5 w-3.5" />
              3D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${viewMode === '2d' ? 'bg-[var(--cv-surface-elevated)] text-[var(--cv-accent)]' : 'text-[var(--cv-text-muted)]'}`}
            >
              <Layers className="h-3.5 w-3.5" />
              2D
            </button>
          </div>

          {viewMode === '3d' && (
            <div className="flex items-center gap-1">
              <select
                aria-label="Camera preset"
                value={cameraPreset}
                onChange={(e) => setCameraPreset(e.target.value as CameraPreset)}
                className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-1 text-xs text-[var(--cv-text)]"
              >
                <option value="isometric">3D Isometric</option>
                <option value="top">Top-Down Ortho</option>
                <option value="front">Front View</option>
                <option value="side">Side View</option>
              </select>
              <button
                type="button"
                onClick={() => setCameraResetTrigger((n) => n + 1)}
                title="Reset 3D Camera"
                className="rounded border border-[var(--cv-border)] px-2 py-1 text-xs text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
              >
                Reset Cam
              </button>
            </div>
          )}
        </div>

        {/* Simulation + Export */}
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Simulation mode"
            value={doc.simulation.mode}
            onChange={(e) =>
              commitDoc((prev) => ({
                ...prev,
                simulation: { ...prev.simulation, mode: e.target.value as SimulationMode },
              }))
            }
            className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-1 text-xs text-[var(--cv-text)]"
          >
            <option value="auto">Mode: Auto</option>
            <option value="dc">DC Operating Point</option>
            <option value="transient">Transient (RC)</option>
            <option value="logic">Digital Logic</option>
          </select>

          <button
            type="button"
            onClick={handleRunSimulation}
            data-testid="run-sim-btn"
            className="flex items-center gap-1.5 rounded-md bg-[var(--cv-accent)] px-3 py-1 text-xs font-semibold text-[#081018] hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run
          </button>
          <button
            type="button"
            onClick={handlePauseSimulation}
            disabled={simState !== 'running'}
            title="Pause Simulation"
            aria-label="Pause Simulation"
            className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)] disabled:opacity-35"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleStopSimulation}
            disabled={simState === 'idle'}
            title="Stop & Reset Simulation"
            aria-label="Stop Simulation"
            className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)] disabled:opacity-35"
          >
            <Square className="h-3.5 w-3.5" />
          </button>

          <select
            aria-label="Graphics quality mode"
            value={settings.qualityMode}
            onChange={(e) =>
              onUpdateSettings({ ...settings, qualityMode: e.target.value as QualityMode })
            }
            title="Adaptive Quality Profile"
            className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-1.5 py-1 text-[11px] text-[var(--cv-text-muted)]"
          >
            <option value="auto">Quality: Auto</option>
            <option value="performance">Perf (Low GPU)</option>
            <option value="balanced">Balanced</option>
            <option value="quality">Quality</option>
          </select>

          <div className="flex items-center gap-1 border-l border-[var(--cv-border)] pl-1.5">
            <button
              type="button"
              onClick={handleExportJson}
              title="Export JSON Document"
              className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
            >
              <FileJson className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleExportSvg}
              title="Export SVG Schematic"
              className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleExportPng}
              title="Export 3D PNG Snapshot"
              className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
            >
              <ImageIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Import JSON Circuit"
              className="rounded border border-[var(--cv-border)] p-1.5 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImportJson}
            />
          </div>
          {exportMsg && (
            <span className="text-[11px] font-medium text-[var(--cv-accent)]">{exportMsg}</span>
          )}
        </div>
      </header>

      {/* Main Editor Body */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Rail: Component Library (docked on lg+, slide-over drawer below lg) */}
        <aside
          className={`${
            mobileLeftOpen ? 'absolute inset-y-0 left-0 z-30 flex shadow-xl' : 'hidden'
          } w-60 shrink-0 flex-col border-r border-[var(--cv-border)] bg-[var(--cv-surface)] lg:static lg:flex`}
        >
          <div className="flex items-center gap-2 border-b border-[var(--cv-border)] p-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--cv-text-muted)]" />
              <input
                type="search"
                aria-label="Search components"
                placeholder="Search components…"
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                className="w-full rounded-md border border-[var(--cv-border)] bg-[var(--cv-bg)] py-1.5 pl-8 pr-2 text-xs text-[var(--cv-text)] placeholder:text-[var(--cv-text-muted)] focus:border-[var(--cv-accent)] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setMobileLeftOpen(false)}
              aria-label="Close parts drawer"
              className="rounded p-1 text-[var(--cv-text-muted)] lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-3">
            {CATEGORIES.map((cat) => {
              const items = filteredComponents.filter((c) => c.category === cat.id);
              if (items.length === 0) return null;
              return (
                <div key={cat.id}>
                  <h3 className="mb-1.5 px-1 text-xs font-semibold text-[var(--cv-text-muted)]">
                    {cat.label}
                  </h3>
                  <div className="space-y-1">
                    {items.map((spec) => (
                      <button
                        key={spec.kind}
                        type="button"
                        data-testid={`palette-${spec.kind}`}
                        onClick={() => {
                          handlePlaceComponent(spec.kind);
                          setMobileLeftOpen(false);
                        }}
                        style={
                          !spec.supported
                            ? {
                                backgroundColor: 'var(--cv-warning-bg)',
                                borderColor: 'var(--cv-warning-border)',
                                color: 'var(--cv-warning-fg)',
                              }
                            : undefined
                        }
                        className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                          spec.supported
                            ? 'border-[var(--cv-border)] bg-[var(--cv-bg)]/60 hover:border-[var(--cv-accent)] hover:bg-[var(--cv-surface-elevated)]'
                            : 'hover:brightness-105'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              spec.category === 'boards'
                                ? 'bg-cyan-400'
                                : spec.category === 'sources'
                                  ? 'bg-emerald-400'
                                  : spec.category === 'semiconductors'
                                    ? 'bg-amber-400'
                                    : spec.category === 'actuators'
                                      ? 'bg-orange-400'
                                      : spec.category === 'probes'
                                        ? 'bg-sky-400'
                                        : 'bg-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[var(--cv-text)]">{spec.name}</div>
                            <div className="font-mono-tech text-[10px] text-[var(--cv-text-muted)]">
                              {spec.supported ? `${spec.pins.length} pin${spec.pins.length > 1 ? 's' : ''}` : 'Coming later · No solver'}
                            </div>
                          </div>
                        </div>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--cv-accent)]" />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center Viewport + Bottom Collapsible Drawer */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div className="relative min-h-[180px] flex-1">
            {viewMode === '3d' ? (
              <Suspense
                fallback={
                  <div className="flex h-full w-full items-center justify-center text-xs text-[var(--cv-text-muted)]">
                    Initializing 3D workbench…
                  </div>
                }
              >
                <CircuitScene3D
                  document={doc}
                  simResult={simResult}
                  isSimRunning={simState === 'running' || simState === 'complete'}
                  tool={tool}
                  selectedComponentId={selectedComponentId}
                  selectedWireId={selectedWireId}
                  highlightedKinds={highlightedKinds}
                  qualityMode={settings.qualityMode}
                  reducedEffects={settings.reducedEffects}
                  reducedMotion={settings.reducedMotion}
                  cameraPreset={cameraPreset}
                  cameraResetTrigger={cameraResetTrigger}
                  theme={settings.theme}
                  onSelectComponent={(id) => {
                    setSelectedComponentId(id);
                    if (id) setRightTab('inspector');
                  }}
                  onSelectWire={setSelectedWireId}
                  onMoveComponent={handleMoveComponent}
                  onCommitMove={handleCommitMove}
                  onAddWire={handleAddWire}
                  onSplitWireWithJunction={handleSplitWireWithJunction}
                  onFallbackTo2D={() => setViewMode('2d')}
                  onTelemetry={setTelemetry}
                />
              </Suspense>
            ) : (
              <Schematic2D
                document={doc}
                simResult={simResult}
                tool={tool}
                selectedComponentId={selectedComponentId}
                selectedWireId={selectedWireId}
                highlightedKinds={highlightedKinds}
                onSelectComponent={(id) => {
                  setSelectedComponentId(id);
                  if (id) setRightTab('inspector');
                }}
                onSelectWire={setSelectedWireId}
                onMoveComponent={handleMoveComponent}
                onCommitMove={handleCommitMove}
                onAddWire={handleAddWire}
                onSplitWireWithJunction={handleSplitWireWithJunction}
              />
            )}

            {/* Status Pill top-left of viewport */}
            <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
              <span
                data-testid="sim-status-pill"
                title={
                  telemetry && viewMode === '3d'
                    ? `${telemetry.fps} FPS · ${telemetry.drawCalls} draws · ${telemetry.activeQuality}`
                    : undefined
                }
                className={`font-mono-tech flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm ${
                  simState === 'error'
                    ? 'border-red-500/50 bg-red-950/85 text-red-200'
                    : simState === 'running' || simState === 'complete'
                      ? 'border-emerald-500/50 bg-emerald-950/85 text-emerald-200'
                      : simState === 'preparing'
                        ? 'border-cyan-500/50 bg-cyan-950/85 text-cyan-200'
                        : 'border-[var(--cv-border)] bg-[var(--cv-surface)]/90 text-[var(--cv-text-muted)]'
                }`}
              >
                <Activity className="h-3 w-3" />
                {simState === 'preparing'
                  ? 'Solver: Running…'
                  : simState === 'idle'
                    ? 'WASM Solver · Ready'
                    : `Sim: ${simState.toUpperCase()}`}
                {simResult && ` · ${simResult.elapsedMs.toFixed(1)} ms`}
              </span>
            </div>
          </div>

          {/* Bottom Collapsible Panel: Diagnostics / Measurements / Oscilloscope / Netlist */}
          <section className="border-t border-[var(--cv-border)] bg-[var(--cv-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--cv-border)] px-3 py-1">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'measurements', label: 'Measurements' },
                    { id: 'oscilloscope', label: 'Oscilloscope' },
                    {
                      id: 'diagnostics',
                      label: `Diagnostics (${simResult?.diagnostics.length ?? 0})`,
                    },
                    { id: 'netlist', label: 'Netlist' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setBottomTab(tab.id);
                      setBottomOpen(true);
                    }}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${
                      bottomTab === tab.id && bottomOpen
                        ? 'bg-[var(--cv-surface-elevated)] text-[var(--cv-accent)]'
                        : 'text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setBottomOpen((o) => !o)}
                aria-label={bottomOpen ? 'Collapse bottom panel' : 'Expand bottom panel'}
                className="rounded p-1 text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
              >
                {bottomOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
              </button>
            </div>

            {bottomOpen && (
              <div className={`${!simResult && bottomTab === 'measurements' ? 'h-24' : 'h-48'} overflow-y-auto p-3`}>
                {bottomTab === 'diagnostics' && (
                  <div className="space-y-2" data-testid="diagnostics-panel">
                    {!simResult || simResult.diagnostics.length === 0 ? (
                      <p className="text-xs text-[var(--cv-text-muted)]">
                        {simResult
                          ? 'No solver errors or warnings. Circuit solved cleanly.'
                          : 'Run simulation to inspect Rust solver diagnostics.'}
                      </p>
                    ) : (
                      simResult.diagnostics.map((d, i) => (
                        <div
                          key={`${d.code}-${i}`}
                          className={`rounded-lg border p-2.5 text-xs ${
                            d.severity === 'error'
                              ? 'border-red-500/40 bg-red-950/30 text-red-200'
                              : d.severity === 'warning'
                                ? 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                                : 'border-cyan-500/30 bg-cyan-950/20 text-cyan-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold">
                            {d.severity === 'error' ? (
                              <XCircle className="h-4 w-4 shrink-0" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                            )}
                            <span className="font-mono-tech">{d.code}</span>
                            <span>— {d.message}</span>
                          </div>
                          {d.suggestedFix && (
                            <p className="mt-1 pl-6 text-[11px] opacity-90">
                              Fix: {d.suggestedFix}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {bottomTab === 'measurements' && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-testid="measurements-panel">
                    {!simResult || simResult.status === 'error' ? (
                      <p className="text-xs text-[var(--cv-text-muted)]">
                        {simResult?.status === 'error'
                          ? 'Simulation returned an error — check the Diagnostics tab for actionable fixes.'
                          : 'Run simulation to view calculated node voltages, branch currents, and component power.'}
                      </p>
                    ) : (
                      <>
                        <div>
                          <h4 className="mb-1.5 text-xs font-semibold text-[var(--cv-text-muted)]">
                            Node voltages
                          </h4>
                          <div className="space-y-1">
                            {Object.entries(simResult.nodeVoltages).map(([net, v]) => (
                              <div
                                key={net}
                                className="font-mono-tech flex items-center justify-between gap-3 rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2.5 py-1 text-xs"
                              >
                                <span className="truncate text-[var(--cv-text-muted)]">{net}</span>
                                <span className="shrink-0 text-[var(--cv-accent-text)]">{formatEng(v, 'V')}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div>
                          <h4 className="mb-1.5 text-xs font-semibold text-[var(--cv-text-muted)]">
                            Branch currents & power
                          </h4>
                          <div className="space-y-1">
                            {doc.components
                              .filter((c) => simResult.branchCurrents[c.id] !== undefined)
                              .map((c) => (
                                <div
                                  key={c.id}
                                  className="font-mono-tech flex items-center justify-between gap-3 rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2.5 py-1 text-xs"
                                >
                                  <span className="shrink-0">{c.designator}</span>
                                  <span className="shrink-0">
                                    {formatEng(simResult.branchCurrents[c.id], 'A')} ·{' '}
                                    {formatEng(simResult.componentPower[c.id] ?? 0, 'W')}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {bottomTab === 'oscilloscope' && <Oscilloscope simResult={simResult} />}

                {bottomTab === 'netlist' && (
                  <div className="font-mono-tech space-y-2 text-xs">
                    {!netlist ? (
                      <p className="text-[var(--cv-text-muted)]">Run simulation to inspect the generated Rust netlist.</p>
                    ) : (
                      netlist.nets.map((n) => (
                        <div key={n.id} className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] p-2">
                          <span className="font-semibold text-[var(--cv-accent)]">{n.id}</span>
                          {n.isGround && <span className="ml-2 text-emerald-400">(0 V Reference)</span>}
                          <div className="mt-1 text-[11px] text-[var(--cv-text-muted)]">
                            Pins:{' '}
                            {n.pins
                              .map((p) => {
                                const c = doc.components.find((x) => x.id === p.componentId);
                                return `${c?.designator ?? p.componentId}.${p.pinId}`;
                              })
                              .join(', ')}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Unified Right Rail: Inspector + Practice/Challenge Guide (overlay drawer below lg) */}
        {showInspector && (
          <aside
            className="absolute inset-y-0 right-0 z-30 flex w-80 max-w-[92vw] shrink-0 flex-col border-l border-[var(--cv-border)] bg-[var(--cv-surface)] shadow-xl lg:static lg:shadow-none"
            data-testid="curriculum-rail"
          >
            <div className="flex items-center justify-between border-b border-[var(--cv-border)] px-3 py-2">
              {(practice || challenge) ? (
                <div className="flex items-center gap-1 rounded-md border border-[var(--cv-border)] bg-[var(--cv-bg)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setRightTab('guide')}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${
                      rightTab === 'guide'
                        ? 'bg-[var(--cv-surface-elevated)] text-[var(--cv-accent)]'
                        : 'text-[var(--cv-text-muted)]'
                    }`}
                  >
                    {practice ? `Practice 0${practice.number}` : `Challenge ${String(challenge!.number).padStart(2, '0')}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('inspector')}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${
                      rightTab === 'inspector'
                        ? 'bg-[var(--cv-surface-elevated)] text-[var(--cv-accent)]'
                        : 'text-[var(--cv-text-muted)]'
                    }`}
                  >
                    {selectedComp ? `${selectedComp.designator} Inspector` : 'Inspector'}
                  </button>
                </div>
              ) : (
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <Wrench className="h-3.5 w-3.5 text-[var(--cv-accent)]" />
                  {selectedComp ? `${selectedComp.designator} Inspector` : 'Circuit Inspector'}
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowInspector(false)}
                className="text-xs text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
              >
                Hide
              </button>
            </div>

            {rightTab === 'inspector' || (!practice && !challenge) ? (
              <div className="flex-1 space-y-4 overflow-y-auto p-3 text-xs">
              {selectedComp ? (
                <>
                  <div>
                    <div className="text-sm font-semibold text-[var(--cv-text)]">
                      {COMPONENT_CATALOG[selectedComp.kind].name}
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--cv-text-muted)]">
                      {COMPONENT_CATALOG[selectedComp.kind].summary}
                    </p>
                  </div>

                  {/* Quick interactive toggle for switches / logic inputs */}
                  {selectedComp.kind === 'switch' && (
                    <button
                      type="button"
                      onClick={() =>
                        commitDoc((prev) => ({
                          ...prev,
                          components: prev.components.map((c) =>
                            c.id === selectedComp.id
                              ? { ...c, properties: { ...c.properties, closed: !Boolean(c.properties.closed ?? true) } }
                              : c
                          ),
                        }))
                      }
                      className="w-full rounded-md bg-[var(--cv-surface-elevated)] py-1.5 font-semibold text-[var(--cv-accent)] border border-[var(--cv-accent)]/40"
                    >
                      Toggle Switch (Currently {Boolean(selectedComp.properties.closed ?? true) ? 'CLOSED' : 'OPEN'})
                    </button>
                  )}

                  {selectedComp.kind === 'logic_input' && (
                    <button
                      type="button"
                      onClick={() =>
                        commitDoc((prev) => ({
                          ...prev,
                          components: prev.components.map((c) =>
                            c.id === selectedComp.id
                              ? {
                                  ...c,
                                  properties: {
                                    ...c.properties,
                                    state: Number(c.properties.state ?? 0) >= 0.5 ? 0 : 1,
                                  },
                                }
                              : c
                          ),
                        }))
                      }
                      className="w-full rounded-md bg-[var(--cv-surface-elevated)] py-1.5 font-semibold text-[var(--cv-accent)] border border-[var(--cv-accent)]/40"
                    >
                      Toggle Input State (Currently {Number(selectedComp.properties.state ?? 0) >= 0.5 ? '1 HIGH' : '0 LOW'})
                    </button>
                  )}

                  {COMPONENT_CATALOG[selectedComp.kind].propSchema.map((field) => {
                    const rawVal = selectedComp.properties[field.key];
                    return (
                      <div key={field.key} className="space-y-1">
                        <label className="block text-[11px] font-medium text-[var(--cv-text-muted)]">
                          {field.label} {field.unit ? `(${field.unit})` : ''}
                        </label>
                        {field.type === 'number' && (
                          <input
                            type="number"
                            value={Number(rawVal ?? 0)}
                            min={field.min}
                            max={field.max}
                            step={field.step ?? 'any'}
                            onChange={(e) => {
                              const num = Number(e.target.value);
                              commitDoc((prev) => ({
                                ...prev,
                                components: prev.components.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, properties: { ...c.properties, [field.key]: num } }
                                    : c
                                ),
                              }));
                            }}
                            className="font-mono-tech w-full rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2.5 py-1.5 text-xs text-[var(--cv-text)] focus:border-[var(--cv-accent)] focus:outline-none"
                          />
                        )}
                        {field.type === 'boolean' && (
                          <input
                            type="checkbox"
                            checked={Boolean(rawVal)}
                            onChange={(e) =>
                              commitDoc((prev) => ({
                                ...prev,
                                components: prev.components.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, properties: { ...c.properties, [field.key]: e.target.checked } }
                                    : c
                                ),
                              }))
                            }
                          />
                        )}
                        {field.type === 'select' && (
                          <select
                            value={String(rawVal ?? '')}
                            onChange={(e) => {
                              const val =
                                field.key === 'state' ? Number(e.target.value) : e.target.value;
                              commitDoc((prev) => ({
                                ...prev,
                                components: prev.components.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, properties: { ...c.properties, [field.key]: val } }
                                    : c
                                ),
                              }));
                            }}
                            className="w-full rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-1.5 text-xs text-[var(--cv-text)]"
                          >
                            {field.options?.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        )}
                        {field.type === 'text' && (
                          <input
                            type="text"
                            value={String(rawVal ?? '')}
                            onChange={(e) =>
                              commitDoc((prev) => ({
                                ...prev,
                                components: prev.components.map((c) =>
                                  c.id === selectedComp.id
                                    ? { ...c, properties: { ...c.properties, [field.key]: e.target.value } }
                                    : c
                                ),
                              }))
                            }
                            className="font-mono-tech w-full rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2.5 py-1.5 text-xs text-[var(--cv-text)]"
                          />
                        )}
                        {field.help && <p className="text-[10px] text-[var(--cv-text-muted)]">{field.help}</p>}
                      </div>
                    );
                  })}

                  <div className="rounded-lg border border-[var(--cv-border)] bg-[var(--cv-bg)] p-2.5">
                    <div className="text-xs font-semibold text-[var(--cv-text-muted)]">
                      Model assumptions
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--cv-text-muted)]">
                      {COMPONENT_CATALOG[selectedComp.kind].modelAssumptions}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleRotateSelected}
                      className="flex-1 rounded border border-[var(--cv-border)] py-1.5 text-xs hover:border-[var(--cv-accent)]"
                    >
                      Rotate ({selectedComp.rotation}°)
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      style={{ color: 'var(--cv-error-fg)', borderColor: 'var(--cv-error-border)' }}
                      className="flex-1 rounded border py-1.5 text-xs hover:opacity-85"
                    >
                      Delete
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-lg border border-[var(--cv-border)] bg-[var(--cv-bg)] p-2.5 space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--cv-text)]">Circuit summary</div>
                    <div className="font-mono-tech grid grid-cols-2 gap-1.5 text-[11px] text-[var(--cv-text-muted)]">
                      <span>Parts: {doc.components.length}</span>
                      <span>Wires: {doc.wires.length}</span>
                      <span>Boards: {doc.components.filter((c) => COMPONENT_CATALOG[c.kind].category === 'boards').length}</span>
                      <span>Nets: {netlist?.nets.length ?? 0}</span>
                    </div>
                    <p className="text-[10px] text-[var(--cv-text-muted)]">
                      Select any component in 3D or 2D to inspect pins, resistance, firmware, or voltage.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[var(--cv-text-muted)]">
                      Transient & logic timing
                    </div>
                    <label className="block text-[11px] text-[var(--cv-text-muted)]">
                      Duration (s)
                      <input
                        type="number"
                        min={0.05}
                        max={60}
                        step={0.5}
                        value={doc.simulation.durationS}
                        onChange={(e) =>
                          commitDoc((prev) => ({
                            ...prev,
                            simulation: { ...prev.simulation, durationS: Number(e.target.value) },
                          }))
                        }
                        className="font-mono-tech mt-1 w-full rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-1 text-xs text-[var(--cv-text)]"
                      />
                    </label>
                    <label className="block text-[11px] text-[var(--cv-text-muted)]">
                      Timestep (s)
                      <input
                        type="number"
                        min={0.001}
                        max={1}
                        step={0.005}
                        value={doc.simulation.timestepS}
                        onChange={(e) =>
                          commitDoc((prev) => ({
                            ...prev,
                            simulation: { ...prev.simulation, timestepS: Number(e.target.value) },
                          }))
                        }
                        className="font-mono-tech mt-1 w-full rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-1 text-xs text-[var(--cv-text)]"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[var(--cv-text-muted)]">
                      Design notes
                    </label>
                    <textarea
                      rows={4}
                      placeholder="Document your target values, resistor math, or observations…"
                      value={doc.notes}
                      onChange={(e) =>
                        commitDoc((prev) => ({ ...prev, notes: e.target.value }))
                      }
                      className="w-full rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] p-2 text-xs text-[var(--cv-text)] focus:border-[var(--cv-accent)] focus:outline-none"
                    />
                  </div>
                </>
              )}
            </div>
            ) : (
            <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
              <div className="rounded-lg border border-[var(--cv-border)] bg-[var(--cv-bg)] p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--cv-text)]">
                    {practice?.title ?? challenge?.title}
                  </span>
                  {(practiceCompleted || challengeCompleted) && (
                    <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Completed
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[var(--cv-text-muted)]">
                  {practice?.goal ?? challenge?.buildBrief}
                </p>
              </div>
              {practice && (
                <div className="space-y-2">
                  {practice.steps.map((step, idx) => {
                    const done = step.check(doc, simResult !== null);
                    const isCurrent = idx === activePracticeStepIndex;
                    return (
                      <div
                        key={step.id}
                        className={`rounded-lg border p-2.5 ${
                          done
                            ? 'border-emerald-500/40 bg-emerald-950/20'
                            : isCurrent
                              ? 'border-[var(--cv-accent)] bg-[var(--cv-surface-elevated)]'
                              : 'border-[var(--cv-border)] bg-[var(--cv-bg)]/50'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <span
                            className={`font-mono-tech mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                              done
                                ? 'bg-emerald-500 text-[#081018]'
                                : 'border border-[var(--cv-border-strong)] text-[var(--cv-text-muted)]'
                            }`}
                          >
                            {done ? '✓' : idx + 1}
                          </span>
                          <div>
                            <div className="font-semibold text-[var(--cv-text)]">{step.title}</div>
                            <p className="mt-0.5 text-[11px] text-[var(--cv-text-muted)]">
                              {step.instruction}
                            </p>
                            <p className="mt-1 text-[11px] text-cyan-300/90">
                              Why: {step.explanation}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {challenge && (
                <>
                  <div>
                    <div className="font-semibold text-[var(--cv-text)]">Required Components</div>
                    <ul className="mt-1 space-y-1 text-[11px] text-[var(--cv-text-muted)]">
                      {challenge.requiredComponents.map((rc, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <Cpu className="h-3 w-3 text-[var(--cv-accent)]" />
                          <span>{rc.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {challenge.rubrics && (
                    <div className="space-y-1.5">
                      <label className="block font-semibold text-[var(--cv-text)]">
                        Choose Engineering Rubric
                      </label>
                      <select
                        value={selectedRubric}
                        onChange={(e) => setSelectedRubric(e.target.value)}
                        className="w-full rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-1.5 text-xs text-[var(--cv-text)]"
                      >
                        {challenge.rubrics.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-[var(--cv-text-muted)]">
                        {challenge.rubrics.find((r) => r.id === selectedRubric)?.description}
                      </p>
                    </div>
                  )}

                  <div>
                    <div className="font-semibold text-[var(--cv-text)]">Pass Criteria</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-[var(--cv-text-muted)]">
                      {challenge.passCriteria.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                </>
              )}

              <div>
                <button
                  type="button"
                  onClick={() => setShowHints((s) => !s)}
                  className="flex items-center gap-1 text-[11px] font-medium text-[var(--cv-accent)] hover:underline"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  {showHints ? 'Hide hints' : 'Show hints'}
                </button>
                {showHints && (
                  <div className="mt-2 space-y-1 rounded-lg border border-[var(--cv-border)] bg-[var(--cv-bg)] p-2.5 text-[11px] text-[var(--cv-text-muted)]">
                    {(practice
                      ? practice.steps.map((s) => s.hint)
                      : challenge?.hints ?? []
                    ).map((h, i) => (
                      <p key={i}>• {h}</p>
                    ))}
                  </div>
                )}
              </div>
            </div>
            )}

            {(practice || challenge) && (
              <div className="space-y-2 border-t border-[var(--cv-border)] p-3 text-xs">
                {(practiceCompleted || challengeCompleted) && rightTab === 'inspector' && (
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Completed
                  </div>
                )}
                {validationResult && (
                  <div
                    data-testid="validation-result"
                    className={`max-h-40 overflow-y-auto rounded-lg border p-2.5 ${
                      validationResult.passed
                        ? 'border-emerald-500/50 bg-emerald-950/30'
                        : 'border-amber-500/40 bg-amber-950/20'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      {validationResult.passed ? (
                        <>
                          <BadgeCheck style={{ color: 'var(--cv-success-fg)' }} className="h-4 w-4" />
                          <span style={{ color: 'var(--cv-success-fg)' }}>Circuit verified</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle style={{ color: 'var(--cv-warning-fg)' }} className="h-4 w-4" />
                          <span style={{ color: 'var(--cv-warning-fg)' }}>Not passed yet</span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--cv-text)]">{validationResult.summary}</p>
                    <div className="mt-2 space-y-1">
                      {validationResult.criteria.map((c) => (
                        <div key={c.id} className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)]/80 p-1.5 text-[10px]">
                          <div className="flex items-center justify-between font-medium">
                            <span>{c.label}</span>
                            <span className={c.passed ? 'text-emerald-400' : 'text-red-400'}>
                              {c.passed ? 'PASS' : 'FAIL'}
                            </span>
                          </div>
                          {c.actual && (
                            <div className="font-mono-tech mt-0.5 text-[10px] text-[var(--cv-text-muted)]">
                              Actual: {c.actual} {c.expected ? `· Expected: ${c.expected}` : ''}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  data-testid="check-circuit-btn"
                  onClick={handleCheckObjective}
                  disabled={isChecking}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-[#05120d] hover:brightness-110 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {isChecking ? 'Verifying in Rust WASM…' : 'Check my circuit'}
                </button>
                {(onResetPractice || onResetChallenge) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Reset your current workspace attempt to blank?')) {
                        const blank = createBlankDocument(practice?.title ?? challenge?.title ?? 'Untitled');
                        setDoc(blank);
                        setSimResult(null);
                        setValidationResult(null);
                        setSimState('idle');
                        onResetPractice?.();
                        onResetChallenge?.();
                      }
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--cv-border)] py-1.5 text-xs text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    Reset Attempt
                  </button>
                )}
              </div>
            )}
          </aside>
        )}

        {!showInspector && (
          <button
            type="button"
            onClick={() => setShowInspector(true)}
            className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-md border border-[var(--cv-border)] bg-[var(--cv-surface)]/95 px-2.5 py-1 text-xs font-medium text-[var(--cv-text)] shadow-sm hover:border-[var(--cv-accent)]"
          >
            <Wrench className="h-3.5 w-3.5 text-[var(--cv-accent)]" />
            {practice || challenge ? 'Guide / Inspector' : 'Inspector'}
          </button>
        )}
      </div>
    </div>
  );
};
