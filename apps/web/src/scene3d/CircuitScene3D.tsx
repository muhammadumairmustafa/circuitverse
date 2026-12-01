import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { COMPONENT_CATALOG, formatEng, getPinWorld2D, rotateOffset } from '../data/components';
import type {
  CameraPreset,
  CircuitDocument,
  ComponentInstance,
  QualityMode,
  SimulationResult,
  WireEndpoint,
} from '../types/circuit';

const WORLD_SCALE = 0.025; // 20px grid = 0.5 world units

export type EditorTool = 'select' | 'wire' | 'junction';

interface CircuitScene3DProps {
  document: CircuitDocument;
  simResult: SimulationResult | null;
  isSimRunning: boolean;
  tool: EditorTool;
  selectedComponentId: string | null;
  selectedWireId: string | null;
  highlightedKinds?: string[];
  qualityMode: QualityMode;
  reducedEffects: boolean;
  reducedMotion: boolean;
  cameraPreset: CameraPreset;
  cameraResetTrigger: number;
  theme: 'dark' | 'light';
  onSelectComponent: (id: string | null) => void;
  onSelectWire: (id: string | null) => void;
  onMoveComponent: (id: string, x: number, y: number) => void;
  onCommitMove: () => void;
  onAddWire: (from: WireEndpoint, to: WireEndpoint) => void;
  onSplitWireWithJunction: (wireId: string, x: number, y: number) => void;
  onFallbackTo2D: () => void;
  onTelemetry?: (info: { fps: number; drawCalls: number; activeQuality: string }) => void;
}

interface OverlayLabel {
  id: string;
  left: number;
  top: number;
  designator: string;
  subLabel: string;
  simBadge?: string;
  simTone?: 'ok' | 'warn' | 'err' | 'high' | 'low';
  selected: boolean;
}

const EIA_COLORS = [
  '#111827', // 0 black
  '#78350f', // 1 brown
  '#dc2626', // 2 red
  '#ea580c', // 3 orange
  '#eab308', // 4 yellow
  '#16a34a', // 5 green
  '#2563eb', // 6 blue
  '#9333ea', // 7 violet
  '#6b7280', // 8 grey
  '#f8fafc', // 9 white
];

function resistorBandColors(ohms: number): [string, string, string] {
  if (!Number.isFinite(ohms) || ohms <= 0) return [EIA_COLORS[1], EIA_COLORS[0], EIA_COLORS[2]];
  let val = ohms;
  let mult = 0;
  while (val >= 100) {
    val /= 10;
    mult++;
  }
  while (val < 10 && mult > -2) {
    val *= 10;
    mult--;
  }
  const rounded = Math.round(val);
  const d1 = Math.min(9, Math.max(0, Math.floor(rounded / 10)));
  const d2 = Math.min(9, Math.max(0, rounded % 10));
  const mColor = mult >= 0 && mult <= 9 ? EIA_COLORS[mult] : '#d97706';
  return [EIA_COLORS[d1], EIA_COLORS[d2], mColor];
}

function to3D(x: number, y: number, h = 0): THREE.Vector3 {
  return new THREE.Vector3(x * WORLD_SCALE, h, y * WORLD_SCALE);
}

function to2D(vec: THREE.Vector3): { x: number; y: number } {
  return { x: vec.x / WORLD_SCALE, y: vec.z / WORLD_SCALE };
}

function snapCoord(val: number, gridSize: number, enabled: boolean): number {
  if (!enabled) return Math.round(val);
  return Math.round(val / gridSize) * gridSize;
}

function endpointTo3D(doc: CircuitDocument, ep: WireEndpoint, h = 0.14): THREE.Vector3 | null {
  if (ep.type === 'pin') {
    const comp = doc.components.find((c) => c.id === ep.componentId);
    if (!comp) return null;
    const p = getPinWorld2D(comp, ep.pinId);
    return to3D(p.x, p.y, h);
  }
  const j = doc.junctions.find((x) => x.id === ep.junctionId);
  if (!j) return null;
  return to3D(j.x, j.y, h);
}

