import { formatInr, humanizeKey } from '../workspace/p2Format';

/** Money for a comparison table: a missing value is "—", never ₹0. */
export function money(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return formatInr(value);
}

/** Signed variance, e.g. "+₹5,000" / "−₹2,000"; zero is "—". */
export function signedMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount === 0) return '—';
  return `${amount > 0 ? '+' : '−'}${formatInr(Math.abs(amount))}`;
}

/** A balance (payable less received) in words (2026-11-03): "₹1,858 excess
 * received" when the customer paid more, "₹5,000 due" when less, "Settled"
 * at nil -- never a bare minus sign the reader has to decode. */
export function balanceText(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  if (amount === 0) return 'Settled';
  return amount > 0 ? `${formatInr(amount)} due` : `${formatInr(Math.abs(amount))} excess received`;
}

/** The receipts the Payments tab lists: only what is counted (product owner
 * 2026-11-26: "lets show what is being counted"). A copy of a receipt already
 * on file, a removed document and a receipt taken out as another customer's
 * count nothing; they are not listed. */
export function countedReceipts<T extends { counted: boolean }>(items: T[]): T[] {
  return items.filter((item) => item.counted);
}

/** One line for the receipts on file that are not listed because they count
 * nothing, by why; null when every receipt on file is counted. */
export function notCountedLine(items: { counted: boolean; duplicateOf?: string | null }[]): string | null {
  const left = items.filter((item) => !item.counted);
  if (!left.length) return null;
  const copies = left.filter((item) => item.duplicateOf).length;
  const other = left.length - copies;
  const parts = [
    copies ? `${copies} ${copies === 1 ? 'copy' : 'copies'} of a receipt already listed` : null,
    other ? `${other} removed or not this customer's` : null,
  ].filter(Boolean);
  return `Not listed, not counted: ${parts.join(' · ')}.`;
}

export function varianceTone(value: string | number | null | undefined, kind: 'charge' | 'discount' = 'charge'): string {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount) || amount === 0) return '';
  // A charge below standard or a discount above entitlement costs the dealer.
  const adverse = kind === 'charge' ? amount < 0 : amount > 0;
  return adverse ? 'is-adverse' : 'is-favourable';
}

export const FLAG_LABELS: Record<string, string> = {
  BOOKING_VS_BILLED: 'Booking ≠ billed',
  BILLED_VS_LEDGER: 'Billed ≠ ledger',
  ABOVE_STANDARD: 'Above standard',
  BELOW_STANDARD: 'Below standard',
  OVER_ENTITLEMENT: 'More than entitled',
  UNDER_ENTITLEMENT: 'Less than entitled',
  NOT_INVOICED: 'Not invoiced',
  NOT_ON_STATEMENT: 'Not on the NDC',
  SCRAPPAGE_CONCESSION: 'Scrappage concession',
  SCRAPPAGE_COD_MISSING: 'Certificate of Deposit missing',
  FASTAG_NOT_ON_NDC: 'Not on the NDC: from the invoice',
  INVOICES_DISAGREE: 'Documents disagree',
  AWAITING_DOCUMENT: 'Awaiting document',
  BENEFIT_NOT_NAMED: 'Benefit not named',
};

/** A discount line's judgment when it is neither within nor plainly above / below its entitlement
 *  (2026-11-29): said on the Deal in the words the Excess discount list uses. */
export const VERDICT_LABELS: Record<string, string> = {
  ENTITLEMENT_UNKNOWN: 'Entitlement not known',
  OVER_UNLESS_INHOUSE: 'Excess unless insurance was in-house',
  READING_IN_DOUBT: 'Excess, not confirmed',
  NOT_JUDGED: 'Not judged yet',
};

/** Why the line was judged as it was, as a sentence; null when there is nothing to add. */
export function verdictNote(verdict: { status: string; reason?: string | null } | null | undefined): string | null {
  const reason = verdict?.reason?.trim();
  if (!verdict || !reason) return null;
  const text = reason.charAt(0).toUpperCase() + reason.slice(1);
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

export const CONTROL_STATUS: Record<string, { label: string; tone: string }> = {
  FAIL: { label: 'Issue', tone: 'danger' },
  ERROR_TERMINAL: { label: 'Could not run', tone: 'danger' },
  RETRY_PENDING: { label: 'Retrying', tone: 'progress' },
  WAITING_FOR_FACTS: { label: 'Waiting', tone: 'neutral' },
  PASS: { label: 'Passed', tone: 'success' },
  NOT_APPLICABLE: { label: 'Not applicable', tone: 'neutral' },
};

const EVENT_LABELS: Record<string, string> = {
  DOCUMENT_READY: 'Document read',
  DOCUMENT_SETTLED: 'Document settled',
  STAGE_CHANGED: 'Stage changed',
  CONTROL_CHANGED: 'Check result changed',
  FIELD_CORRECTED: 'Value corrected',
  FIELD_CONFIRMED: 'Value confirmed',
  UPLOAD_ACCEPTED: 'Upload received',
  UPLOAD_DUPLICATE: 'Upload ignored: same file as an earlier upload',
  VEHICLE_PHOTO_ADDED: 'Vehicle photo added',
  VEHICLE_PHOTO_REMOVED: 'Vehicle photo removed',
  DOCUMENT_REMOVED: 'Document removed',
  TASK_RAISED: 'Task raised',
  TASK_VERIFIED: 'Task verified',
};

export function eventLabel(type: string): string {
  return EVENT_LABELS[type] ?? humanizeKey(type);
}

export function recordValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.map(recordValue).join(', ') : '—';
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)
      .map(([k, v]) => (v === true ? humanizeKey(k) : `${humanizeKey(k)}: ${recordValue(v)}`))
      .join(', ') || '—';
  }
  return String(value);
}

const DATE_KEYS = /(_at|_at_utc|_date)$/;

export function recordField(key: string, value: unknown): string {
  if (value && typeof value === 'string' && DATE_KEYS.test(key)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
    }
  }
  if (/amount|premium|_value$|^value$|variance|_gap$/.test(key) && value !== null && value !== undefined && value !== '' && !Number.isNaN(Number(value))) {
    return money(value as string);
  }
  return recordValue(value);
}

/** Product owner 2026-11-04: a figure from a Tally / DMS invoice is shown with a "*" in the NDC /
 * cost sheet column; a discount so marked is not counted (discounts come from the NDC / cost sheet). */
export function fromInvoice(row: { billed: string | null; billedFrom?: string | null }): boolean {
  return row.billed !== null && row.billedFrom === 'invoice';
}

/** The NDC-not-read notice (2026-11-04): which copies, and the totals they print. */
export function statementNotReadText(unread: { title?: string | null; printed: Record<string, string> }[] | undefined): string | null {
  if (!unread?.length) return null;
  const what = unread.map((u) => {
    const totals = Object.entries(u.printed).map(([k, v]) => `${k.replace(/_/g, ' ')} ${money(v)}`).join(', ');
    return `${u.title || 'NDC'}${totals ? ` (prints ${totals})` : ''}`;
  }).join('; ');
  return `NDC on file but not read: ${what}. None of its rows was read, so the figures below are from the invoice (*) and no discount counts. A task has been raised to have it read.`;
}

/** Documents on file whose key figures were not read (2026-11-04), one line each. */
export function figuresNotReadLines(
  documents: { document: string; pageNumber?: number | null; missing: string[] }[] | undefined,
): string[] {
  return (documents ?? []).map((d) => `${d.document}${d.pageNumber ? ` (page ${d.pageNumber})` : ''}: ${d.missing.join(', ')}`);
}
