# Dr. Unslopovich's diagnosis

Verdict: At `1280px+` in dark mode the 3D workbench looks and works like a real instrument, but on `375px` phones and `200%` zoom the fixed sidebars crush the 3D canvas to `0px`, at `768px` the top nav overflows off-screen, and in light mode the `"Continue Practice 01"` button becomes illegible.

Stack: React 19 + TypeScript + Vite + Tailwind CSS v4 + Three.js + Rust/WASM Web Worker (`web` app)
Reviewed: Home (`/`) and Playground (`/playground`) from the running production build (`vite preview`) at `375`, `768`, `1280`, and `1920` wide (dark + light + 200% zoom at `640x400`), plus `detect.js --platform web` across `apps/web/src` (`14` files scanned, `18` raw hits, all verified in context).
Score: **15/24 Admitted** — Task path `2` · Truth `4` · Native fit `2` · States `3` · Access `1` · Specificity `3`

- **Task path (2/4):** Direct and fast on `1280px+` desktop, but completely blocked at `375px` (`canvasRect.width = 0`) and cramped at `768px` (`208px` canvas) because side rails never collapse into drawers.
- **Truth (4/4):** All displayed voltages, currents, power, diagnostics, and waveforms come directly from the Rust/WASM solver; no invented stats or fake traces.
- **Native fit (2/4):** Real `<button>` and `<Link>` semantics and URL routing work, but `768px` overflows horizontally (`1021px` scrollWidth) due to `md:flex` top nav links.
- **States & input (3/4):** Empty, error, running, paused, autosaved, and WebGL-fallback states exist; bottom panel and toolbar wrap tightly on narrow widths.
- **Access (1/4):** Light-mode `text-emerald-300` on pale emerald (`home-1280-light.png`) fails contrast severely, `200%` zoom (`640x400`) crushes the canvas and overlaps the status pill, and rename input lacks a label.
- **Specificity (3/4):** Playground feels distinctly like an electronics workbench; Home falls back slightly toward a generic `"Welcome to..."` greeting + two stat boxes + `<Sparkles>` icon.

Performance: **Not profiled.** Static leads:
- `apps/web/src/App.tsx`: `three` (`~600 kB+`) is statically imported in the main bundle (`dist/assets/index-BnOfbgv9.js` = `988.82 kB`), slowing initial load on `/` Home, `/practice`, and `/challenges` where 3D isn't active yet -> lazy-load `CircuitWorkbench` / `CircuitScene3D` with `React.lazy`.
- `apps/web/src/scene3d/CircuitScene3D.tsx:523-680`: `circuitGroup.clear()` / `wireGroup.clear()` rebuilds all Three.js scene children on every `doc` or `simResult` state change -> diff or update only changed component transforms/materials during drag.

## Critical
- `apps/web/src/editor/CircuitWorkbench.tsx:853, 1130`: Left component library (`w-60 shrink-0`) and right inspector (`w-80 shrink-0`) stay permanently open side-by-side at all viewport widths, crushing the center 3D viewport to `0px` wide at `375px` (`scrollW: 486`) and `~80px` at `200%` zoom (`640px`), and leaving the `"Sim: IDLE"` pill overlapping Measurements text -> collapse left/right rails into toggleable overlay drawers below `lg` (`< 1024px`) so the 3D/2D canvas retains full width.
- `apps/web/src/app/Pages.tsx:76`: `"Continue Practice 01"` button uses hardcoded `text-emerald-300` on `bg-emerald-950/25`, which renders as pale mint text on a pale mint wash in Light mode (`home-1280-light.png`), failing WCAG contrast (`< 2:1`) -> use semantic CSS variables or mode-aware high-contrast emerald tokens (`text-emerald-700 dark:text-emerald-300`, or solid fill).
- `apps/web/src/App.tsx:78-115`: Top `<nav>` turns on desktop links at `md` (`768px`), causing `scrollW: 1021` horizontal overflow on `768px` tablets and clipping `"Settings"` and the progress counter off-screen -> switch desktop nav breakpoint from `md:flex` to `lg:flex` (or condense nav padding/labels at `md`) and ensure `overflow-x-hidden` isn't hiding clipped nav links.

