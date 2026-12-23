import {
  ensureCorrelationHeader,
  responseCorrelationId,
} from '../../observability/correlation';
import type { VerigenceDeviceContext } from '../device/identity';
import { locationForSecurity, type SecurityLocation } from '../device/location';

export interface HumanLoginResponse {
  accessToken: string;
  expiresAtUtc: string;
  actorType: 'USER';
  isSuperAdmin: boolean;
  sessionId: string;
  deviceId: string;
}

export interface HumanRememberResponse {
  remembered: true;
  rememberToken?: string | null;
  rememberExpiresAtUtc: string;
}

export interface HumanResumeResponse extends HumanLoginResponse, HumanRememberResponse {}

interface SecurityProblem {
  code?: string;
  title?: string;
  detail?: string | null;
  status?: number;
  correlationId?: string | null;
}

export class SecurityLoginError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly correlationId?: string;

  constructor(
    message: string,
    status: number,
    code?: string,
    correlationId?: string,
  ) {
    super(message);
    this.name = 'SecurityLoginError';
    this.status = status;
    this.code = code;
    this.correlationId = correlationId;
  }
}

const configuredSecurityBaseUrl = import.meta.env.VITE_SECURITY_BASE_URL?.trim();
const securityBaseUrl = configuredSecurityBaseUrl?.replace(/\/$/, '') ?? '';

export function securityEndpoint(path: string): string {
  return `${securityBaseUrl}${path}`;
}

async function readPayload(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('json')) {
    return response.json().catch(() => undefined);
  }
  return response.text().catch(() => undefined);
}

function problemFrom(payload: unknown): SecurityProblem | undefined {
  return typeof payload === 'object' && payload !== null
    ? payload as SecurityProblem
    : undefined;
}

function errorFrom(
  response: Response,
  payload: unknown,
  fallbackCorrelationId?: string,
): SecurityLoginError {
  const problem = problemFrom(payload);
  const message =
    (typeof problem?.detail === 'string' && problem.detail) ||
    (typeof problem?.title === 'string' && problem.title) ||
    (typeof payload === 'string' && payload) ||
    'Sign in could not be completed.';
  const correlationId = typeof problem?.correlationId === 'string'
    ? problem.correlationId
    : responseCorrelationId(response, fallbackCorrelationId);

  return new SecurityLoginError(
    message,
    response.status,
    typeof problem?.code === 'string' ? problem.code : undefined,
    correlationId,
  );
}

function connectivityError(correlationId: string): SecurityLoginError {
  return new SecurityLoginError(
    'Sign in service could not be reached.',
    0,
    'SECURITY_UPSTREAM_UNAVAILABLE',
    correlationId,
  );
}

export async function securityFetch(
  input: RequestInfo | URL,
  init: RequestInit,
): Promise<{ response: Response; correlationId: string }> {
  const headers = new Headers(init.headers);
  const correlationId = ensureCorrelationHeader(headers);
  try {
    return {
      response: await fetch(input, { ...init, headers }),
      correlationId,
    };
  } catch {
    throw connectivityError(correlationId);
  }
}

type AskedLocation = { location: SecurityLocation | null; locationAsked: true };

/**
 * The registered-location check (product owner, 23 Dec 2026) is on only for the people SuperAdmin chose. For them
 * Security answers LOCATION_REQUIRED; the device is then asked where it is and the call is made once more with it.
 * Everyone else signs in and reopens exactly as before, and no location is sent for them.
 */
async function withLocationIfAsked<T>(call: (asked?: AskedLocation) => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (!(error instanceof SecurityLoginError) || error.code !== 'LOCATION_REQUIRED') throw error;
    return call({ location: await locationForSecurity(), locationAsked: true });
  }
}

export function loginHuman(identifier: string, password: string, device: VerigenceDeviceContext): Promise<HumanLoginResponse> {
  return withLocationIfAsked((asked) => postLogin(identifier, password, device, asked));
}

async function postLogin(
  identifier: string,
  password: string,
  device: VerigenceDeviceContext,
  asked?: AskedLocation,
): Promise<HumanLoginResponse> {
  const { response, correlationId } = await securityFetch(securityEndpoint('/security/v1/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password, device, ...asked }),
    cache: 'no-store',
  });
  const payload = await readPayload(response);

  if (!response.ok) throw errorFrom(response, payload, correlationId);
  return payload as HumanLoginResponse;
}

