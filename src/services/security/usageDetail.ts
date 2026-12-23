/**
 * Usage detail per person, kept by Security (product owner, 23 Dec 2026): for the people SuperAdmin switches it on
 * for, the addresses (IPs) they use Verigence from and their sign-ins. Off for everyone by default. SuperAdmin only.
 */

import type { DeviceUsed } from '../../features/admin/deviceText';

const securityBaseUrl = (import.meta.env.VITE_SECURITY_BASE_URL?.trim() ?? '').replace(/\/$/, '');
const BASE = '/security/v1/admin/usage-detail';

export interface UsagePerson {
  userId: string;
  name: string;
  email: string;
  roles: string[];
  enabled: boolean;
  enabledAt: string | null;
  enabledBy: string | null;
  /** The registered-location check is on for this person (its own switch). */
  locationCheck: boolean;
}

export interface UsageAddress {
  ip: string;
  signIns: number;
  daysSeen: number;
  platforms: string[];
  firstSeenAt: string;
  lastSeenAt: string;
  /** Other people who have ever signed in from it: an office line has many, a home or phone line none. */
  otherPeople: number;
}

/** "Keep me signed in": reopened without a password. One a day for each device. */
export interface UsageOpen extends DeviceUsed {
  day: string;
  times: number;
  firstAt: string;
  lastAt: string;
}

export interface UsageSignIn extends DeviceUsed {
  at: string;
  outcome: 'SUCCESS' | 'FAILED';
  reason: string | null;
  ip: string | null;
}

export interface UsageReport {
  person: UsagePerson;
  from: string;
  to: string;
  addresses: UsageAddress[];
  signIns: UsageSignIn[];
  opens?: UsageOpen[];
  projects: Array<{ tenantId: string; name: string; role: string }>;
}

async function call<T>(accessToken: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${securityBaseUrl}${BASE}${path}`, {
    method: body === undefined ? 'GET' : 'PUT',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const detail = (payload as { detail?: unknown } | undefined)?.detail;
    throw new Error(typeof detail === 'string' && detail ? detail : 'That did not work. Please try again.');
  }
  return payload as T;
}

export const getUsagePeople = (accessToken: string) =>
  call<{ people: UsagePerson[] }>(accessToken, '').then((r) => r.people);

export const setUsageDetail = (accessToken: string, userId: string, enabled: boolean) =>
  call<{ userId: string; enabled: boolean }>(accessToken, `/users/${encodeURIComponent(userId)}`, { enabled });

export const getUsageReport = (accessToken: string, userId: string, from: string, to: string) =>
  call<UsageReport>(accessToken, `/users/${encodeURIComponent(userId)}/report?${new URLSearchParams({ from, to })}`);