export const CircuitScene3D: React.FC<CircuitScene3DProps> = ({
  document: doc,
  simResult,
  isSimRunning,
  tool,
  selectedComponentId,
  selectedWireId,
  highlightedKinds,
  qualityMode,
  reducedEffects,
  reducedMotion,
  cameraPreset,
  cameraResetTrigger,
  theme,
  onSelectComponent,
  onSelectWire,
  onMoveComponent,
  onCommitMove,
  onAddWire,
  onSplitWireWithJunction,
  onFallbackTo2D,
  onTelemetry,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [wireStart, setWireStart] = useState<WireEndpoint | null>(null);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);
  const [overlayLabels, setOverlayLabels] = useState<OverlayLabel[]>([]);

  const stateRef = useRef({
    doc,
    simResult,
    isSimRunning,
    tool,
    selectedComponentId,
    selectedWireId,
    wireStart,
    qualityMode,
    reducedEffects,
    reducedMotion,
    onSelectComponent,
    onSelectWire,
    onMoveComponent,
    onCommitMove,
    onAddWire,
    onSplitWireWithJunction,
    onTelemetry,
  });
  stateRef.current = {
    doc,
    simResult,
    isSimRunning,
    tool,
    selectedComponentId,
    selectedWireId,
    wireStart,
    qualityMode,
    reducedEffects,
    reducedMotion,
    onSelectComponent,
    onSelectWire,
    onMoveComponent,
    onCommitMove,
    onAddWire,
    onSplitWireWithJunction,
    onTelemetry,
  };

  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    perspCam: THREE.PerspectiveCamera;
    orthoCam: THREE.OrthographicCamera;
    activeCam: THREE.Camera;
    controls: OrbitControls;
    circuitGroup: THREE.Group;
    wireGroup: THREE.Group;
    flowGroup: THREE.Group;
    previewLine: THREE.Line;
    boardMesh: THREE.Mesh;
    rimMesh: THREE.Mesh;
    gridHelper: THREE.GridHelper;
    pegs: THREE.InstancedMesh;
    dirLight: THREE.DirectionalLight;
    sharedGeom: Map<string, THREE.BufferGeometry>;
    sharedMat: Map<string, THREE.Material>;
    flowBeads: Array<{ mesh: THREE.Mesh; a: THREE.Vector3; mid: THREE.Vector3; b: THREE.Vector3; speed: number; phase: number }>;
    spinningRotors: Array<{ mesh: THREE.Object3D; omega: number }>;
    pulsingRings: Array<{ mesh: THREE.Mesh; phase: number }>;
    draggingCompId: string | null;
    dragOffset: THREE.Vector3;
    dirtyOverlay: boolean;
    effectiveQuality: 'performance' | 'balanced' | 'quality';
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'default',
        preserveDrawingBuffer: true,
      });
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : 'WebGL context could not be created on this browser.'
      );
      return;
    }

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 200);

    const initialEff = qualityMode === 'auto' ? 'quality' : qualityMode;
    const maxDpr = initialEff === 'performance' ? 1 : initialEff === 'balanced' ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = initialEff !== 'performance';
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initBg = theme === 'light' ? '#e5ecf4' : '#090d13';
    scene.background = new THREE.Color(initBg);
    scene.fog = new THREE.Fog(initBg, 19, 44);

    const perspCam = new THREE.PerspectiveCamera(42, width / height, 0.1, 200);
    perspCam.position.set(8.5, 9.2, 10.2);

    const aspect = width / height;
    const frustum = 9;
    const orthoCam = new THREE.OrthographicCamera(
      -frustum * aspect,
      frustum * aspect,
      frustum,
      -frustum,
      0.1,
      200
    );
    orthoCam.position.set(0, 18, 0.001);
    orthoCam.lookAt(0, 0, 0);

    const activeCam: THREE.Camera = perspCam;
    const controls = new OrbitControls(activeCam, renderer.domElement);
    controls.enableDamping = !reducedMotion;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 2.8;
    controls.maxDistance = 40;
    controls.target.set(0, 0, 0);

    // 3-point studio engineering lighting
    const hemi = new THREE.HemisphereLight('#f1f5f9', '#1e293b', 0.95);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight('#fffbeb', 1.35);
    dirLight.position.set(9, 15, 7);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 35;
    dirLight.shadow.camera.left = -14;
    dirLight.shadow.camera.right = 14;
    dirLight.shadow.camera.top = 12;
    dirLight.shadow.camera.bottom = -12;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.45);
    rimLight.position.set(-10, 8, -9);
    scene.add(rimLight);

    // Anti-static ESD bench mat + brushed aluminum rim
    const boardGeom = new THREE.BoxGeometry(34, 0.18, 24);
    const boardMat = new THREE.MeshStandardMaterial({
      color: theme === 'light' ? '#dce5ef' : '#0f1621',
      roughness: 0.85,
      metalness: 0.08,
    });
    const boardMesh = new THREE.Mesh(boardGeom, boardMat);
    boardMesh.position.y = -0.1;
    boardMesh.receiveShadow = true;
    scene.add(boardMesh);

    const rimGeom = new THREE.BoxGeometry(34.4, 0.14, 24.4);
    const rimMat = new THREE.MeshStandardMaterial({
      color: theme === 'light' ? '#94a3b8' : '#263244',
      roughness: 0.35,
      metalness: 0.72,
    });
    const rimMesh = new THREE.Mesh(rimGeom, rimMat);
    rimMesh.position.y = -0.12;
    scene.add(rimMesh);

    let gridHelper = new THREE.GridHelper(
      34,
      68,
      theme === 'light' ? '#94a3b8' : '#263549',
      theme === 'light' ? '#cbd5e1' : '#16202e'
    );
    gridHelper.position.y = 0.002;
    scene.add(gridHelper);

    const pegGeom = new THREE.CylinderGeometry(0.028, 0.028, 0.015, 6);
    const pegMat = new THREE.MeshBasicMaterial({
      color: theme === 'light' ? '#94a3b8' : '#2c3d55',
    });
    const cols = 25;
    const rows = 17;
    const pegs = new THREE.InstancedMesh(pegGeom, pegMat, cols * rows);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let ix = 0; ix < cols; ix++) {
      for (let iz = 0; iz < rows; iz++) {
        dummy.position.set((ix - 12) * 1.0, 0.005, (iz - 8) * 1.0);
        dummy.updateMatrix();
        pegs.setMatrixAt(idx++, dummy.matrix);
      }
    }
    pegs.instanceMatrix.needsUpdate = true;
    scene.add(pegs);

    const circuitGroup = new THREE.Group();
    const wireGroup = new THREE.Group();
    const flowGroup = new THREE.Group();
    scene.add(circuitGroup);
    scene.add(wireGroup);
    scene.add(flowGroup);

    const previewGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const previewMat = new THREE.LineBasicMaterial({ color: '#22d3ee' });
    const previewLine = new THREE.Line(previewGeom, previewMat);
    previewLine.visible = false;
    scene.add(previewLine);

    const sharedGeom = new Map<string, THREE.BufferGeometry>();
    const sharedMat = new Map<string, THREE.Material>();

    threeRef.current = {
      renderer,
      scene,
      perspCam,
      orthoCam,
      activeCam,
      controls,
      circuitGroup,
      wireGroup,
      flowGroup,
      previewLine,
      boardMesh,
      rimMesh,
      gridHelper,
      pegs,
      dirLight,
      sharedGeom,
      sharedMat,
      flowBeads: [],
      spinningRotors: [],
      pulsingRings: [],
      draggingCompId: null,
      dragOffset: new THREE.Vector3(),
      dirtyOverlay: true,
      effectiveQuality: initialEff,
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.14);
    const hitPoint = new THREE.Vector3();

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0) return;
      const st = threeRef.current;
      if (!st) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, st.activeCam);

      const pinTargets: THREE.Object3D[] = [];
      st.circuitGroup.traverse((obj) => {
        if (obj.userData?.kind === 'pin') pinTargets.push(obj);
      });
      const pinHits = raycaster.intersectObjects(pinTargets, false);
      if (pinHits.length > 0) {
        const ud = pinHits[0].object.userData;
        const ep: WireEndpoint = { type: 'pin', componentId: ud.componentId, pinId: ud.pinId };
        if (!stateRef.current.wireStart) {
          setWireStart(ep);
          setHoverInfo(`Wiring from ${ud.componentDesignator}.${ud.pinLabel} — click target pin`);
        } else {
          const start = stateRef.current.wireStart;
          if (
            !(start.type === 'pin' && start.componentId === ep.componentId && start.pinId === ep.pinId)
          ) {
            stateRef.current.onAddWire(start, ep);
          }
          setWireStart(null);
          st.previewLine.visible = false;
          setHoverInfo(null);
        }
        return;
      }

      const juncTargets: THREE.Object3D[] = [];
      st.circuitGroup.traverse((obj) => {
        if (obj.userData?.kind === 'junction') juncTargets.push(obj);
      });
      const juncHits = raycaster.intersectObjects(juncTargets, false);
      if (juncHits.length > 0) {
        const jId = juncHits[0].object.userData.junctionId as string;
        const ep: WireEndpoint = { type: 'junction', junctionId: jId };
        if (!stateRef.current.wireStart) {
          setWireStart(ep);
          setHoverInfo('Wiring from Junction — click destination pin');
        } else {
          stateRef.current.onAddWire(stateRef.current.wireStart, ep);
          setWireStart(null);
          st.previewLine.visible = false;
          setHoverInfo(null);
        }
        return;
      }

      const wireHits = raycaster.intersectObjects(st.wireGroup.children, true);
      if (wireHits.length > 0) {
        const wireId = wireHits[0].object.userData?.wireId as string | undefined;
        if (wireId) {
          if (stateRef.current.tool === 'junction' || ev.shiftKey) {
            const p = to2D(wireHits[0].point);
            const gs = stateRef.current.doc.canvas.gridSize;
            const snap = stateRef.current.doc.canvas.snapToGrid;
            stateRef.current.onSplitWireWithJunction(
              wireId,
              snapCoord(p.x, gs, snap),
              snapCoord(p.y, gs, snap)
            );
            return;
          }
          stateRef.current.onSelectWire(wireId);
          stateRef.current.onSelectComponent(null);
          return;
        }
      }

      const compHits = raycaster.intersectObjects(st.circuitGroup.children, true);
      const compHit = compHits.find((h) => h.object.userData?.componentId);
      if (compHit) {
        const cid = compHit.object.userData.componentId as string;
        stateRef.current.onSelectComponent(cid);
        stateRef.current.onSelectWire(null);
        if (stateRef.current.tool === 'select' && raycaster.ray.intersectPlane(plane, hitPoint)) {
          const comp = stateRef.current.doc.components.find((c) => c.id === cid);
          if (comp) {
            st.draggingCompId = cid;
            st.dragOffset.copy(to3D(comp.x, comp.y, 0.14)).sub(hitPoint);
            st.controls.enabled = false;
          }
        }
        return;
      }

      if (stateRef.current.wireStart) {
        setWireStart(null);
        st.previewLine.visible = false;
        setHoverInfo(null);
      } else {
        stateRef.current.onSelectComponent(null);
        stateRef.current.onSelectWire(null);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const st = threeRef.current;
      if (!st) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, st.activeCam);

      if (st.draggingCompId) {
        if (raycaster.ray.intersectPlane(plane, hitPoint)) {
          const target3 = hitPoint.clone().add(st.dragOffset);
          const p2 = to2D(target3);
          const gs = stateRef.current.doc.canvas.gridSize;
          const snap = stateRef.current.doc.canvas.snapToGrid;
          stateRef.current.onMoveComponent(
            st.draggingCompId,
            snapCoord(p2.x, gs, snap),
            snapCoord(p2.y, gs, snap)
          );
        }
        return;
      }

      if (stateRef.current.wireStart) {
        const startPos = endpointTo3D(stateRef.current.doc, stateRef.current.wireStart, 0.18);
        if (startPos && raycaster.ray.intersectPlane(plane, hitPoint)) {
          const positions = st.previewLine.geometry.attributes.position as THREE.BufferAttribute;
          positions.setXYZ(0, startPos.x, startPos.y, startPos.z);
          positions.setXYZ(1, hitPoint.x, 0.18, hitPoint.z);
          positions.needsUpdate = true;
          st.previewLine.visible = true;
        }
      }
    };

    const onPointerUp = () => {
      const st = threeRef.current;
      if (!st) return;
      if (st.draggingCompId) {
        st.draggingCompId = null;
        st.controls.enabled = true;
        stateRef.current.onCommitMove();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onControlsChange = () => {
      if (threeRef.current) threeRef.current.dirtyOverlay = true;
    };
    controls.addEventListener('change', onControlsChange);

    const ro = new ResizeObserver((entries) => {
      const st = threeRef.current;
      if (!st || !entries[0]) return;
      const w = Math.max(entries[0].contentRect.width, 160);
      const h = Math.max(entries[0].contentRect.height, 160);
      const asp = w / h;
      st.perspCam.aspect = asp;
      st.perspCam.updateProjectionMatrix();
      st.orthoCam.left = -9 * asp;
      st.orthoCam.right = 9 * asp;
      st.orthoCam.top = 9;
      st.orthoCam.bottom = -9;
      st.orthoCam.updateProjectionMatrix();
      st.renderer.setSize(w, h);
      st.dirtyOverlay = true;
    });
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let lastTelemetry = performance.now();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (typeof document !== 'undefined' && document.hidden) return;
      const st = threeRef.current;
      if (!st) return;

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      st.controls.update();

      const animateFlow =
        stateRef.current.isSimRunning &&
        !stateRef.current.reducedEffects &&
        !stateRef.current.reducedMotion;

      for (const bead of st.flowBeads) {
        bead.mesh.visible = animateFlow;
        if (animateFlow) {
          bead.phase = (bead.phase + dt * bead.speed) % 1;
          if (bead.phase < 0) bead.phase += 1;
          // Interpolate along 2-segment orthogonal wire a -> mid -> b
          if (bead.phase < 0.5) {
            bead.mesh.position.lerpVectors(bead.a, bead.mid, bead.phase * 2);
          } else {
            bead.mesh.position.lerpVectors(bead.mid, bead.b, (bead.phase - 0.5) * 2);
          }
        }
      }

      if (animateFlow) {
        for (const r of st.spinningRotors) {
          r.mesh.rotation.y += r.omega * dt;
        }
        for (const pr of st.pulsingRings) {
          pr.phase = (pr.phase + dt * 2.4) % 1;
          const s = 1 + pr.phase * 0.9;
          pr.mesh.scale.set(s, s, 1);
          const mat = pr.mesh.material as THREE.MeshBasicMaterial;
          mat.opacity = (1 - pr.phase) * 0.7;
        }
      }

      st.renderer.render(st.scene, st.activeCam);

      if (now - lastTelemetry > 800) {
        lastTelemetry = now;
        const fps = dt > 0 ? Math.min(120, Math.round(1 / dt)) : 60;
        stateRef.current.onTelemetry?.({
          fps,
          drawCalls: st.renderer.info.render.calls,
          activeQuality: st.effectiveQuality,
        });
      }

      if (st.dirtyOverlay) {
        st.dirtyOverlay = false;
        const w = st.renderer.domElement.clientWidth;
        const h = st.renderer.domElement.clientHeight;
        const nextLabels: OverlayLabel[] = stateRef.current.doc.components.map((comp) => {
          const yOff = COMPONENT_CATALOG[comp.kind].category === 'boards' ? 0.55 : 0.75;
          const pos = to3D(comp.x, comp.y, yOff);
          pos.project(st.activeCam);
          const left = ((pos.x + 1) / 2) * w;
          const top = ((-pos.y + 1) / 2) * h;

          let subLabel = COMPONENT_CATALOG[comp.kind].shortLabel;
          if (comp.kind === 'dc_voltage_source') subLabel = `${comp.properties.voltage ?? 5} V`;
          else if (comp.kind === 'resistor' || comp.kind === 'sensor_resistor')
            subLabel = formatEng(Number(comp.properties.resistance ?? 1000), 'Ω');
          else if (comp.kind === 'potentiometer')
            subLabel = `${Math.round(Number(comp.properties.wiper_position ?? 0.5) * 100)}%`;
          else if (comp.kind === 'capacitor')
            subLabel = formatEng(Number(comp.properties.capacitance ?? 100e-6), 'F');
          else if (comp.kind === 'inductor')
            subLabel = formatEng(Number(comp.properties.inductance ?? 0.1), 'H');
          else if (comp.kind === 'clock_source')
            subLabel = `${comp.properties.frequency ?? 1} Hz`;
          else if (comp.kind === 'logic_input')
            subLabel = Number(comp.properties.state ?? 0) >= 0.5 ? 'IN = 1' : 'IN = 0';
          else if (COMPONENT_CATALOG[comp.kind].category === 'boards' && comp.kind !== 'breadboard')
            subLabel = String(comp.properties.program ?? 'firmware');

          let simBadge: string | undefined;
          let simTone: OverlayLabel['simTone'];
          const sr = stateRef.current.simResult;
          if (sr && sr.status !== 'error') {
            if (comp.kind === 'voltage_probe' || comp.kind === 'threshold_probe') {
              const nid = sr.pinNets[`${comp.id}:in`];
              const v = nid ? sr.nodeVoltages[nid] : undefined;
              if (v !== undefined) {
                if (comp.kind === 'threshold_probe') {
                  const th = Number(comp.properties.threshold_voltage ?? 2.5);
                  const hi = v >= th;
                  simBadge = `${formatEng(v, 'V')} · ${hi ? 'HIGH' : 'LOW'}`;
                  simTone = hi ? 'high' : 'low';
                } else {
                  simBadge = formatEng(v, 'V');
                  simTone = 'ok';
                }
              }
            } else if (comp.kind === 'logic_probe') {
              const lvl = sr.logicLevels[comp.id];
              if (lvl !== undefined) {
                simBadge = lvl > 0 ? 'HIGH (1)' : 'LOW (0)';
                simTone = lvl > 0 ? 'high' : 'low';
              }
            } else if (comp.kind === 'current_probe') {
              const curr = sr.branchCurrents[comp.id];
              if (curr !== undefined) {
                simBadge = formatEng(curr, 'A');
                simTone = 'ok';
              }
            } else if (comp.kind === 'led' || comp.kind === 'rgb_led') {
              const curr = sr.branchCurrents[comp.id];
              const lvl = sr.logicLevels[comp.id];
              if (curr !== undefined) {
                const ma = curr * 1000;
                simBadge = ma > 0.5 ? `LIT ${ma.toFixed(1)} mA` : 'OFF';
                simTone = ma > Number(comp.properties.max_current ?? 0.03) * 1000 ? 'warn' : ma > 0.5 ? 'ok' : 'low';
              } else if (lvl !== undefined) {
                simBadge = lvl > 0 ? 'LIT (1)' : 'OFF (0)';
                simTone = lvl > 0 ? 'ok' : 'low';
              }
            } else if (comp.kind === 'dc_motor') {
              const curr = sr.branchCurrents[comp.id] ?? 0;
              simBadge = Math.abs(curr) > 0.005 ? `SPIN ${formatEng(curr, 'A')}` : 'IDLE';
              simTone = Math.abs(curr) > 0.005 ? 'ok' : 'low';
            } else if (comp.kind === 'buzzer') {
              const nidP = sr.pinNets[`${comp.id}:pos`];
              const nidN = sr.pinNets[`${comp.id}:neg`];
              const dv = (nidP ? sr.nodeVoltages[nidP] ?? 0 : 0) - (nidN ? sr.nodeVoltages[nidN] ?? 0 : 0);
              const active = dv >= Number(comp.properties.threshold_voltage ?? 2.0);
              simBadge = active ? `ACTIVE ${dv.toFixed(1)} V` : 'QUIET';
              simTone = active ? 'high' : 'low';
            } else if (comp.kind === 'arduino_uno' || comp.kind === 'esp32_devkit' || comp.kind === 'rpi_pico') {
              const lvl = sr.logicLevels[comp.id];
              simBadge = lvl ? 'LED ON · ACTIVE' : 'RUNNING';
              simTone = lvl ? 'high' : 'ok';
            } else if (comp.kind === 'resistor' || comp.kind === 'dc_voltage_source' || comp.kind === 'inductor') {
              const curr = sr.branchCurrents[comp.id];
              if (curr !== undefined) {
                simBadge = formatEng(curr, 'A');
                simTone = 'ok';
              }
            }
          }

          return {
            id: comp.id,
            left,
            top,
            designator: comp.designator,
            subLabel,
            simBadge,
            simTone,
            selected: comp.id === stateRef.current.selectedComponentId,
          };
        });
        setOverlayLabels(nextLabels);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      sharedGeom.forEach((g) => g.dispose());
      sharedMat.forEach((m) => m.dispose());
      boardGeom.dispose();
      boardMat.dispose();
      rimGeom.dispose();
      rimMat.dispose();
      pegGeom.dispose();
      pegMat.dispose();
      previewGeom.dispose();
      previewMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      threeRef.current = null;
    };
  }, []);

  // Theme & quality sync (including light-mode grid/peg fix!)
  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;
    const isLight = theme === 'light';
    const bgHex = isLight ? '#e5ecf4' : '#090d13';
    st.scene.background = new THREE.Color(bgHex);
    st.scene.fog = new THREE.Fog(bgHex, 19, 44);
    (st.boardMesh.material as THREE.MeshStandardMaterial).color.set(isLight ? '#dce5ef' : '#0f1621');
    (st.rimMesh.material as THREE.MeshStandardMaterial).color.set(isLight ? '#94a3b8' : '#263244');
    (st.pegs.material as THREE.MeshBasicMaterial).color.set(isLight ? '#94a3b8' : '#2c3d55');

    st.scene.remove(st.gridHelper);
    st.gridHelper.dispose();
    st.gridHelper = new THREE.GridHelper(
      34,
      68,
      isLight ? '#94a3b8' : '#263549',
      isLight ? '#cbd5e1' : '#16202e'
    );
    st.gridHelper.position.y = 0.002;
    st.scene.add(st.gridHelper);

    st.controls.enableDamping = !reducedMotion;

    const eff = qualityMode === 'auto' ? 'quality' : qualityMode;
    st.effectiveQuality = eff;
    st.renderer.shadowMap.enabled = eff !== 'performance';
    st.dirLight.castShadow = eff !== 'performance';
    const maxDpr = eff === 'performance' ? 1 : eff === 'balanced' ? 1.5 : 2;
    st.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }, [theme, qualityMode, reducedMotion]);

  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;
    if (cameraPreset === 'top') {
      st.activeCam = st.orthoCam;
      st.orthoCam.position.set(0, 18, 0.001);
      st.orthoCam.lookAt(0, 0, 0);
      st.controls.object = st.orthoCam;
      st.controls.enableRotate = false;
    } else {
      st.activeCam = st.perspCam;
      st.controls.object = st.perspCam;
      st.controls.enableRotate = true;
      if (cameraPreset === 'isometric') st.perspCam.position.set(8.5, 9.2, 10.2);
      else if (cameraPreset === 'front') st.perspCam.position.set(0, 4.8, 13.5);
      else if (cameraPreset === 'side') st.perspCam.position.set(13.5, 4.8, 0);
    }
    st.controls.target.set(0, 0, 0);
    st.controls.update();
    st.dirtyOverlay = true;
  }, [cameraPreset, cameraResetTrigger]);

  // Rebuild 3D meshes when document or simulation result changes
  useEffect(() => {
    const st = threeRef.current;
    if (!st) return;

    const getGeom = (key: string, create: () => THREE.BufferGeometry) => {
      let g = st.sharedGeom.get(key);
      if (!g) {
        g = create();
        st.sharedGeom.set(key, g);
      }
      return g;
    };
    const getMat = (key: string, create: () => THREE.Material) => {
      let m = st.sharedMat.get(key);
      if (!m) {
        m = create();
        st.sharedMat.set(key, m);
      }
      return m;
    };

    st.circuitGroup.clear();
    st.wireGroup.clear();
    st.flowGroup.clear();
    st.flowBeads = [];
    st.spinningRotors = [];
    st.pulsingRings = [];

    const pinSphereGeom = getGeom('pin_sphere', () => new THREE.CylinderGeometry(0.065, 0.065, 0.14, 10));
    const pinHitGeom = getGeom('pin_hit', () => new THREE.SphereGeometry(0.24, 8, 8));
    const hitMat = getMat('hit_invis', () => new THREE.MeshBasicMaterial({ visible: false }));
    const wireMat = getMat(
      'wire_default',
      () => new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35, metalness: 0.25 })
    );
    const wireSelMat = getMat(
      'wire_selected',
      () => new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.3, metalness: 0.2 })
    );
    const juncGeom = getGeom('junction', () => new THREE.SphereGeometry(0.1, 12, 12));

    for (const comp of doc.components) {
      const grp = new THREE.Group();
      grp.position.copy(to3D(comp.x, comp.y, 0));
      grp.rotation.y = -(comp.rotation * Math.PI) / 180;

      const isSelected = comp.id === selectedComponentId;
      const isHighlighted = highlightedKinds?.includes(comp.kind) ?? false;

      const { group: bodyGroup, rotor, pulseRing } = buildComponentMesh(
        comp,
        simResult,
        getGeom,
        getMat
      );
      bodyGroup.traverse((child) => {
        child.userData.componentId = comp.id;
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      grp.add(bodyGroup);

      if (rotor) {
        const curr = simResult && simResult.status !== 'error' ? simResult.branchCurrents[comp.id] ?? 0 : 0;
        if (Math.abs(curr) > 0.002) {
          st.spinningRotors.push({ mesh: rotor, omega: Math.sign(curr) * Math.min(18, 3 + Math.abs(curr) * 28) });
        }
      }
      if (pulseRing) {
        st.pulsingRings.push({ mesh: pulseRing, phase: 0 });
      }

      if (isSelected || isHighlighted) {
        const isBoard = COMPONENT_CATALOG[comp.kind].category === 'boards';
        const rIn = isBoard ? 1.55 : 0.64;
        const rOut = isBoard ? 1.66 : 0.74;
        const ringGeom = getGeom(`sel_ring_${rIn}`, () => new THREE.RingGeometry(rIn, rOut, 32));
        const ringMat = getMat(isSelected ? 'ring_sel' : 'ring_hi', () =>
          new THREE.MeshBasicMaterial({
            color: isSelected ? '#22d3ee' : '#34d399',
            side: THREE.DoubleSide,
          })
        );
        const ring = new THREE.Mesh(ringGeom, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.015;
        grp.add(ring);
      }

      const spec = COMPONENT_CATALOG[comp.kind];
      for (const pin of spec.pins) {
        const netId = simResult?.pinNets[`${comp.id}:${pin.id}`];
        const isConnected = doc.wires.some(
          (w) =>
            (w.from.type === 'pin' && w.from.componentId === comp.id && w.from.pinId === pin.id) ||
            (w.to.type === 'pin' && w.to.componentId === comp.id && w.to.pinId === pin.id)
        );
        const pinColor =
          pin.role === 'positive'
            ? '#ef4444'
            : pin.role === 'negative' || pin.role === 'ground'
              ? '#94a3b8'
              : isConnected
                ? '#22d3ee'
                : '#eab308';

        const pMat = getMat(`pin_${pinColor}_${isConnected}`, () =>
          new THREE.MeshStandardMaterial({
            color: pinColor,
            metalness: 0.72,
            roughness: 0.25,
          })
        );
        const pMesh = new THREE.Mesh(pinSphereGeom, pMat);
        pMesh.position.set(pin.dx * WORLD_SCALE, 0.14, pin.dy * WORLD_SCALE);
        grp.add(pMesh);

        const hitMesh = new THREE.Mesh(pinHitGeom, hitMat);
        hitMesh.position.copy(pMesh.position);
        hitMesh.userData = {
          kind: 'pin',
          componentId: comp.id,
          componentDesignator: comp.designator,
          pinId: pin.id,
          pinLabel: pin.label,
          netId,
        };
        grp.add(hitMesh);
      }

      st.circuitGroup.add(grp);
    }

    for (const j of doc.junctions) {
      const jm = new THREE.Mesh(juncGeom, wireMat);
      jm.position.copy(to3D(j.x, j.y, 0.16));
      jm.userData = { kind: 'junction', junctionId: j.id };
      st.circuitGroup.add(jm);
    }

    const cylGeom = getGeom('wire_seg', () => new THREE.CylinderGeometry(0.036, 0.036, 1, 10));
    const elbowGeom = getGeom('wire_elbow', () => new THREE.SphereGeometry(0.04, 10, 10));
    const beadGeom = getGeom('flow_bead', () => new THREE.SphereGeometry(0.058, 10, 10));
    const beadMat = getMat('flow_bead_mat', () => new THREE.MeshBasicMaterial({ color: '#fde047' }));

    const addSeg = (a: THREE.Vector3, b: THREE.Vector3, wireId: string, mat: THREE.Material) => {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      if (len < 0.001) return;
      const seg = new THREE.Mesh(cylGeom, mat);
      seg.position.addVectors(a, b).multiplyScalar(0.5);
      seg.scale.set(1, len, 1);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      seg.castShadow = true;
      seg.userData = { wireId };
      st.wireGroup.add(seg);
    };

    for (const w of doc.wires) {
      const p1 = endpointTo3D(doc, w.from, 0.16);
      const p2 = endpointTo3D(doc, w.to, 0.16);
      if (!p1 || !p2) continue;

      const mid = new THREE.Vector3(p2.x, 0.16, p1.z);
      const mat = w.id === selectedWireId ? wireSelMat : wireMat;
      addSeg(p1, mid, w.id, mat);
      addSeg(mid, p2, w.id, mat);
      const elbow = new THREE.Mesh(elbowGeom, mat);
      elbow.position.copy(mid);
      elbow.userData = { wireId: w.id };
      st.wireGroup.add(elbow);

      if (simResult && simResult.status !== 'error') {
        let speed = 0;
        if (w.from.type === 'pin') {
          const i = simResult.branchCurrents[w.from.componentId];
          if (i !== undefined && Math.abs(i) > 1e-5) {
            speed = Math.sign(i) * Math.min(1.6, 0.4 + Math.log10(1 + Math.abs(i) * 1000) * 0.45);
          }
        }
        if (speed === 0 && w.to.type === 'pin') {
          const i = simResult.branchCurrents[w.to.componentId];
          if (i !== undefined && Math.abs(i) > 1e-5) {
            speed = Math.sign(i) * Math.min(1.6, 0.4 + Math.log10(1 + Math.abs(i) * 1000) * 0.45);
          }
        }
        if (speed !== 0) {
          const bead = new THREE.Mesh(beadGeom, beadMat);
          bead.visible = !reducedEffects && !reducedMotion;
          st.flowGroup.add(bead);
          st.flowBeads.push({ mesh: bead, a: p1, mid, b: p2, speed, phase: 0 });
        }
      }
    }

    st.dirtyOverlay = true;
  }, [doc, simResult, selectedComponentId, selectedWireId, highlightedKinds, reducedEffects, reducedMotion]);

  const pinLegend = useMemo(() => {
    if (!wireStart) return hoverInfo;
    return hoverInfo ?? 'Wiring active — click target terminal pin (or empty board to cancel)';
  }, [wireStart, hoverInfo]);

  if (webglError) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[var(--cv-bg)] p-6 text-center">
        <div className="max-w-md rounded-xl border border-[var(--cv-border)] bg-[var(--cv-surface)] p-6">
          <h3 className="text-base font-semibold text-[var(--cv-text)]">WebGL 3D Viewport Unavailable</h3>
          <p className="mt-2 text-sm text-[var(--cv-text-muted)]">
            {webglError} Switch to the complementary 2D Schematic view to build and simulate with Rust/WASM.
          </p>
          <button
            type="button"
            onClick={onFallbackTo2D}
            className="mt-4 rounded-lg bg-[var(--cv-accent)] px-4 py-2 text-sm font-semibold text-[#081018] hover:brightness-110"
          >
            Switch to 2D Schematic View
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden" data-testid="circuit-3d-viewport">
      <div ref={containerRef} className="h-full w-full" />

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {overlayLabels.map((lbl) => (
          <div
            key={lbl.id}
            style={{ transform: `translate(${lbl.left}px, ${lbl.top}px) translate(-50%, -100%)` }}
            className="absolute left-0 top-0 flex flex-col items-center gap-0.5"
          >
            {lbl.simBadge && (
              <span
                className={`font-mono-tech rounded px-1.5 py-0.5 text-[10px] font-semibold shadow-sm border ${
                  lbl.simTone === 'warn'
                    ? 'border-amber-400/60 bg-amber-950/90 text-amber-200'
                    : lbl.simTone === 'high'
                      ? 'border-emerald-400/60 bg-emerald-950/90 text-emerald-200'
                      : lbl.simTone === 'low'
                        ? 'border-slate-500/50 bg-slate-900/90 text-slate-300'
                        : 'border-cyan-400/50 bg-slate-950/90 text-cyan-200'
                }`}
              >
                {lbl.simBadge}
              </span>
            )}
            <div
              className={`font-mono-tech flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] border ${
                lbl.selected
                  ? 'border-[var(--cv-accent)] bg-[var(--cv-surface-elevated)] text-[var(--cv-text)]'
                  : 'border-[var(--cv-border)] bg-[var(--cv-surface)]/92 text-[var(--cv-text-muted)]'
              }`}
            >
              <span className="font-semibold text-[var(--cv-text)]">{lbl.designator}</span>
              <span>{lbl.subLabel}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--cv-border)] bg-[var(--cv-surface)]/90 px-2.5 py-1 text-[11px] text-[var(--cv-text-muted)]">
        {pinLegend ? (
          <span className="font-medium text-[var(--cv-accent-text)]">{pinLegend}</span>
        ) : (
          <span>Orbit: Drag · Pan: Right-drag · Zoom: Wheel · Wire: Click pins · Rotate: R</span>
        )}
      </div>
    </div>
  );
};

