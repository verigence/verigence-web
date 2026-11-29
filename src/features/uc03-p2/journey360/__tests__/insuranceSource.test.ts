import { describe, expect, it } from 'vitest';

import { insuranceDecidedByDocuments, insuranceDecidedText, insurancePremiumText } from '../insuranceSource';

describe('insurance source label', () => {
  it('says who or what decided it', () => {
    expect(insuranceDecidedText({ decidedBy: 'PC' })).toContain('confirmed by PC');
    expect(insuranceDecidedText({ decidedBy: 'DOCUMENT' })).toContain('shown by the documents');
    expect(insuranceDecidedText({ decidedBy: 'UNCONFIRMED' })).toContain('PC task raised');
    expect(insuranceDecidedText({ decidedBy: 'DEFAULT' })).toContain('assumed');
  });

  it('offers no choice once a document decides', () => {
    expect(insuranceDecidedByDocuments({ decidedBy: 'DOCUMENT', pcMayDecide: false })).toBe(true);
    // in-house only on a code a PC named: the PC on the booking may still say otherwise
    expect(insuranceDecidedByDocuments({ decidedBy: 'DOCUMENT', pcMayDecide: true })).toBe(false);
    expect(insuranceDecidedByDocuments({ decidedBy: 'PC', pcMayDecide: true })).toBe(false);
    expect(insuranceDecidedByDocuments({ decidedBy: 'UNCONFIRMED', pcMayDecide: true })).toBe(false);
    // a server that does not say keeps the choice open
    expect(insuranceDecidedByDocuments({ decidedBy: 'DOCUMENT' })).toBe(false);
  });

  it('says what the premium does in the deal', () => {
    expect(insurancePremiumText({ source: 'SELF' })).toBe('Self: premium not in the deal');
    expect(insurancePremiumText({ source: 'INHOUSE', inDeal: true })).toBe('Inhouse: premium in the deal');
    expect(insurancePremiumText({ source: 'INHOUSE', inDeal: false })).toContain('Not confirmed in-house');
  });
});
