import { describe, expect, it } from 'vitest';
import { dealTypeRest } from '../dealTypeCounts';

describe('the month tiles name what is neither Inscope nor Outscope (2026-12-12)', () => {
  it('names MR / Lease / Bulk and the deliveries with no Deal Type yet', () => {
    expect(dealTypeRest(2, 19)).toBe('2 MR / Lease / Bulk · 19 with no Deal Type yet');
    expect(dealTypeRest(0, 19)).toBe('19 with no Deal Type yet');
  });
  it('says so when every delivery has its Deal Type', () => {
    expect(dealTypeRest(0, 0)).toBe('Every delivery has its Deal Type');
  });
});
