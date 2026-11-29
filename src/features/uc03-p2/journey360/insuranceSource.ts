import type { P2DealInsurance } from '../../../services/audit-core/uc03P2';

/** How the deal's insurance source was decided (product owner rule 2026-10-27). */
export function insuranceDecidedText(insurance: Pick<P2DealInsurance, 'decidedBy'>): string {
  switch (insurance.decidedBy) {
    case 'PC': return ' · confirmed by PC';
    case 'DOCUMENT': return ' · shown by the documents';
    case 'UNCONFIRMED': return ' · not confirmed: PC task raised';
    default: return ' · assumed';
  }
}

/** The documents decide before the PC (product owner 2026-11-29): once one does,
 *  the Deal tab shows the decision and offers no other answer. An older server
 *  that does not say (`pcMayDecide` absent) keeps the choice open. */
export function insuranceDecidedByDocuments(insurance: Pick<P2DealInsurance, 'decidedBy' | 'pcMayDecide'>): boolean {
  return insurance.decidedBy === 'DOCUMENT' && insurance.pcMayDecide === false;
}

/** What the premium does in the deal, in the words the Deal tab has always used. */
export function insurancePremiumText(insurance: Pick<P2DealInsurance, 'source' | 'inDeal'>): string {
  if (insurance.source === 'SELF') return 'Self: premium not in the deal';
  return insurance.inDeal === false ? 'Not confirmed in-house: premium not in the deal until confirmed' : 'Inhouse: premium in the deal';
}
