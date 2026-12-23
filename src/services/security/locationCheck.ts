/**
 * Registered-location check per person, kept by Security (product owner, 23 Dec 2026). Off for everyone by default;
 * SuperAdmin switches it on person by person and says where they may sign in from.
 */

import { securityEndpoint } from './auth';

export type LocationResult = 'ALLOWED' | 'RECORDED' | 'ELSEWHERE' | 'UNCLEAR' | 'NO_LOCATION';

export interface RegisteredLocation {
  locationId: string;
  label: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  addedAt: string;
}

export interface LocationAttempt {
  at: string;
  result: LocationResult;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  distanceM: number | null;
  ip: string | null;
}

export interface LocationCheck {
  enabled: boolean;
  enabledAt: string | null;
  locations: RegisteredLocation[];
  attempts: LocationAttempt[];
}

export interface NewLocation {
  label: string;
  latitude: number;
  longitude: number;
  radiusM: number;
}

async function call(accessToken: string, userId: string, method: string, path = '', body?: unknown): Promise<LocationCheck> {
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(securityEndpoint(`/security/v1/admin/location-check/users/${encodeURIComponent(userId)}${path}`), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const payload: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const detail = (payload as { detail?: unknown } | undefined)?.detail;
    throw new Error(typeof detail === 'string' && detail ? detail : 'That did not work. Please try again.');
  }
  return payload as LocationCheck;
}

export const getLocationCheck = (accessToken: string, userId: string) => call(accessToken, userId, 'GET');
export const setLocationCheck = (accessToken: string, userId: string, enabled: boolean) => call(accessToken, userId, 'PUT', '', { enabled });
export const addRegisteredLocation = (accessToken: string, userId: string, place: NewLocation) => call(accessToken, userId, 'POST', '/locations', place);
export const removeRegisteredLocation = (accessToken: string, userId: string, locationId: string) =>
  call(accessToken, userId, 'DELETE', `/locations/${encodeURIComponent(locationId)}`);
