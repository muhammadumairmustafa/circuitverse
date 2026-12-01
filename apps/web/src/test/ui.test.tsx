import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CircuitWorkbench } from '../editor/CircuitWorkbench';
import { createBlankDocument } from '../data/components';
import { CHALLENGES, PRACTICE_PROJECTS } from '../data/curriculum';

vi.mock('../scene3d/CircuitScene3D', () => ({
  CircuitScene3D: ({ onFallbackTo2D }: { onFallbackTo2D: () => void }) => (
    <div data-testid="mock-3d-viewport">
      <button type="button" onClick={onFallbackTo2D}>
        Switch2D
      </button>
    </div>
  ),
}));

const DEFAULT_SETTINGS = {
  theme: 'dark' as const,
  qualityMode: 'balanced' as const,
  reducedEffects: false,
  reducedMotion: false,
  defaultGridSize: 20,
  defaultSnap: true,
  prefer2DFallback: true, // forces Schematic2D so DOM interactions like pins are testable in jsdom
};

describe('CIRCUITVERSE UI & Editor', () => {
  it('searches component palette, places components, edits inspector, and supports undo/redo', () => {
    const doc = createBlankDocument('Test Lab');
    render(
      <MemoryRouter>
        <CircuitWorkbench
          initialDocument={doc}
          autosaveScope="test"
          settings={DEFAULT_SETTINGS}
          onUpdateSettings={() => {}}
        />
      </MemoryRouter>
    );

    const search = screen.getByPlaceholderText(/search components/i);
    fireEvent.change(search, { target: { value: 'resistor' } });
    expect(screen.getByTestId('palette-resistor')).toBeInTheDocument();
    expect(screen.queryByTestId('palette-led')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('palette-resistor'));
    expect(screen.getByText(/R1 Inspector/i)).toBeInTheDocument();

    // Undo removes R1
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText(/R1 Inspector/i)).not.toBeInTheDocument();

    // Redo restores R1
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(screen.getByText(/R1 Inspector/i)).toBeInTheDocument();

    // Edit resistor value in inspector
    const rInput = screen.getByDisplayValue('1000') as HTMLInputElement;
    fireEvent.change(rInput, { target: { value: '470' } });
    expect((screen.getByDisplayValue('470') as HTMLInputElement).value).toBe('470');
  });

  it('has exactly 5 Practice projects and 10 Challenges defined', () => {
    expect(PRACTICE_PROJECTS).toHaveLength(5);
    expect(CHALLENGES).toHaveLength(10);
  });

  it('wires pins in 2D schematic view', () => {
    const doc = createBlankDocument('Wire Test');
    render(
      <MemoryRouter>
        <CircuitWorkbench
          initialDocument={doc}
          autosaveScope="wire_test"
          settings={DEFAULT_SETTINGS}
          onUpdateSettings={() => {}}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByTestId('palette-dc_voltage_source'));
    fireEvent.click(screen.getByTestId('palette-resistor'));

    const pins = document.querySelectorAll('[data-testid^="pin-"]');
    expect(pins.length).toBe(4);
    fireEvent.click(pins[0]);
    fireEvent.click(pins[2]);

    const wires = document.querySelectorAll('polyline');
    expect(wires.length).toBeGreaterThan(0);
  });
});