## Noticeable
- `apps/web/src/editor/CircuitWorkbench.tsx:464`: Workbench height uses `h-[calc(100vh-52px)]`, ignoring the extra mobile navigation row (`~38px`) below `md`, pushing the bottom Measurements/Oscilloscope panel slightly past the viewport -> use `flex-1 min-h-0` inside a `h-screen` flex column shell instead of hardcoded `calc(100vh-52px)`.
- `apps/web/src/editor/CircuitWorkbench.tsx:1066-1091`: At `768px`, the Measurements grid squeezes node voltage and branch current rows so `"gnd0.00 V"` and `"V15.00 mA"` wrap awkwardly with no horizontal gap -> stack single-column below `lg` (`grid-cols-1 lg:grid-cols-2`) and add `gap-3` inside each row.
- `apps/web/src/app/Pages.tsx:721`: Rename `<input>` on My Projects uses no `<label>` or `aria-label` [`placeholder-label`] -> add `aria-label="Rename project"` and focus it on edit.
- `apps/web/src/scene3d/CircuitScene3D.tsx:222`: 3D `GridHelper` and `InstancedMesh` peg colors (`#263448`, `#1a2433`, `#2b3a4f`) stay dark even in Light mode (`playground-1280-light.png`), creating harsh dark grid lines on `#dde5ef` -> update grid/peg colors in the theme `useEffect` (`#b8c6d8` / `#cbd5e1` for light mode).
- `apps/web/src/app/Pages.tsx:48-84`: Home opens with `"Welcome to your CIRCUITVERSE Lab Desk"` greeting and two bare stat boxes (`0 / 5`, `0 / 10`) before recent circuits and the featured project -> lead directly with actionable Lab Desk work (Resume/Templates + Practice/Challenge path) and trim greeting filler.

## Minor
- `apps/web/src/app/Pages.tsx:16, 168` & `apps/web/src/editor/CircuitWorkbench.tsx:24, 1566`: `<Sparkles>` icons used for `"Featured Guided Project"` and `"Circuit verified"` [`sparkle-icon`] -> replace with `Compass` / `CheckCircle2` or `BadgeCheck`.
- `apps/web/src/app/Pages.tsx:515-562` & `apps/web/src/editor/CircuitWorkbench.tsx:865-1400`: `8` small `uppercase tracking-wider` section labels [`tracked-caps-label`] -> use clean sentence-case `text-xs font-semibold` without letter spacing.
- `apps/web/src/editor/Oscilloscope.tsx:81`: Color-only `rounded-full` channel dot [`status-dot`] -> pair with channel index (`CH1`, `CH2`) or distinct line dash/marker pattern so traces do not rely on color alone.
- `apps/web/src/editor/CircuitWorkbench.tsx` (`1637` lines): Monolithic component holding toolbar, palette, inspector, and curriculum rail -> split into `WorkbenchToolbar`, `ComponentPalette`, `PropertyInspector`, and `CurriculumRail` when treating.

## Worth keeping
- Desktop `1280px` and `1920px` dark-mode 3D workbench (`playground-1280-dark.png`): restrained graphite board, crisp projected `V1 5 V` / `R1 1.00 kΩ` / `5.00 mA` readouts driven directly by Rust/WASM, and clean Measurements / Diagnostics / Netlist / Oscilloscope tabs.
- Keyboard focus outlines (`outline` visible on `Tab`), real `<button>` and `<Link>` controls, and zoom enabled in `<meta name="viewport">`.

## Not checked
- Performance profiling on a physical low-end integrated-GPU laptop (CPU/GPU frame-time percentiles, memory over 200-component stress circuits).
- Screen reader (`NVDA` / `Narrator`) announcement order on the 3D projected overlay labels and Practice/Challenge live validation banners.
- Practice (`/practice/:id`), Challenges (`/challenges/:id`), Components (`/reference`), and Settings (`/settings`) visual captures across all 4 breakpoints (only Home and Playground were screenshotted in this scope).
