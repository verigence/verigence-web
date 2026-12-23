/** SuperAdmin report from Security: who tried to sign in, who got in, who has the Android app. */

import type { DeviceUsed } from '../../features/admin/deviceText';

const securityBaseUrl = (import.meta.env.VITE_SECURITY_BASE_URL?.trim() ?? '').replace(/\/$/, '');

export type LoginState = 'APP_SIGNED_IN' | 'DOWNLOADED' | 'WEB_ONLY' | 'TRIED_FAILED' | 'NOT_TRIED';

export interface LoginPerson {
  userId: string;
  name: string;
  email: string;
  userStatus: string;
  isEmployee: boolean;
  state: LoginState;
  loginsOk: number;
  loginsFailed: number;
  appLogins: number;
  webLogins: number;
  firstLoginAt: string | null;
  lastLoginAt: string | null;
  lastAttemptAt: string | null;
  lastOutcome: 'SUCCESS' | 'FAILED' | null;
  lastReason: string | null;
  /** Of the web sign-ins, those from a phone's browser. */
  phoneWebLogins?: number;
  /** Reopened with "Keep me signed in", no password; counted from when this went live (Dec 2026). */
  opens?: number;
  appOpens?: number;
  /** The last sign of them: a sign-in, a reopening or an open session renewed. */
  lastSeenAt?: string | null;
  lastAppSeenAt?: string | null;
  /** Their last 5 logins with the device used, newest first (product owner, 23 Dec 2026). */
  recentLogins?: RecentLogin[];
  /** What their app last reported, signing in or reopening: what they are running. */
  appVersion: string | null;
  downloads: number;
  firstDownloadAt: string | null;
  lastDownloadAt: string | null;
  /** The version their most recent download handed out (2026-10-30). */
  lastDownloadVersion: string | null;
  /** Their last 20 downloads, newest first. */
  downloadHistory: Array<{ at: string | null; version: string | null }>;
}

export interface RecentLogin extends DeviceUsed {
  at: string | null;
  how: 'SIGN_IN' | 'REOPENED';
}

interface UnknownAttempt {
  identifier: string;
  attempts: number;
  lastAt: string | null;
}

export interface LoginActivityReport {
  people: LoginPerson[];
  unknown: UnknownAttempt[];
}

export async function getLoginActivity(accessToken: string): Promise<LoginActivityReport> {
  const response = await fetch(`${securityBaseUrl}/security/v1/admin/login-activity`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });
  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const detail = (payload as { detail?: unknown } | undefined)?.detail;
    throw new Error(typeof detail === 'string' && detail ? detail : 'The report could not be loaded. Please try again.');
  }
  return payload as LoginActivityReport;
}