export async function refreshHuman(accessToken: string): Promise<HumanLoginResponse> {
  const { response, correlationId } = await securityFetch(securityEndpoint('/security/v1/auth/refresh'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });
  const payload = await readPayload(response);

  if (!response.ok) throw errorFrom(response, payload, correlationId);
  return payload as HumanLoginResponse;
}

export async function rememberHuman(
  accessToken: string,
  device: VerigenceDeviceContext,
): Promise<HumanRememberResponse> {
  const { response, correlationId } = await securityFetch(securityEndpoint('/security/v1/auth/remember'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ device }),
    cache: 'no-store',
    credentials: 'include',
  });
  const payload = await readPayload(response);

  if (!response.ok) throw errorFrom(response, payload, correlationId);
  return payload as HumanRememberResponse;
}

export function resumeHuman(device: VerigenceDeviceContext, rememberToken?: string): Promise<HumanResumeResponse> {
  return withLocationIfAsked((asked) => postResume(device, rememberToken, asked));
}

async function postResume(
  device: VerigenceDeviceContext,
  rememberToken?: string,
  asked?: AskedLocation,
): Promise<HumanResumeResponse> {
  const { response, correlationId } = await securityFetch(securityEndpoint('/security/v1/auth/resume'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device, rememberToken, ...asked }),
    cache: 'no-store',
    credentials: 'include',
  });
  const payload = await readPayload(response);

  if (!response.ok) throw errorFrom(response, payload, correlationId);
  return payload as HumanResumeResponse;
}

export async function logoutHuman(
  device: VerigenceDeviceContext,
  rememberToken?: string,
): Promise<void> {
  const { response, correlationId } = await securityFetch(securityEndpoint('/security/v1/auth/logout'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device, rememberToken }),
    cache: 'no-store',
    credentials: 'include',
    keepalive: true,
  });
  if (response.ok) return;
  const payload = await readPayload(response);
  throw errorFrom(response, payload, correlationId);
}

export function loginErrorMessage(error: unknown): string {
  if (!(error instanceof SecurityLoginError)) {
    return 'Sign in could not be completed. Please try again.';
  }

  switch (error.code) {
    case 'AUTH_TOKEN_INVALID':
      return 'Email or password is incorrect.';
    case 'APP_UPDATE_REQUIRED':
      // Security writes which version is needed and where to download it.
      return error.message || 'This version of the Verigence app can no longer be used. Download the latest app.';
    case 'ACCESS_BLOCKED':
      // Security says why (approvals past the Monday 09:00 deadline) and that SuperAdmin restores it.
      return error.message && !/^Verigence access is paused$/i.test(error.message)
        ? error.message
        : 'Your Verigence access is paused. Ask SuperAdmin to restore it.';
    case 'LOCATION_NOT_REGISTERED':
      return 'You are not logging in from your registered location.';
    case 'LOCATION_REQUIRED':
    case 'LOCATION_UNCLEAR':
      return error.message || 'Your location could not be confirmed. Turn on location and Wi-Fi on this device, then try again.';
    case 'SYSTEM_CLOSED':
      // Shut for the night (or by SuperAdmin): Security says until when it opens.
      return error.message || 'Verigence is closed for now. It opens by itself at 8:00 am.';
    case 'USER_NOT_ONBOARDED':
      return 'This account is not registered with Verigence.';
    case 'USER_PENDING_APPROVAL':
      return 'Your Verigence activation is pending administrator approval.';
    case 'USER_NOT_ACTIVE':
    case 'PRINCIPAL_NOT_ACTIVE':
      return 'Your Verigence account is not active.';
    case 'IDENTITY_PROVIDER_UNAVAILABLE':
    case 'SECURITY_UPSTREAM_UNAVAILABLE':
      return 'Sign in is temporarily unavailable. Please try again.';
    default:
      return error.status >= 500
        ? 'Sign in is temporarily unavailable. Please try again.'
        : 'Sign in could not be completed. Please check your details and try again.';
  }
}
