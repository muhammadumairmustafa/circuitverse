import { expect, test } from '@playwright/test';

test.describe('CIRCUITVERSE End-to-End QA', () => {
  test('Playground: 5V + 1kOhm + Ground -> 5mA simulation, save, reload persistence, and unsupported model diagnostic', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/playground?new=1');
    await expect(page.getByTestId('circuit-3d-viewport')).toBeVisible();

    // Switch to 2D Schematic view for deterministic pin coordinates in headless CI
    await page.getByRole('button', { name: '2D' }).click();
    await expect(page.getByTestId('circuit-2d-viewport')).toBeVisible();

    await page.getByTestId('palette-dc_voltage_source').click();
    await page.getByTestId('palette-resistor').click();
    await page.getByTestId('palette-ground').click();

    // Wire V1.pos -> R1.a, R1.b -> V1.neg, V1.neg -> GND1.gnd
    const pins = page.locator('[data-testid^="pin-"]');
    await expect(pins).toHaveCount(5); // V1(2) + R1(2) + GND1(1)
    await pins.nth(0).click(); // V1.pos
    await pins.nth(2).click(); // R1.a
    await pins.nth(3).click(); // R1.b
    await pins.nth(1).click(); // V1.neg
    await pins.nth(1).click(); // V1.neg
    await pins.nth(4).click(); // GND1.gnd

    await page.getByTestId('run-sim-btn').click();
    await expect(page.getByTestId('measurements-panel')).toContainText('5.00 mA');
    await expect(page.getByTestId('measurements-panel')).toContainText('5.00 V');

    // Save project and verify persistence across reload
    await page.getByLabel('Project title').fill('E2E 5V Loop');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('save-status')).toContainText('Saved');

    await page.goto('/projects');
    await expect(page.getByText('E2E 5V Loop')).toBeVisible();
    await page.reload();
    await expect(page.getByText('E2E 5V Loop')).toBeVisible();

    // Unsupported model diagnostic check
    await page.goto('/playground?new=1');
    await page.getByTestId('palette-npn_transistor').click();
    await page.getByTestId('run-sim-btn').click();
    await expect(page.getByTestId('diagnostics-panel')).toContainText('UNSUPPORTED_MODEL');

    expect(errors).toEqual([]);
  });

  test('Practice 01: rejects reversed LED, passes forward LED, persists completion on reload', async ({
    page,
  }) => {
    await page.goto('/practice/practice-01');
    await page.getByRole('button', { name: '2D' }).click();

    await page.getByTestId('palette-dc_voltage_source').click();
    await page.getByTestId('palette-resistor').click();
    await page.getByTestId('palette-led').click();
    await page.getByTestId('palette-ground').click();

    // Set R1 to 220 ohm
    const comps = page.locator('[data-testid^="comp-2d-"]');
    await comps.nth(1).click();
    await page.locator('input[type="number"]').first().fill('220');

    // Wire REVERSED LED first: V1.pos -> R1.a, R1.b -> LED.cathode (idx 5), LED.anode (idx 4) -> GND1, V1.neg -> GND1
    const pins = page.locator('[data-testid^="pin-"]');
    await pins.nth(0).click();
    await pins.nth(2).click();
    await pins.nth(3).click();
    await pins.nth(5).click(); // cathode
    await pins.nth(4).click(); // anode
    await pins.nth(6).click(); // gnd
    await pins.nth(1).click(); // V1.neg
    await pins.nth(6).click(); // gnd

    await page.getByTestId('check-circuit-btn').click();
    await expect(page.getByTestId('validation-result')).toContainText('Not passed yet');

    // Delete LED and re-add in forward polarity
    await comps.nth(2).click();
    await page.getByRole('button', { name: 'Delete selected' }).click();
    await page.getByTestId('palette-led').click();

    // Now pins: V1(0,1), R1(2,3), GND1(4), LED(5=anode, 6=cathode)
    await pins.nth(3).click();
    await pins.nth(5).click(); // R1.b -> LED.anode
    await pins.nth(6).click();
    await pins.nth(4).click(); // LED.cathode -> GND1

    await page.getByTestId('check-circuit-btn').click();
    await expect(page.getByTestId('validation-result')).toContainText('Circuit verified');

    await page.reload();
    await expect(page.getByTestId('curriculum-rail')).toContainText('Completed');
  });

  test('Challenge 02: 10 V equal-resistor divider passes and persists', async ({ page }) => {
    await page.goto('/challenges/challenge-02');
    await page.getByTestId('start-challenge-btn').click();
    await page.getByRole('button', { name: '2D' }).click();

    await page.getByTestId('palette-dc_voltage_source').click();
    await page.getByTestId('palette-resistor').click();
    await page.getByTestId('palette-resistor').click();
    await page.getByTestId('palette-voltage_probe').click();
    await page.getByTestId('palette-ground').click();

    // Set V1 = 10V
    await page.locator('[data-testid^="comp-2d-"]').nth(0).click();
    await page.locator('input[type="number"]').first().fill('10');

    // Pins: V1(0,1), R1(2,3), R2(4,5), VP(6), GND(7)
    const pins = page.locator('[data-testid^="pin-"]');
    await pins.nth(0).click();
    await pins.nth(2).click(); // V1+ -> R1.a
    await pins.nth(3).click();
    await pins.nth(4).click(); // R1.b -> R2.a
    await pins.nth(4).click();
    await pins.nth(6).click(); // R2.a -> VP.in
    await pins.nth(5).click();
    await pins.nth(7).click(); // R2.b -> GND
    await pins.nth(1).click();
    await pins.nth(7).click(); // V1- -> GND

    await page.getByTestId('check-circuit-btn').click();
    await expect(page.getByTestId('validation-result')).toContainText('Circuit verified');

    await page.goto('/challenges');
    await expect(page.getByTestId('challenge-card-challenge-02')).toContainText('Completed');
    await page.reload();
    await expect(page.getByTestId('challenge-card-challenge-02')).toContainText('Completed');
  });

  test('3D Viewport renders WebGL canvas, switches camera presets, and runs RC transient oscilloscope', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/playground?new=1');
    const canvas = page.locator('[data-testid="circuit-3d-viewport"] canvas');
    await expect(canvas).toBeVisible();

    // Load RC Transient template and run simulation
    await page.getByLabel('Load starter template').selectOption('rc_transient');
    await page.getByTestId('run-sim-btn').click();
    await expect(page.getByTestId('oscilloscope-panel')).toBeVisible();
    await expect(page.getByTestId('oscilloscope-panel')).toContainText('V(C1)');

    // Test camera presets & reset
    await page.getByLabel('Camera preset').selectOption('top');
    await page.getByLabel('Camera preset').selectOption('front');
    await page.getByRole('button', { name: 'Reset Cam' }).click();

    // Test Settings reduced-effects & quality mode persistence
    await page.goto('/settings');
    await page.getByLabel('3D Graphics Quality Mode').selectOption('performance');
    await page.reload();
    await expect(page.getByLabel('3D Graphics Quality Mode')).toHaveValue('performance');

    expect(errors).toEqual([]);
  });

  test('3D Board templates (Arduino Uno & ESP32) simulate in WASM and mobile 375px has zero horizontal overflow', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/playground?new=1');
    await page.getByLabel('Load starter template').selectOption('arduino_blink');
    await page.getByTestId('run-sim-btn').click();
    await expect(page.getByTestId('oscilloscope-panel')).toContainText('UNO1.D13');

    await page.getByLabel('Load starter template').selectOption('esp32_dac');
    await page.getByTestId('run-sim-btn').click();
    await expect(page.getByTestId('oscilloscope-panel')).toContainText('ESP1.GPIO2');

    // Mobile 375px responsiveness check: 3D canvas stays visible and zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/playground?new=1');
    await expect(page.getByTestId('circuit-3d-viewport')).toBeVisible();
    const metrics = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      canvasW: document.querySelector('[data-testid="circuit-3d-viewport"]')?.getBoundingClientRect().width ?? 0,
    }));
    expect(metrics.scrollW).toBeLessThanOrEqual(metrics.clientW);
    expect(metrics.canvasW).toBeGreaterThan(280);

    expect(errors).toEqual([]);
  });
});
