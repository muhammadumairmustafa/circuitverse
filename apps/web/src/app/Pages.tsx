import React, { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Copy,
  Cpu,
  Edit3,
  FolderOpen,
  Layers,
  Play,
  Plus,
  Search,
  Sliders,
  Trash2,
  Trophy,
} from 'lucide-react';
import { COMPONENT_LIST, createBlankDocument } from '../data/components';
import { CHALLENGES, PRACTICE_PROJECTS, createStarterTemplate } from '../data/curriculum';
import { CircuitWorkbench } from '../editor/CircuitWorkbench';
import { storage, type ChallengeRecord, type PracticeProgress } from '../storage/db';
import type { AppSettings, CircuitDocument, ValidationResult } from '../types/circuit';

interface SharedPageProps {
  projects: CircuitDocument[];
  practiceProgress: PracticeProgress[];
  challengeRecords: ChallengeRecord[];
  settings: AppSettings;
  onUpdateSettings: (s: AppSettings) => void;
  onRefreshData: () => Promise<void>;
}

export const HomePage: React.FC<SharedPageProps> = ({
  projects,
  practiceProgress,
  challengeRecords,
}) => {
  const navigate = useNavigate();
  const completedPractices = practiceProgress.filter((p) => p.status === 'completed').length;
  const completedChallenges = challengeRecords.filter((c) => c.status === 'completed').length;
  const nextPractice =
    PRACTICE_PROJECTS.find(
      (p) => practiceProgress.find((pr) => pr.projectId === p.id)?.status !== 'completed'
    ) ?? PRACTICE_PROJECTS[0];
  const autosave = storage.loadAutosave('playground');

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6">
      {/* Lab Desk Action Strip */}
      <section className="rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-5">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-xl font-bold tracking-tight text-[var(--cv-text)]">
              CIRCUITVERSE 3D Bench
            </h1>
            <p className="text-sm text-[var(--cv-text-muted)]">
              Build and wire real circuits, ESP32, Arduino Uno, and Raspberry Pi Pico prototypes in 3D, backed by the Rust/WebAssembly solver.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => navigate('/playground?new=1')}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--cv-accent)] px-4 py-2 text-xs font-bold text-[#081018] hover:brightness-110"
              >
                <Plus className="h-4 w-4" />
                New Circuit
              </button>
              <Link
                to="/playground"
                className="flex items-center gap-1.5 rounded-lg border border-[var(--cv-border)] bg-[var(--cv-surface-elevated)] px-4 py-2 text-xs font-semibold text-[var(--cv-text)] hover:border-[var(--cv-accent)]"
              >
                <Play className="h-3.5 w-3.5" />
                Open Playground
              </Link>
              <Link
                to={`/practice/${nextPractice.id}`}
                style={{
                  backgroundColor: 'var(--cv-success-bg)',
                  color: 'var(--cv-success-fg)',
                  borderColor: 'var(--cv-success-border)',
                }}
                className="flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold hover:brightness-105"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Continue Practice 0{nextPractice.number}
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:w-64">
            <Link
              to="/practice"
              className="rounded-lg border border-[var(--cv-border)] bg-[var(--cv-bg)] p-3 hover:border-[var(--cv-accent)]"
            >
              <div className="text-xs font-medium text-[var(--cv-text-muted)]">Practice Path</div>
              <div className="font-mono-tech mt-1 text-lg font-bold text-[var(--cv-text)]">
                {completedPractices} / 5
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--cv-border)]">
                <div
                  className="h-full bg-[var(--cv-success)]"
                  style={{ width: `${(completedPractices / 5) * 100}%` }}
                />
              </div>
            </Link>
            <Link
              to="/challenges"
              className="rounded-lg border border-[var(--cv-border)] bg-[var(--cv-bg)] p-3 hover:border-[var(--cv-accent)]"
            >
              <div className="text-xs font-medium text-[var(--cv-text-muted)]">Challenges</div>
              <div className="font-mono-tech mt-1 text-lg font-bold text-[var(--cv-text)]">
                {completedChallenges} / 10
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--cv-border)]">
                <div
                  className="h-full bg-[var(--cv-accent)]"
                  style={{ width: `${(completedChallenges / 10) * 100}%` }}
                />
              </div>
            </Link>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Circuits + Hardware Starters */}
        <section className="rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--cv-text)]">Recent Circuits</h2>
            <Link to="/projects" className="text-xs font-medium text-[var(--cv-accent-text)] hover:underline">
              View all ({projects.length})
            </Link>
          </div>

          {autosave && (
            <div className="mt-3 flex items-center justify-between rounded-lg border border-[var(--cv-accent)]/40 bg-[var(--cv-accent-dim)] px-3.5 py-2.5 text-xs">
              <div>
                <span className="font-semibold text-[var(--cv-accent-text)]">Recoverable draft:</span>{' '}
                <span className="text-[var(--cv-text)]">{autosave.doc.title}</span>
              </div>
              <Link
                to="/playground?recover=1"
                className="font-semibold text-[var(--cv-accent-text)] hover:underline"
              >
                Resume →
              </Link>
            </div>
          )}

          {projects.length === 0 ? (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {[
                {
                  id: 'arduino_blink',
                  title: 'Arduino Uno D13 Blink',
                  meta: 'UNO · 220 Ω · Green LED · V-Probe',
                  chip: 'Arduino Uno R3',
                },
                {
                  id: 'esp32_dac',
                  title: 'ESP32 DAC & Potentiometer',
                  meta: 'ESP32-WROOM · 10 kΩ Pot · Cyan LED',
                  chip: 'ESP32 DevKit v1',
                },
                {
                  id: 'pico_rgb',
                  title: 'Pi Pico Common-Cathode RGB',
                  meta: 'RP2040 · GP13/14/15 · RGB LED',
                  chip: 'Raspberry Pi Pico',
                },
                {
                  id: 'breadboard_motor',
                  title: 'Breadboard + DC Motor Bench',
                  meta: '6 V Rail · 4-Bus Breadboard · Rotor',
                  chip: 'Actuator Bench',
                },
              ].map((tpl) => (
                <Link
                  key={tpl.id}
                  to={`/playground?template=${tpl.id}`}
                  className="group rounded-lg border border-[var(--cv-border)] bg-[var(--cv-bg)] p-3 transition-colors hover:border-[var(--cv-accent)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-[var(--cv-text)] group-hover:text-[var(--cv-accent-text)]">
                      {tpl.title}
                    </span>
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--cv-accent-text)]" />
                  </div>
                  <div className="font-mono-tech mt-1 text-[11px] text-[var(--cv-text-muted)]">
                    {tpl.meta}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {projects.slice(0, 4).map((p) => (
                <Link
                  key={p.documentId}
                  to={`/playground/${p.documentId}`}
                  className="rounded-lg border border-[var(--cv-border)] bg-[var(--cv-bg)] p-3 hover:border-[var(--cv-accent)]"
                >
                  <div className="truncate text-sm font-semibold text-[var(--cv-text)]">{p.title}</div>
                  <div className="font-mono-tech mt-1 text-[11px] text-[var(--cv-text-muted)]">
                    {p.components.length} parts · {p.wires.length} wires
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Next Guided Project */}
        <section className="flex flex-col justify-between rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-5">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--cv-accent-text)]">
              <Compass className="h-3.5 w-3.5" />
              Next Guided Project
            </div>
            <h2 className="mt-2 text-base font-bold text-[var(--cv-text)]">
              Practice 0{nextPractice.number}: {nextPractice.title}
            </h2>
            <p className="mt-1.5 text-xs text-[var(--cv-text-muted)]">{nextPractice.goal}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {nextPractice.concepts.map((c) => (
                <span
                  key={c}
                  className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-0.5 text-[10px] text-[var(--cv-text-muted)]"
                >
                  {c}
                </span>
              ))}
            </div>
          </div>
          <Link
            to={`/practice/${nextPractice.id}`}
            className="mt-4 flex items-center justify-center gap-1.5 rounded-lg border border-[var(--cv-border)] bg-[var(--cv-surface-elevated)] py-2 text-xs font-semibold text-[var(--cv-text)] hover:border-[var(--cv-accent)]"
          >
            Start Guided Build
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      </div>
    </div>
  );
};

export const PlaygroundPage: React.FC<SharedPageProps> = ({
  projects,
  settings,
  onUpdateSettings,
  onRefreshData,
}) => {
  const { docId } = useParams();
  const location = useLocation();
  const initialDoc = useMemo(() => {
    const search = new URLSearchParams(location.search);
    if (docId) {
      const found = projects.find((p) => p.documentId === docId);
      if (found) return found;
    }
    const tpl = search.get('template');
    if (
      tpl === 'battery_resistor' ||
      tpl === 'divider' ||
      tpl === 'rc_transient' ||
      tpl === 'logic_and' ||
      tpl === 'arduino_blink' ||
      tpl === 'esp32_dac' ||
      tpl === 'pico_rgb' ||
      tpl === 'breadboard_motor'
    ) {
      return createStarterTemplate(tpl);
    }
    if (search.get('recover') === '1') {
      const auto = storage.loadAutosave('playground');
      if (auto) return auto.doc;
    }
    if (search.get('new') === '1') {
      return createBlankDocument('Untitled Circuit');
    }
    const auto = storage.loadAutosave('playground');
    if (auto && auto.doc.components.length > 0) return auto.doc;
    return createStarterTemplate('blank');
  }, [docId, location.search, projects]);

  return (
    <CircuitWorkbench
      initialDocument={initialDoc}
      autosaveScope="playground"
      settings={settings}
      onUpdateSettings={onUpdateSettings}
      onSavedProject={() => void onRefreshData()}
    />
  );
};

export const PracticeListPage: React.FC<SharedPageProps> = ({ practiceProgress }) => {
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--cv-text)]">Guided Practice Projects (5)</h1>
        <p className="mt-1 text-sm text-[var(--cv-text-muted)]">
          Learn voltage, current, dividers, RC transients, and Boolean logic step-by-step inside the real 3D circuit workbench.
        </p>
      </div>

      <div className="space-y-3">
        {PRACTICE_PROJECTS.map((p) => {
          const prog = practiceProgress.find((x) => x.projectId === p.id);
          const isDone = prog?.status === 'completed';
          return (
            <div
              key={p.id}
              data-testid={`practice-card-${p.id}`}
              className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tech text-xs font-semibold text-[var(--cv-accent)]">
                    PRACTICE 0{p.number}
                  </span>
                  <span className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-0.5 text-[10px] uppercase text-[var(--cv-text-muted)]">
                    {p.difficulty} · {p.estimatedMinutes} min
                  </span>
                  {isDone && (
                    <span
                      style={{ backgroundColor: 'var(--cv-success-bg)', color: 'var(--cv-success-fg)' }}
                      className="flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Completed
                    </span>
                  )}
                </div>
                <h2 className="text-base font-bold text-[var(--cv-text)]">{p.title}</h2>
                <p className="text-xs text-[var(--cv-text-muted)]">{p.goal}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {p.concepts.map((c) => (
                    <span
                      key={c}
                      className="rounded bg-[var(--cv-bg)] px-2 py-0.5 text-[10px] text-[var(--cv-text-muted)]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
              <Link
                to={`/practice/${p.id}`}
                className="shrink-0 rounded-lg bg-[var(--cv-accent)] px-4 py-2 text-center text-xs font-bold text-[#081018] hover:brightness-110"
              >
                {isDone ? 'Open Again' : 'Open Lab'}
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PracticeWorkspacePage: React.FC<SharedPageProps> = ({
  practiceProgress,
  settings,
  onUpdateSettings,
  onRefreshData,
}) => {
  const { projectId } = useParams();
  const project = PRACTICE_PROJECTS.find((p) => p.id === projectId) ?? PRACTICE_PROJECTS[0];
  const existing = practiceProgress.find((p) => p.projectId === project.id);

  const initialDoc = useMemo(() => {
    if (existing?.document) return existing.document;
    const auto = storage.loadAutosave(`practice_${project.id}`);
    if (auto) return auto.doc;
    const d = createBlankDocument(`Practice 0${project.number}: ${project.title}`);
    d.simulation.mode = project.recommendedMode;
    return d;
  }, [project.id, existing?.document]);

  const handleValidated = async (res: ValidationResult, doc: CircuitDocument) => {
    const prev = practiceProgress.find((p) => p.projectId === project.id);
    const nextStatus = res.passed
      ? 'completed'
      : prev?.status === 'completed'
        ? 'completed'
        : 'in_progress';
    await storage.savePracticeProgress({
      projectId: project.id,
      status: nextStatus,
      completedSteps: project.steps.filter((s) => s.check(doc, true)).map((s) => s.id),
      completedAt: res.passed ? new Date().toISOString() : prev?.completedAt,
      lastResult: res,
      document: doc,
    });
    await onRefreshData();
  };

  const handleReset = async () => {
    storage.clearAutosave(`practice_${project.id}`);
    const blank = createBlankDocument(`Practice 0${project.number}: ${project.title}`);
    blank.simulation.mode = project.recommendedMode;
    const prev = practiceProgress.find((p) => p.projectId === project.id);
    await storage.savePracticeProgress({
      projectId: project.id,
      status: prev?.status === 'completed' ? 'completed' : 'not_started',
      completedSteps: [],
      completedAt: prev?.completedAt,
      document: blank,
    });
    await onRefreshData();
  };

  return (
    <CircuitWorkbench
      initialDocument={initialDoc}
      autosaveScope={`practice_${project.id}`}
      settings={settings}
      onUpdateSettings={onUpdateSettings}
      practice={project}
      practiceCompleted={existing?.status === 'completed'}
      onPracticeValidated={handleValidated}
      onResetPractice={handleReset}
      onSavedProject={() => void onRefreshData()}
    />
  );
};

export const ChallengesListPage: React.FC<SharedPageProps> = ({ challengeRecords }) => {
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--cv-text)]">Engineering Challenges (10)</h1>
        <p className="mt-1 text-sm text-[var(--cv-text-muted)]">
          Every challenge validates real topology and Rust simulation metrics against explicit pass criteria.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {CHALLENGES.map((ch) => {
          const rec = challengeRecords.find((r) => r.challengeId === ch.id);
          const isDone = rec?.status === 'completed';
          return (
            <div
              key={ch.id}
              data-testid={`challenge-card-${ch.id}`}
              className="flex flex-col justify-between rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech text-xs font-semibold text-[var(--cv-accent)]">
                    CHALLENGE {String(ch.number).padStart(2, '0')}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-2 py-0.5 text-[10px] uppercase text-[var(--cv-text-muted)]">
                      {ch.difficulty} · {ch.estimatedMinutes}m
                    </span>
                    {isDone && (
                      <span
                        style={{ backgroundColor: 'var(--cv-success-bg)', color: 'var(--cv-success-fg)' }}
                        className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      >
                        <Trophy className="h-3 w-3" />
                        Completed
                      </span>
                    )}
                  </div>
                </div>
                <h2 className="mt-2 text-base font-bold text-[var(--cv-text)]">{ch.title}</h2>
                <p className="mt-1 text-xs text-[var(--cv-text-muted)]">{ch.whatItDoes}</p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[var(--cv-border)] pt-3">
                <span className="text-[11px] text-[var(--cv-text-muted)]">
                  {ch.requiredComponents.length} component types · {ch.passCriteria.length} criteria
                </span>
                <Link
                  to={`/challenges/${ch.id}`}
                  className="rounded-lg border border-[var(--cv-border)] bg-[var(--cv-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--cv-text)] hover:border-[var(--cv-accent)]"
                >
                  View Brief →
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ChallengeDetailPage: React.FC<SharedPageProps> = ({
  challengeRecords,
  settings,
  onUpdateSettings,
  onRefreshData,
}) => {
  const { challengeId } = useParams();
  const [inWorkspace, setInWorkspace] = useState(
    new URLSearchParams(window.location.search).get('build') === '1'
  );
  const challenge = CHALLENGES.find((c) => c.id === challengeId) ?? CHALLENGES[0];
  const record = challengeRecords.find((r) => r.challengeId === challenge.id);

  const initialDoc = useMemo(() => {
    if (record?.activeDocument) return record.activeDocument;
    const auto = storage.loadAutosave(`challenge_${challenge.id}`);
    if (auto) return auto.doc;
    const d = createBlankDocument(`Challenge ${String(challenge.number).padStart(2, '0')}: ${challenge.title}`);
    d.simulation.mode = challenge.recommendedMode;
    return d;
  }, [challenge.id, record?.activeDocument]);

  const handleValidated = async (res: ValidationResult, doc: CircuitDocument) => {
    const prev = challengeRecords.find((r) => r.challengeId === challenge.id);
    const passedBefore = prev?.status === 'completed';
    await storage.saveChallenge({
      challengeId: challenge.id,
      status: res.passed || passedBefore ? 'completed' : 'in_progress',
      attempts: (prev?.attempts ?? 0) + 1,
      completedAt: res.passed ? new Date().toISOString() : prev?.completedAt,
      solverVersion: res.solverVersion,
      bestResult: res.passed ? res : prev?.bestResult ?? res,
      snapshot: res.passed ? doc : prev?.snapshot,
      activeDocument: doc,
    });
    await onRefreshData();
  };

  if (inWorkspace) {
    return (
      <CircuitWorkbench
        initialDocument={initialDoc}
        autosaveScope={`challenge_${challenge.id}`}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        challenge={challenge}
        challengeCompleted={record?.status === 'completed'}
        onChallengeValidated={handleValidated}
        onResetChallenge={async () => {
          storage.clearAutosave(`challenge_${challenge.id}`);
        }}
        onSavedProject={() => void onRefreshData()}
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/challenges" className="text-xs text-[var(--cv-accent)] hover:underline">
            ← All Challenges
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-[var(--cv-text)]">
            Challenge {String(challenge.number).padStart(2, '0')}: {challenge.title}
          </h1>
        </div>
        <button
          type="button"
          data-testid="start-challenge-btn"
          onClick={() => setInWorkspace(true)}
          className="flex items-center gap-2 rounded-lg bg-[var(--cv-accent)] px-5 py-2.5 text-xs font-bold text-[#081018] hover:brightness-110"
        >
          <Play className="h-4 w-4 fill-current" />
          {record?.activeDocument ? 'Resume Building' : 'Start Building'}
        </button>
      </div>

      {record?.status === 'completed' && (
        <div
          style={{
            backgroundColor: 'var(--cv-success-bg)',
            borderColor: 'var(--cv-success-border)',
          }}
          className="rounded-xl border p-4 text-xs"
        >
          <div style={{ color: 'var(--cv-success-fg)' }} className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="h-4 w-4" />
            Completed on {record.completedAt ? new Date(record.completedAt).toLocaleString() : 'record'} · Solver {record.solverVersion}
          </div>
          <p className="mt-1 text-[var(--cv-text-muted)]">
            Your validated circuit passed {record.bestResult?.criteria.length ?? 0} deterministic checks. You can reopen the workspace anytime for a fresh attempt without losing your completion badge.
          </p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-4">
          <h2 className="text-xs font-semibold text-[var(--cv-accent-text)]">What it does</h2>
          <p className="mt-1.5 text-sm text-[var(--cv-text)]">{challenge.whatItDoes}</p>
        </div>
        <div className="rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-4">
          <h2 className="text-xs font-semibold text-[var(--cv-accent-text)]">Why it matters</h2>
          <p className="mt-1.5 text-sm text-[var(--cv-text)]">{challenge.whyItMatters}</p>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-[var(--cv-text)]">Engineering Brief</h2>
          <p className="mt-1 text-sm text-[var(--cv-text-muted)]">{challenge.buildBrief}</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold text-[var(--cv-text-muted)]">Learning objectives</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[var(--cv-text)]">
              {challenge.learningObjectives.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[var(--cv-text-muted)]">Required components</h3>
            <ul className="mt-1.5 space-y-1 text-xs text-[var(--cv-text)]">
              {challenge.requiredComponents.map((rc, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 text-[var(--cv-accent-text)]" />
                  {rc.label}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold text-[var(--cv-text-muted)]">Suggested approach</h3>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-[var(--cv-text-muted)]">
              {challenge.suggestedSteps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-[var(--cv-text-muted)]">Pass criteria ({challenge.testConditions})</h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-[var(--cv-success-fg)]">
              {challenge.passCriteria.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ProjectsPage: React.FC<SharedPageProps> = ({ projects, onRefreshData }) => {
  const navigate = useNavigate();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const handleDuplicate = async (doc: CircuitDocument) => {
    const copy: CircuitDocument = {
      ...doc,
      documentId: `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${doc.title} (Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await storage.saveProject(copy);
    await onRefreshData();
  };

  const handleDelete = async (doc: CircuitDocument) => {
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    await storage.deleteProject(doc.documentId);
    await onRefreshData();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--cv-text)]">My Saved Projects</h1>
          <p className="mt-1 text-sm text-[var(--cv-text-muted)]">
            Local-first IndexedDB circuit storage. Nothing is uploaded to external servers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/playground?new=1')}
          className="flex items-center gap-1.5 rounded-lg bg-[var(--cv-accent)] px-4 py-2 text-xs font-bold text-[#081018]"
        >
          <Plus className="h-4 w-4" />
          New Circuit
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--cv-border)] bg-[var(--cv-surface)] p-10 text-center text-sm text-[var(--cv-text-muted)]">
          No saved circuits yet. Build one in the Playground and press Save!
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map((p) => (
            <div
              key={p.documentId}
              className="flex flex-col justify-between rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-4"
            >
              <div>
                {renamingId === p.documentId ? (
                  <div className="flex gap-2">
                    <input
                      aria-label="Rename project"
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      className="flex-1 rounded border border-[var(--cv-accent)] bg-[var(--cv-bg)] px-2 py-1 text-sm text-[var(--cv-text)]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await storage.saveProject({ ...p, title: renameText || p.title });
                        setRenamingId(null);
                        await onRefreshData();
                      }}
                      className="rounded bg-[var(--cv-accent)] px-2.5 py-1 text-xs font-bold text-[#081018]"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <h2 className="text-base font-bold text-[var(--cv-text)]">{p.title}</h2>
                )}
                <div className="font-mono-tech mt-1 text-xs text-[var(--cv-text-muted)]">
                  {p.components.length} components · {p.wires.length} wires · Updated{' '}
                  {new Date(p.updatedAt).toLocaleString()}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--cv-border)] pt-3">
                <Link
                  to={`/playground/${p.documentId}`}
                  className="flex items-center gap-1 rounded bg-[var(--cv-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--cv-accent)] border border-[var(--cv-border)] hover:border-[var(--cv-accent)]"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Open
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingId(p.documentId);
                    setRenameText(p.title);
                  }}
                  className="flex items-center gap-1 rounded border border-[var(--cv-border)] px-2.5 py-1.5 text-xs text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(p)}
                  className="flex items-center gap-1 rounded border border-[var(--cv-border)] px-2.5 py-1.5 text-xs text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p)}
                  style={{ color: 'var(--cv-error-fg)', borderColor: 'var(--cv-error-border)' }}
                  className="ml-auto flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs hover:opacity-85"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const ReferencePage: React.FC = () => {
  const [query, setQuery] = useState('');
  const items = COMPONENT_LIST.filter(
    (c) =>
      !query.trim() ||
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.summary.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-[var(--cv-text)]">Component Encyclopedia</h1>
          <p className="mt-1 text-sm text-[var(--cv-text-muted)]">
            Pin definitions, SI units, documented model assumptions, and common mistakes.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--cv-text-muted)]" />
          <input
            type="search"
            aria-label="Filter component reference"
            placeholder="Filter reference…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-lg border border-[var(--cv-border)] bg-[var(--cv-surface)] py-2 pl-8 pr-3 text-xs text-[var(--cv-text)] focus:border-[var(--cv-accent)] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {items.map((c) => (
          <div key={c.kind} className="rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--cv-text)]">{c.name}</h2>
              <span
                style={{
                  backgroundColor: c.supported ? 'var(--cv-success-bg)' : 'var(--cv-warning-bg)',
                  color: c.supported ? 'var(--cv-success-fg)' : 'var(--cv-warning-fg)',
                }}
                className="font-mono-tech rounded px-2 py-0.5 text-[10px] font-semibold"
              >
                {c.supported ? `${c.prefix} · Simulated` : 'Coming later'}
              </span>
            </div>
            <p className="text-xs text-[var(--cv-text-muted)]">{c.summary}</p>
            <div className="font-mono-tech text-[11px] text-[var(--cv-accent)]">
              Terminals: {c.pins.map((p) => `${p.id} (${p.label})`).join(' · ')}
            </div>
            <div className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] p-2.5 text-[11px] text-[var(--cv-text-muted)]">
              <strong className="text-[var(--cv-text)]">Model assumptions:</strong> {c.modelAssumptions}
            </div>
            <div className="text-[11px] text-[var(--cv-text-muted)]">
              <strong className="text-[var(--cv-text)]">Watch out for:</strong> {c.commonMistakes.join(' ')}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SettingsPage: React.FC<SharedPageProps> = ({
  settings,
  onUpdateSettings,
  onRefreshData,
}) => {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-[var(--cv-text)]">
          <Sliders className="h-5 w-5 text-[var(--cv-accent)]" />
          Lab Settings & Performance Profile
        </h1>
        <p className="mt-1 text-sm text-[var(--cv-text-muted)]">
          Tune 3D graphics quality for integrated laptops, accessibility preferences, and local data.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-5 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold">Color Theme</div>
            <div className="text-xs text-[var(--cv-text-muted)]">Dark graphite instrument theme or clean daylight theme.</div>
          </div>
          <select
            aria-label="Color Theme"
            value={settings.theme}
            onChange={(e) => onUpdateSettings({ ...settings, theme: e.target.value as 'dark' | 'light' })}
            className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-3 py-1.5 text-xs"
          >
            <option value="dark">Dark Graphite</option>
            <option value="light">Light Lab</option>
          </select>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--cv-border)] pt-4">
          <div>
            <div className="font-semibold">3D Graphics Quality Mode</div>
            <div className="text-xs text-[var(--cv-text-muted)]">
              Performance mode caps DPR at 1.0 and disables animated pulses for low-end integrated GPUs.
            </div>
          </div>
          <select
            aria-label="3D Graphics Quality Mode"
            value={settings.qualityMode}
            onChange={(e) =>
              onUpdateSettings({ ...settings, qualityMode: e.target.value as AppSettings['qualityMode'] })
            }
            className="rounded border border-[var(--cv-border)] bg-[var(--cv-bg)] px-3 py-1.5 text-xs"
          >
            <option value="auto">Auto (Adaptive)</option>
            <option value="performance">Performance (Low GPU)</option>
            <option value="balanced">Balanced (Default)</option>
            <option value="quality">Quality</option>
          </select>
        </div>

        <label className="flex items-center justify-between border-t border-[var(--cv-border)] pt-4">
          <div>
            <div className="font-semibold">Reduced Effects Mode</div>
            <div className="text-xs text-[var(--cv-text-muted)]">
              Replaces animated current-flow pulses with static clarity while preserving all simulation readouts.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.reducedEffects}
            onChange={(e) => onUpdateSettings({ ...settings, reducedEffects: e.target.checked })}
          />
        </label>

        <label className="flex items-center justify-between border-t border-[var(--cv-border)] pt-4">
          <div>
            <div className="font-semibold">Reduced Motion</div>
            <div className="text-xs text-[var(--cv-text-muted)]">Disables camera damping and UI transitions.</div>
          </div>
          <input
            type="checkbox"
            checked={settings.reducedMotion}
            onChange={(e) => onUpdateSettings({ ...settings, reducedMotion: e.target.checked })}
          />
        </label>

        <label className="flex items-center justify-between border-t border-[var(--cv-border)] pt-4">
          <div>
            <div className="font-semibold">Prefer 2D Schematic View by Default</div>
            <div className="text-xs text-[var(--cv-text-muted)]">
              Opens the complementary 2D schematic view instead of 3D WebGL (useful if WebGL is disabled).
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.prefer2DFallback}
            onChange={(e) => onUpdateSettings({ ...settings, prefer2DFallback: e.target.checked })}
          />
        </label>
      </div>

      <div className="rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-5 space-y-2 text-xs text-[var(--cv-text-muted)]">
        <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--cv-text)]">
          <Layers className="h-4 w-4 text-[var(--cv-accent)]" />
          Simulation Scope & Limitations
        </div>
        <p>
          CIRCUITVERSE uses a custom Rust/WebAssembly Modified Nodal Analysis (MNA) solver for linear DC networks, Backward Euler integration for RC transients, damped Newton-Raphson for simplified Shockley diode/LED junctions, and deterministic Boolean evaluation for digital gates and sequential controllers. It is an educational simulator—not a full SPICE suite or hardware safety certification tool.
        </p>
      </div>

      <div
        style={{ backgroundColor: 'var(--cv-error-bg)', borderColor: 'var(--cv-error-border)' }}
        className="rounded-xl border p-5 flex items-center justify-between"
      >
        <div>
          <div style={{ color: 'var(--cv-error-fg)' }} className="text-sm font-bold">Reset Learning Progress</div>
          <div className="text-xs text-[var(--cv-text-muted)]">Clears Practice and Challenge completion records (keeps saved Playground projects).</div>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (window.confirm('Clear all Practice and Challenge completion records?')) {
              await storage.resetAllProgress();
              await onRefreshData();
            }
          }}
          style={{ color: 'var(--cv-error-fg)', borderColor: 'var(--cv-error-border)' }}
          className="rounded-lg border px-3 py-1.5 text-xs font-semibold hover:opacity-85"
        >
          Reset Progress
        </button>
      </div>
    </div>
  );
};
