import { mondayOf, shiftDays } from '../attendance/calendarFormat';

/** Week (Monday to Sunday), calendar month, or chosen dates. */
export type PeriodKind = 'week' | 'month' | 'custom';

export const REGISTER_MAX_DAYS = 93;

export interface Period {
  from: string;
  to: string;
}

function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, '0')}`;
}

/** The week or month holding `anchor`; chosen dates are taken as they are. */
export function periodFor(kind: PeriodKind, anchor: string, custom: Period): Period {
  if (kind === 'week') {
    const from = mondayOf(anchor);
    return { from, to: shiftDays(from, 6) };
  }
  if (kind === 'month') {
    const month = anchor.slice(0, 7);
    return { from: `${month}-01`, to: monthEnd(month) };
  }
  return custom;
}

/** The week or month before or after: the anchor moves by a week or to the same day of the next month. */
export function stepAnchor(kind: PeriodKind, anchor: string, direction: -1 | 1): string {
  if (kind === 'week') return shiftDays(mondayOf(anchor), 7 * direction);
  const [y, m] = anchor.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + direction, 1));
  return target.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000) + 1;
}

/** What is wrong with the chosen period, in words, or '' when it can be asked for. */
export function periodProblem(period: Period, today: string): string {
  if (!period.from || !period.to) return 'Choose both dates.';
  if (period.to < period.from) return 'The end date is before the start date.';
  if (period.from > today) return 'The period cannot start in the future.';
  if (daysBetween(period.from, period.to) > REGISTER_MAX_DAYS) return `Choose at most ${REGISTER_MAX_DAYS} days at a time.`;
  return '';
}

export function periodLabel(kind: PeriodKind, period: Period): string {
  const fmt = (d: string, withYear: boolean) => {
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day).toLocaleDateString('en-IN', withYear ? { day: '2-digit', month: 'short', year: 'numeric' } : { day: '2-digit', month: 'short' });
  };
  if (kind === 'month') {
    const [y, m] = period.from.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }
  return `${fmt(period.from, false)} to ${fmt(period.to, true)}`;
}

export function registerFileName(kind: 'attendance' | 'reimbursement', period: Period, projectCode?: string): string {
  const project = projectCode ? `-${projectCode.replace(/[^A-Za-z0-9_-]+/g, '_')}` : '';
  return `${kind}-register-${period.from}-to-${period.to}${project}.xlsx`;
}

/** The Carbon tag colour of a register code ("HD/PL" takes its first half's). */
export function codeTag(code: string): string {
  const head = code.split('/')[0];
  switch (head) {
    case 'P':
    case 'SS':
      return 'green';
    case 'WS':
    case 'WH':
      return 'blue';
    case 'HD':
    case 'NC':
      return 'magenta';
    case 'WA':
      return 'warm-gray';
    case 'A':
    case 'UL':
      return 'red';
    case 'LA':
      return 'purple';
    case 'PL':
    case 'CO':
    case 'BL':
      return 'teal';
    case 'SW':
      return 'purple';
    case 'WO':
    case 'H':
      return 'cool-gray';
    default:
      return 'outline';
  }
}

/** 1, 0.5, 12.5: whole numbers without a decimal. */
export function formatDays(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
