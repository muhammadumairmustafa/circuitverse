# Performance Budget and Low-End Hardware Strategy

## 1. Goal
CIRCUITVERSE must look polished and remain responsive on ordinary laptops, including systems with integrated graphics. A dedicated gaming GPU must not be required for core functionality. The values below are targets to validate, not guaranteed compatibility claims.

## 2. Target hardware profiles
Baseline target: modern dual/quad-core laptop CPU, 8 GB system RAM, integrated GPU, current Chromium-based browser with WebGL support, 1366×768 or 1920×1080 display.

Preferred target: 16 GB RAM and a recent integrated or entry-level dedicated GPU. The app must degrade gracefully below the preferred profile.

## 3. Practical targets

| Metric | Target |
|---|---:|
| Preferred-profile idle editor | Aim for 60 FPS |
| Baseline-profile editor | Aim for 30 FPS or better |
| Main-thread long tasks | Avoid; target under 50 ms |
| Simulation | Off the main thread |
| Typical-session app memory | Aim for 300–500 MB; measure and revise |
| Stress behavior | Reduce quality rather than become unusable |

These are development targets, not promises. Record actual hardware and measurements before publishing system requirements.

## 4. Rendering optimization
- Use low-poly geometry with clear silhouettes.
- Reuse geometry and materials.
- Instance repeated pins, holes, grid markers and repeated details.
- Avoid one draw call per tiny visual element.
- Keep texture sizes modest and compress textures where appropriate.
- Use frustum culling; do not render invisible helpers.
- Cap device pixel ratio and lower it on constrained devices.
- Avoid expensive post-processing by default.
- Disable real-time shadows by default or use a limited strategy.
- Avoid screen-space reflections, depth-of-field and continuous particle systems.
- Use simplified representations when zoomed far out.
- Avoid rebuilding the full scene on every React state update.
- Separate static scene content from dynamic simulation overlays.

## 5. Adaptive quality
Provide Auto, Performance, Balanced and optional Quality modes. Performance mode reduces pixel ratio, disables expensive shadows/post-processing and simplifies effects. Auto should react conservatively to measured performance and avoid rapid quality oscillation. Users must be able to override automatic choices.

## 6. Simulation performance
- Rust owns numerical simulation.
- Compile Rust core to WebAssembly.
- Run simulation in a Web Worker.
- Use typed, versioned messages.
- Support cancellation or superseding stale requests.
- Send compact circuit/netlist data, not the entire UI scene.
- Return only required results and waveform samples.
- Bound waveform sample counts and decimate for display.
- Never block camera controls, pointer movement or text input.
- Profile solver complexity separately from rendering.

## 7. Memory and lifecycle
Dispose of geometries, materials, textures and render targets when unused. Reuse shared resources. Bound undo and simulation history. Release worker resources when appropriate. Test repeated add/remove, load/save and run/stop cycles for leaks.

## 8. Graceful fallback
If WebGL is unavailable, explain the requirement and provide diagnostics. If a complementary 2D schematic editor exists, offer it as a fallback. Never silently present a fake 3D editor. If performance is poor, offer Performance mode while preserving accurate editing and simulation.

## 9. Required profiling matrix
Test empty, small (~10 components), medium (~50 components) and stress (~200 components, where supported) circuits; repeated component creation/deletion; camera orbit during simulation; long transient simulation; tab hide/restore; and save/reopen. Record browser, OS, CPU/GPU, frame-time percentiles, memory, draw calls, simulation latency and errors.

## 10. Release gate
Do not declare low-end support based only on the developer machine. Record test hardware and actual measurements. Reduce visual complexity or optimize before adding decorative effects.
