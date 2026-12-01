# Acceptance Criteria

## App shell
- All main routes work: Home, Playground, Practice, Challenges, My Projects, Component Reference, Settings.
- Navigation state and user progress survive reload.
- Empty states and loading/error states are designed.

## Playground
- User can create, rename, save, duplicate and reopen a circuit.
- User can place, select, move, rotate and delete supported components.
- User can wire terminals and create/remove junctions.
- User can pan and zoom.
- User can edit component values and see validation errors.
- Undo/redo works for document edits.
- Simulation uses actual circuit data.
- Results include units and meaningful diagnostics.
- Export produces a valid, reopenable document or schematic.

## Practice
- Exactly five practice projects are defined.
- Each has overview, objectives, components, steps, hints, checkpoints and validator.
- Step progression reflects actual circuit state.
- A user cannot pass a checkpoint without satisfying its condition.
- Completed projects remain completed after reload.
- User can reset a practice attempt without deleting saved freeform projects.

## Challenges
- Exactly ten challenge definitions exist.
- Each includes what it does, why it matters, learning objectives, component list, suggested build approach, hints, test conditions and pass criteria.
- Only implemented challenges are labelled available.
- Challenge completion requires validator success and required simulation.
- Completion record includes date, circuit snapshot/reference, result and criteria passed.
- Reopening a completed challenge preserves the completed badge but still allows a new attempt.

## Simulation integrity
- No random/fake voltage, current or waveform data.
- Solver errors are visible and actionable.
- Unsupported components cannot silently simulate as another type.
- Numerical tolerances are documented.
- Test cases cover known analytical circuits.

## Privacy and persistence
- No circuit upload to a server without an explicit cloud feature and user consent.
- Local-first storage is used for MVP.
- Autosave status is visible.
- Export and deletion are user-controlled.

## Release gate
Do not call the product complete unless the vertical slice in IMPLEMENTATION_ROADMAP.md passes and all advertised available projects are genuinely completable.

## 3D editor acceptance

- The primary circuit workspace is a functioning 3D scene, not a flat canvas dressed up with perspective.
- Users can place, move, rotate, select and delete supported components.
- Users can connect terminals with wires and see reliable snap/connection feedback.
- Camera orbit, pan, zoom, reset and top-down orthographic view work.
- A complementary 2D schematic view is allowed, but the 3D editor remains first-class.
- The same editor is used in Playground, Practice and Challenges.
- Circuit geometry and camera controls remain usable with advanced effects disabled.

## Rust/WASM acceptance

- Electrical calculations and validation are implemented in Rust.
- Browser simulation runs through WASM in a Web Worker.
- Native Rust tests and WASM tests cover the same reference circuits.
- No fabricated voltage, current, power, waveform or success result appears in the UI.
- Unsupported components and solver failures produce clear, honest messages.

## Low-end hardware acceptance

- The editor has a reduced-effects mode and adaptive quality settings.
- The application does not require a dedicated GPU.
- Core editing works on integrated graphics with shadows and post-processing disabled.
- The 3D scene avoids unnecessary per-object draw calls and excessive geometry.
- Simulation does not freeze the UI thread.
- See `PERFORMANCE_BUDGET.md` for target profiles and measurement rules.
