/** What the month's deliveries hold besides Inscope and Outscope: MR / Lease / Bulk, and those with no Deal Type yet. */
export function dealTypeRest(other: number, notSet: number): string {
  const parts = [other ? `${other} MR / Lease / Bulk` : '', notSet ? `${notSet} with no Deal Type yet` : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Every delivery has its Deal Type';
}
