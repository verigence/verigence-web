import { hrRawRequest, hrRequest } from './client';

/**
 * Attendance and reimbursement registers for a week, a month or chosen dates (product owner,
 * 2 Dec 2026). Team Leads, Project Managers and Executives see their projects; HR, System Admin and
 * the CEO see everyone. Only a Project Manager or Executive (their projects), HR and System Admin may download:
 * `canDownload` says so, and the server refuses everyone else.
 */

export interface RegisterProject {
  projectCode: string;
  projectName: string | null;
}

export interface RegisterDay {
  date: string;
  /** P, HD, NC, WA, PL, CO, BL, UL, LA, A, SW, SS, WO, H, WS, WH, NI, "-", "x/y" halves, or "" (not yet). */
  code: string;
  meaning: string;
  minutes: number;
  note: string | null;
}

export interface RegisterTotals {
  eligibleDays: number;
  daysWorked: number;
  workedOnWorkingDays: number;
  /** Sundays worked in a swap: counted in place of the swap day. */
  workedOnOffDays: number;
  /** Other Sundays/holidays worked: comp-off, never counted as an extra day. */
  compOffDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  leaveAppliedDays: number;
  waitingDays: number;
  swapDays: number;
  attendanceDays: number;
  minutes: number;
  averageMinutes: number | null;
}

export interface RegisterPerson {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designation: string | null;
  projects: RegisterProject[];
  joined: string | null;
  lastDay: string | null;
  totals: RegisterTotals;
  days: RegisterDay[];
}

export interface RegisterSwap {
  sunday: string;
  swapDay: string;
  groupSize: number;
  employees: Array<{ employeeId: string; employeeCode: string; employeeName: string }>;
}

export interface AttendanceRegister {
  from: string;
  to: string;
  countedTo: string;
  days: string[];
  canDownload: boolean;
  projects: RegisterProject[];
  legend: Array<{ code: string; meaning: string }>;
  swaps: RegisterSwap[];
  people: RegisterPerson[];
}

export interface ClaimTotals {
  count: number;
  claimed: number;
  approved: number;
  paid: number;
  waiting: number;
  rejected: number;
}

export interface ClaimsRegisterPerson {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  projects: string;
  projectCodes: string[];
  totals: ClaimTotals;
  byCategory: Record<string, number>;
}

export interface ClaimsRegisterLine {
  claimId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  projects: string;
  expenseDate: string;
  category: string;
  categoryLabel: string;
  description: string | null;
  distanceKm: number | null;
  amount: number;
  status: string;
  waitingFor: string | null;
  payrollMonth: string;
  receipts: number;
  submittedAt: string;
}

export interface ClaimsRegister {
  from: string;
  to: string;
  canDownload: boolean;
  projects: RegisterProject[];
  categories: Array<{ code: string; label: string }>;
  summary: ClaimTotals;
  people: ClaimsRegisterPerson[];
  claims: ClaimsRegisterLine[];
}

const base = '/hr/v1/registers';

function query(from: string, to: string, projectCode?: string, extra?: Record<string, string>): string {
  const q = new URLSearchParams({ from, to, ...(extra ?? {}) });
  if (projectCode) q.set('projectCode', projectCode);
  return q.toString();
}

export const getAttendanceRegister = (token: string, from: string, to: string, projectCode?: string) =>
  hrRequest<AttendanceRegister>(`${base}/attendance?${query(from, to, projectCode)}`, { accessToken: token, timeoutMs: 60_000 });

export const getClaimsRegister = (token: string, from: string, to: string, projectCode?: string) =>
  hrRequest<ClaimsRegister>(`${base}/claims?${query(from, to, projectCode)}`, { accessToken: token, timeoutMs: 60_000 });

/** The .xlsx as a blob (it needs the caller's token, so it cannot be a plain link). */
export async function fetchAttendanceRegisterFile(token: string, from: string, to: string, projectCode?: string): Promise<Blob> {
  const response = await hrRawRequest(`${base}/attendance/download?${query(from, to, projectCode)}`, { accessToken: token, timeoutMs: 120_000 });
  return response.blob();
}

export async function fetchClaimsRegisterFile(token: string, from: string, to: string, projectCode?: string): Promise<Blob> {
  const response = await hrRawRequest(`${base}/claims/download?${query(from, to, projectCode)}`, { accessToken: token, timeoutMs: 120_000 });
  return response.blob();
}
