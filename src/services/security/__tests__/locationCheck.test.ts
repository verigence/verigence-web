import { afterEach, describe, expect, it, vi } from 'vitest';

const locate = vi.hoisted(() => vi.fn());
vi.mock('../../device/location', () => ({ locationForSecurity: locate }));

import { loginErrorMessage, loginHuman, resumeHuman } from '../auth';

const device = { deviceId: 'd', deviceType: 'WEB' } as unknown as Parameters<typeof loginHuman>[2];
const place = { latitude: 30.7, longitude: 76.7, accuracyM: 30 };
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function security(...answers: Response[]) {
  const sent: Array<Record<string, unknown>> = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return answers.shift()!;
  }));
  return sent;
}

describe('registered-location check at sign-in', () => {
  afterEach(() => { vi.unstubAllGlobals(); locate.mockReset(); });

  it('sends no location for someone it is not on for', async () => {
    const sent = security(answer(200, { accessToken: 'a' }));
    await loginHuman('a@b.test', 'pw', device);
    expect(sent).toEqual([{ identifier: 'a@b.test', password: 'pw', device }]);
    expect(locate).not.toHaveBeenCalled();
  });

  it('asks the device once when Security asks, also when reopening', async () => {
    locate.mockResolvedValue(place);
    let sent = security(answer(403, { code: 'LOCATION_REQUIRED' }), answer(200, { accessToken: 'a' }));
    await loginHuman('a@b.test', 'pw', device);
    expect(sent[1]).toMatchObject({ location: place, locationAsked: true });
    locate.mockResolvedValue(null);
    sent = security(answer(403, { code: 'LOCATION_REQUIRED' }), answer(200, { accessToken: 'a' }));
    await resumeHuman(device, 'token');
    expect(sent[1]).toMatchObject({ rememberToken: 'token', location: null, locationAsked: true });
  });

  it('says why another location is refused, and does not ask again', async () => {
    locate.mockResolvedValue(place);
    const sent = security(answer(403, { code: 'LOCATION_REQUIRED' }), answer(403, { code: 'LOCATION_NOT_REGISTERED' }));
    const error = await loginHuman('a@b.test', 'pw', device).catch((e: unknown) => e);
    expect(loginErrorMessage(error)).toBe('You are not logging in from your registered location.');
    expect(sent).toHaveLength(2);
  });
});