function buildComponentMesh(
  comp: ComponentInstance,
  simResult: SimulationResult | null,
  getGeom: (k: string, f: () => THREE.BufferGeometry) => THREE.BufferGeometry,
  getMat: (k: string, f: () => THREE.Material) => THREE.Material
): { group: THREE.Group; rotor?: THREE.Object3D; pulseRing?: THREE.Mesh } {
  const g = new THREE.Group();
  let rotor: THREE.Object3D | undefined;
  let pulseRing: THREE.Mesh | undefined;

  const metalMat = getMat('metal_lead', () =>
    new THREE.MeshStandardMaterial({ color: '#d1d5db', metalness: 0.85, roughness: 0.22 })
  );
  const goldMat = getMat('gold_pin', () =>
    new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.85, roughness: 0.25 })
  );
  const darkPlastic = getMat('dark_plastic', () =>
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6, metalness: 0.08 })
  );
  const leadGeom = getGeom('lead_cyl', () => new THREE.CylinderGeometry(0.028, 0.028, 1.8, 10));

  const addHorizontalLeads = () => {
    const lead = new THREE.Mesh(leadGeom, metalMat);
    lead.rotation.z = Math.PI / 2;
    lead.position.y = 0.14;
    g.add(lead);
  };

  switch (comp.kind) {
    case 'dc_voltage_source': {
      addHorizontalLeads();
      const body = new THREE.Mesh(
        getGeom('batt_body', () => new THREE.BoxGeometry(0.98, 0.58, 0.68)),
        getMat('batt_mat', () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.15 }))
      );
      body.position.y = 0.3;
      g.add(body);
      const posCap = new THREE.Mesh(
        getGeom('batt_cap', () => new THREE.BoxGeometry(0.18, 0.6, 0.7)),
        getMat('batt_pos', () => new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 }))
      );
      posCap.position.set(-0.42, 0.3, 0);
      g.add(posCap);
      const negCap = new THREE.Mesh(
        getGeom('batt_cap', () => new THREE.BoxGeometry(0.18, 0.6, 0.7)),
        getMat('batt_neg', () => new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45 }))
      );
      negCap.position.set(0.42, 0.3, 0);
      g.add(negCap);
      break;
    }
    case 'resistor':
    case 'sensor_resistor': {
      addHorizontalLeads();
      const body = new THREE.Mesh(
        getGeom('res_body', () => new THREE.CylinderGeometry(0.16, 0.16, 0.86, 16)),
        getMat(comp.kind === 'sensor_resistor' ? 'res_sens_mat' : 'res_mat', () =>
          new THREE.MeshStandardMaterial({
            color: comp.kind === 'sensor_resistor' ? '#0f766e' : '#d6b48c',
            roughness: 0.55,
          })
        )
      );
      body.rotation.z = Math.PI / 2;
      body.position.y = 0.22;
      g.add(body);
      // Real EIA color bands
      const [c1, c2, c3] = resistorBandColors(Number(comp.properties.resistance ?? 1000));
      const bandGeom = getGeom('res_band', () => new THREE.CylinderGeometry(0.165, 0.165, 0.075, 16));
      [
        { x: -0.24, c: c1 },
        { x: -0.08, c: c2 },
        { x: 0.08, c: c3 },
        { x: 0.26, c: '#d97706' },
      ].forEach(({ x, c }) => {
        const bm = new THREE.Mesh(
          bandGeom,
          getMat(`band_${c}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }))
        );
        bm.rotation.z = Math.PI / 2;
        bm.position.set(x, 0.22, 0);
        g.add(bm);
      });
      break;
    }
    case 'potentiometer': {
      const potBody = new THREE.Mesh(
        getGeom('pot_body', () => new THREE.BoxGeometry(0.75, 0.34, 0.78)),
        getMat('pot_blue', () => new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.45 }))
      );
      potBody.position.y = 0.2;
      g.add(potBody);
      const knob = new THREE.Group();
      knob.position.y = 0.42;
      const cyl = new THREE.Mesh(
        getGeom('pot_knob', () => new THREE.CylinderGeometry(0.24, 0.26, 0.24, 18)),
        getMat('pot_knob_mat', () => new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35 }))
      );
      const slot = new THREE.Mesh(
        getGeom('pot_slot', () => new THREE.BoxGeometry(0.36, 0.05, 0.06)),
        darkPlastic
      );
      slot.position.y = 0.12;
      knob.add(cyl, slot);
      const alpha = Number(comp.properties.wiper_position ?? 0.5);
      knob.rotation.y = (0.5 - alpha) * Math.PI * 1.5;
      g.add(knob);
      break;
    }
    case 'capacitor': {
      addHorizontalLeads();
      const body = new THREE.Mesh(
        getGeom('cap_body', () => new THREE.CylinderGeometry(0.25, 0.25, 0.68, 18)),
        getMat('cap_mat', () => new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.38 }))
      );
      body.position.y = 0.36;
      g.add(body);
      const topVent = new THREE.Mesh(
        getGeom('cap_top', () => new THREE.CylinderGeometry(0.23, 0.23, 0.03, 18)),
        metalMat
      );
      topVent.position.y = 0.7;
      g.add(topVent);
      break;
    }
    case 'inductor': {
      addHorizontalLeads();
      const coilGeom = getGeom('ind_coil', () => new THREE.TorusGeometry(0.18, 0.055, 10, 18));
      const copperMat = getMat('copper', () =>
        new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.82, roughness: 0.24 })
      );
      for (let i = -2; i <= 2; i++) {
        const ring = new THREE.Mesh(coilGeom, copperMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(i * 0.14, 0.24, 0);
        g.add(ring);
      }
      break;
    }
    case 'led': {
      addHorizontalLeads();
      const colorName = String(comp.properties.color ?? 'cyan');
      const baseHex =
        colorName === 'red'
          ? '#ef4444'
          : colorName === 'yellow'
            ? '#eab308'
            : colorName === 'green'
              ? '#22c55e'
              : '#22d3ee';
      let isLit = false;
      if (simResult && simResult.status !== 'error') {
        const curr = simResult.branchCurrents[comp.id];
        const lvl = simResult.logicLevels[comp.id];
        isLit = (curr !== undefined && curr > 0.0005) || (lvl !== undefined && lvl > 0);
      }
      const dome = new THREE.Mesh(
        getGeom('led_dome', () => new THREE.SphereGeometry(0.22, 18, 14)),
        getMat(`led_${baseHex}_${isLit}`, () =>
          new THREE.MeshStandardMaterial({
            color: baseHex,
            emissive: isLit ? baseHex : '#000000',
            emissiveIntensity: isLit ? 1.45 : 0,
            roughness: 0.18,
            transparent: true,
            opacity: isLit ? 0.98 : 0.62,
          })
        )
      );
      dome.position.y = 0.36;
      g.add(dome);
      const collar = new THREE.Mesh(
        getGeom('led_collar', () => new THREE.CylinderGeometry(0.24, 0.25, 0.16, 18)),
        getMat('collar_dark', () => new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 }))
      );
      collar.position.y = 0.19;
      g.add(collar);
      break;
    }
    case 'rgb_led': {
      const rI = simResult && simResult.status !== 'error' ? Math.max(0, simResult.branchCurrents[`${comp.id}:r`] ?? 0) : 0;
      const gI = simResult && simResult.status !== 'error' ? Math.max(0, simResult.branchCurrents[`${comp.id}:g`] ?? 0) : 0;
      const bI = simResult && simResult.status !== 'error' ? Math.max(0, simResult.branchCurrents[`${comp.id}:b`] ?? 0) : 0;
      const rC = Math.min(1, rI / 0.015);
      const gC = Math.min(1, gI / 0.015);
      const bC = Math.min(1, bI / 0.015);
      const anyLit = rC + gC + bC > 0.05;
      const mix = new THREE.Color(anyLit ? rC : 0.7, anyLit ? gC : 0.75, anyLit ? bC : 0.8);
      const dome = new THREE.Mesh(
        getGeom('rgb_dome', () => new THREE.SphereGeometry(0.28, 18, 14)),
        new THREE.MeshStandardMaterial({
          color: mix,
          emissive: anyLit ? mix : new THREE.Color('#000000'),
          emissiveIntensity: anyLit ? 1.4 : 0,
          roughness: 0.2,
          transparent: true,
          opacity: anyLit ? 0.95 : 0.6,
        })
      );
      dome.position.y = 0.38;
      g.add(dome);
      const base = new THREE.Mesh(
        getGeom('rgb_base', () => new THREE.CylinderGeometry(0.3, 0.32, 0.18, 18)),
        darkPlastic
      );
      base.position.y = 0.16;
      g.add(base);
      break;
    }
    case 'buzzer': {
      addHorizontalLeads();
      const cyl = new THREE.Mesh(
        getGeom('buz_body', () => new THREE.CylinderGeometry(0.36, 0.36, 0.42, 20)),
        darkPlastic
      );
      cyl.position.y = 0.25;
      g.add(cyl);
      const hole = new THREE.Mesh(
        getGeom('buz_hole', () => new THREE.CylinderGeometry(0.08, 0.08, 0.44, 14)),
        goldMat
      );
      hole.position.y = 0.255;
      g.add(hole);
      const nidP = simResult?.pinNets[`${comp.id}:pos`];
      const nidN = simResult?.pinNets[`${comp.id}:neg`];
      const dv = (nidP ? simResult?.nodeVoltages[nidP] ?? 0 : 0) - (nidN ? simResult?.nodeVoltages[nidN] ?? 0 : 0);
      if (simResult && simResult.status !== 'error' && dv >= Number(comp.properties.threshold_voltage ?? 2.0)) {
        const ring = new THREE.Mesh(
          getGeom('buz_ring', () => new THREE.RingGeometry(0.42, 0.48, 24)),
          new THREE.MeshBasicMaterial({ color: '#22d3ee', side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.48;
        g.add(ring);
        pulseRing = ring;
      }
      break;
    }
    case 'dc_motor': {
      addHorizontalLeads();
      const shell = new THREE.Mesh(
        getGeom('mot_shell', () => new THREE.CylinderGeometry(0.32, 0.32, 0.65, 20)),
        metalMat
      );
      shell.position.y = 0.35;
      g.add(shell);
      const rotorGrp = new THREE.Group();
      rotorGrp.position.y = 0.72;
      const shaft = new THREE.Mesh(
        getGeom('mot_shaft', () => new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10)),
        goldMat
      );
      const blade = new THREE.Mesh(
        getGeom('mot_blade', () => new THREE.BoxGeometry(0.75, 0.04, 0.14)),
        getMat('mot_blade_mat', () => new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.35 }))
      );
      blade.position.y = 0.08;
      rotorGrp.add(shaft, blade);
      g.add(rotorGrp);
      rotor = rotorGrp;
      break;
    }
    case 'diode': {
      addHorizontalLeads();
      const body = new THREE.Mesh(
        getGeom('diode_body', () => new THREE.CylinderGeometry(0.15, 0.15, 0.72, 14)),
        darkPlastic
      );
      body.rotation.z = Math.PI / 2;
      body.position.y = 0.22;
      g.add(body);
      const band = new THREE.Mesh(
        getGeom('diode_band', () => new THREE.CylinderGeometry(0.155, 0.155, 0.14, 14)),
        metalMat
      );
      band.rotation.z = Math.PI / 2;
      band.position.set(0.24, 0.22, 0);
      g.add(band);
      break;
    }
    case 'ground': {
      const stem = new THREE.Mesh(
        getGeom('gnd_stem', () => new THREE.CylinderGeometry(0.035, 0.035, 0.6, 8)),
        metalMat
      );
      stem.rotation.x = Math.PI / 2;
      stem.position.set(0, 0.14, -0.3);
      g.add(stem);
      const bar = new THREE.Mesh(
        getGeom('gnd_bar', () => new THREE.BoxGeometry(0.55, 0.14, 0.24)),
        getMat('gnd_mat', () => new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.5 }))
      );
      bar.position.y = 0.09;
      g.add(bar);
      break;
    }
    case 'switch':
    case 'spdt_switch': {
      const base = new THREE.Mesh(
        getGeom('sw_base', () => new THREE.BoxGeometry(1.1, 0.2, 0.72)),
        getMat('sw_base_mat', () => new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55 }))
      );
      base.position.y = 0.1;
      g.add(base);
      const isClosedOrA =
        comp.kind === 'switch'
          ? Boolean(comp.properties.closed ?? true)
          : String(comp.properties.position ?? 'a') === 'a';
      const lever = new THREE.Mesh(
        getGeom('sw_lever', () => new THREE.CylinderGeometry(0.045, 0.055, 0.44, 10)),
        metalMat
      );
      lever.position.y = 0.34;
      lever.rotation.z = isClosedOrA ? -0.35 : 0.35;
      g.add(lever);
      break;
    }
    case 'arduino_uno': {
      const pcb = new THREE.Mesh(
        getGeom('uno_pcb', () => new THREE.BoxGeometry(2.7, 0.1, 2.05)),
        getMat('uno_pcb_mat', () => new THREE.MeshStandardMaterial({ color: '#006d77', roughness: 0.42 }))
      );
      pcb.position.y = 0.08;
      g.add(pcb);
      // USB-B jack & DC barrel
      const usb = new THREE.Mesh(
        getGeom('uno_usb', () => new THREE.BoxGeometry(0.55, 0.36, 0.46)),
        metalMat
      );
      usb.position.set(-0.15, 0.31, -0.92);
      g.add(usb);
      const barrel = new THREE.Mesh(
        getGeom('uno_dc', () => new THREE.BoxGeometry(0.45, 0.34, 0.36)),
        darkPlastic
      );
      barrel.position.set(0.65, 0.3, -0.92);
      g.add(barrel);
      // ATmega328P DIP chip
      const mcu = new THREE.Mesh(
        getGeom('uno_mcu', () => new THREE.BoxGeometry(0.42, 0.12, 1.05)),
        darkPlastic
      );
      mcu.position.set(0.15, 0.18, 0.15);
      g.add(mcu);
      // Pin headers + brass pins + reset switch + 16 MHz crystal + ICSP
      const hdr = getGeom('uno_hdr', () => new THREE.BoxGeometry(0.18, 0.2, 1.75));
      const hL = new THREE.Mesh(hdr, darkPlastic);
      hL.position.set(-1.15, 0.22, 0);
      const hR = new THREE.Mesh(hdr, darkPlastic);
      hR.position.set(1.15, 0.22, 0);
      const xtal = new THREE.Mesh(
        getGeom('uno_xtal', () => new THREE.BoxGeometry(0.22, 0.08, 0.12)),
        metalMat
      );
      xtal.position.set(-0.42, 0.16, -0.15);
      const resetCap = new THREE.Mesh(
        getGeom('uno_rst', () => new THREE.CylinderGeometry(0.08, 0.08, 0.09, 12)),
        getMat('rst_red', () => new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 }))
      );
      resetCap.position.set(-0.78, 0.17, -0.78);
      const icsp = new THREE.Mesh(
        getGeom('uno_icsp', () => new THREE.BoxGeometry(0.24, 0.14, 0.2)),
        goldMat
      );
      icsp.position.set(0.15, 0.18, 0.85);
      g.add(hL, hR, xtal, resetCap, icsp);
      // Onboard LED L (D13)
      const lit = simResult && simResult.status !== 'error' && (simResult.logicLevels[comp.id] ?? 0) > 0;
      const lLed = new THREE.Mesh(
        getGeom('brd_led', () => new THREE.BoxGeometry(0.14, 0.08, 0.14)),
        getMat(`uno_led_${lit}`, () =>
          new THREE.MeshStandardMaterial({
            color: '#fbbf24',
            emissive: lit ? '#fbbf24' : '#000000',
            emissiveIntensity: lit ? 1.5 : 0,
          })
        )
      );
      lLed.position.set(0.75, 0.17, -0.35);
      g.add(lLed);
      break;
    }
    case 'esp32_devkit': {
      const pcb = new THREE.Mesh(
        getGeom('esp_pcb', () => new THREE.BoxGeometry(2.3, 0.1, 1.85)),
        getMat('esp_pcb_mat', () => new THREE.MeshStandardMaterial({ color: '#181c24', roughness: 0.45 }))
      );
      pcb.position.y = 0.08;
      g.add(pcb);
      // Brushed metal RF shield
      const rfCan = new THREE.Mesh(
        getGeom('esp_rf', () => new THREE.BoxGeometry(0.95, 0.18, 0.85)),
        metalMat
      );
      rfCan.position.set(0, 0.21, -0.38);
      g.add(rfCan);
      // USB-C port
      const usbc = new THREE.Mesh(
        getGeom('esp_usbc', () => new THREE.BoxGeometry(0.38, 0.14, 0.3)),
        metalMat
      );
      usbc.position.set(0, 0.2, 0.82);
      g.add(usbc);
      // Gold headers
      const hdr = getGeom('esp_hdr', () => new THREE.BoxGeometry(0.16, 0.18, 1.6));
      const hL = new THREE.Mesh(hdr, darkPlastic);
      hL.position.set(-0.98, 0.2, 0);
      const hR = new THREE.Mesh(hdr, darkPlastic);
      hR.position.set(0.98, 0.2, 0);
      g.add(hL, hR);
      // Onboard GPIO2 blue LED
      const lit = simResult && simResult.status !== 'error' && (simResult.logicLevels[comp.id] ?? 0) > 0;
      const g2Led = new THREE.Mesh(
        getGeom('brd_led', () => new THREE.BoxGeometry(0.14, 0.08, 0.14)),
        getMat(`esp_led_${lit}`, () =>
          new THREE.MeshStandardMaterial({
            color: '#38bdf8',
            emissive: lit ? '#38bdf8' : '#000000',
            emissiveIntensity: lit ? 1.6 : 0,
          })
        )
      );
      g2Led.position.set(0.52, 0.17, 0.45);
      g.add(g2Led);
      break;
    }
    case 'rpi_pico': {
      const pcb = new THREE.Mesh(
        getGeom('pico_pcb', () => new THREE.BoxGeometry(2.3, 0.09, 1.85)),
        getMat('pico_pcb_mat', () => new THREE.MeshStandardMaterial({ color: '#157347', roughness: 0.42 }))
      );
      pcb.position.y = 0.08;
      g.add(pcb);
      const rp2040 = new THREE.Mesh(
        getGeom('pico_cpu', () => new THREE.BoxGeometry(0.52, 0.08, 0.52)),
        darkPlastic
      );
      rp2040.position.set(0, 0.16, 0.05);
      g.add(rp2040);
      const bootsel = new THREE.Mesh(
        getGeom('pico_btn', () => new THREE.BoxGeometry(0.24, 0.1, 0.18)),
        getMat('pico_btn_mat', () => new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }))
      );
      bootsel.position.set(-0.25, 0.17, -0.45);
      g.add(bootsel);
      const lit = simResult && simResult.status !== 'error' && (simResult.logicLevels[comp.id] ?? 0) > 0;
      const gp25 = new THREE.Mesh(
        getGeom('brd_led', () => new THREE.BoxGeometry(0.14, 0.08, 0.14)),
        getMat(`pico_led_${lit}`, () =>
          new THREE.MeshStandardMaterial({
            color: '#22c55e',
            emissive: lit ? '#22c55e' : '#000000',
            emissiveIntensity: lit ? 1.6 : 0,
          })
        )
      );
      gp25.position.set(0.45, 0.17, -0.55);
      g.add(gp25);
      break;
    }
    case 'breadboard': {
      const body = new THREE.Mesh(
        getGeom('bb_body', () => new THREE.BoxGeometry(3.2, 0.22, 2.05)),
        getMat('bb_ivory', () => new THREE.MeshStandardMaterial({ color: '#edeae0', roughness: 0.65 }))
      );
      body.position.y = 0.11;
      g.add(body);
      const groove = new THREE.Mesh(
        getGeom('bb_groove', () => new THREE.BoxGeometry(2.9, 0.05, 0.18)),
        getMat('bb_groove_mat', () => new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.7 }))
      );
      groove.position.y = 0.21;
      g.add(groove);
      const redRail = new THREE.Mesh(
        getGeom('bb_rail', () => new THREE.BoxGeometry(2.9, 0.02, 0.04)),
        getMat('bb_red', () => new THREE.MeshBasicMaterial({ color: '#dc2626' }))
      );
      redRail.position.set(0, 0.225, -0.82);
      const blueRail = new THREE.Mesh(
        getGeom('bb_rail', () => new THREE.BoxGeometry(2.9, 0.02, 0.04)),
        getMat('bb_blue', () => new THREE.MeshBasicMaterial({ color: '#2563eb' }))
      );
      blueRail.position.set(0, 0.225, 0.82);
      g.add(redRail, blueRail);
      break;
    }
    case 'voltage_probe':
    case 'current_probe':
    case 'threshold_probe':
    case 'logic_probe': {
      const pBody = new THREE.Mesh(
        getGeom('probe_body', () => new THREE.CylinderGeometry(0.18, 0.22, 0.54, 14)),
        getMat(`probe_${comp.kind}`, () =>
          new THREE.MeshStandardMaterial({
            color:
              comp.kind === 'current_probe'
                ? '#f59e0b'
                : comp.kind === 'logic_probe'
                  ? '#10b981'
                  : '#06b6d4',
            roughness: 0.35,
          })
        )
      );
      pBody.position.y = 0.28;
      g.add(pBody);
      break;
    }
    default: {
      const isSeq = comp.kind === 'traffic_sequencer';
      const w = isSeq ? 1.85 : 1.15;
      const d = isSeq ? 1.2 : 0.86;
      const ic = new THREE.Mesh(
        getGeom(`ic_${w}_${d}`, () => new THREE.BoxGeometry(w, 0.28, d)),
        getMat(`ic_mat_${comp.kind}`, () =>
          new THREE.MeshStandardMaterial({
            color:
              comp.kind === 'npn_transistor'
                ? '#475569'
                : comp.kind === 'logic_input'
                  ? '#0f766e'
                  : comp.kind === 'clock_source'
                    ? '#4338ca'
                    : '#1e293b',
            roughness: 0.45,
          })
        )
      );
      ic.position.y = 0.16;
      g.add(ic);
      break;
    }
  }
  return { group: g, rotor, pulseRing };
}

export { rotateOffset };
