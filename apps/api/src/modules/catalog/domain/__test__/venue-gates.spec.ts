import { describe, expect, it } from 'vitest';
import { validateGates } from '@/modules/catalog/domain/venue-gates.js';
import type { GateSpec } from '@/modules/catalog/types/domain.js';

const gate = (name: string, ...sectionIds: string[]): GateSpec => ({ name, sectionIds });
const refusal = (...gates: GateSpec[]) => {
  try {
    validateGates(['stalls', 'floor'], gates);
    return null;
  } catch (error) {
    return (error as { code: string }).code;
  }
};

describe('validateGates', () => {
  it('takes no gates, gates without a section, and sections without a gate', () => {
    expect(refusal()).toBeNull();
    expect(refusal(gate('Gate 1'), gate('Gate 4', 'stalls'))).toBeNull();
  });

  it('refuses one name twice, however it is written', () => {
    expect(refusal(gate('Gate 1'), gate(' GATE 1 '))).toBe('venue.duplicate_gate');
  });

  it('refuses a section at two gates or twice at one, and one of another venue', () => {
    expect(refusal(gate('A', 'stalls'), gate('B', 'stalls'))).toBe('venue.section_two_gates');
    expect(refusal(gate('A', 'stalls', 'stalls'))).toBe('venue.section_two_gates');
    expect(refusal(gate('A', 'elsewhere'))).toBe('venue.unknown_section');
  });
});
