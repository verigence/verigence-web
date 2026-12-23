import { describe, expect, it } from 'vitest';

import type { UsagePerson, UsageSignIn } from '../../../../services/security/usageDetail';
import { metresText, parseLatLong, platformLabel, quickAddressChanges, shownPeople } from '../usageDetailLogic';

const person = (name: string, enabled = false): UsagePerson => ({
  userId: name, name, email: `${name.toLowerCase()}@x.test`, roles: [], enabled, enabledAt: null, enabledBy: null, locationCheck: false,
});
const signIn = (at: string, ip: string, outcome: 'SUCCESS' | 'FAILED' = 'SUCCESS'): UsageSignIn => ({
  at: `2026-12-22T${at}:00Z`, ip, outcome, reason: null, deviceType: 'WEB', platform: 'WINDOWS', appVersion: null,
});

describe('usage detail', () => {
  it('lists the people it is on for first, and filters', () => {
    const people = [person('Bina'), person('Zed', true), person('Asha')];
    expect(shownPeople(people, '', false).map((p) => p.name)).toEqual(['Zed', 'Asha', 'Bina']);
    expect(shownPeople(people, 'bin', false).map((p) => p.name)).toEqual(['Bina']);
    expect(shownPeople(people, '', true).map((p) => p.name)).toEqual(['Zed']);
  });

  it('counts address changes only when they are close together and signed in', () => {
    expect(quickAddressChanges([
      signIn('11:21', 'a'), signIn('11:03', 'a'), signIn('11:06', 'b'), signIn('11:08', 'a'),
      signIn('11:09', 'c', 'FAILED'), signIn('15:00', 'b'),
    ])).toBe(2);
  });

  it('names platforms and never hides an unknown one', () => {
    expect([platformLabel('MACOS'), platformLabel('TIZEN'), platformLabel(null)]).toEqual(['Mac', 'TIZEN', 'Not known']);
  });

  it('reads a place copied from Google Maps', () => {
    expect(parseLatLong('30.7046, 76.7179')).toEqual({ latitude: 30.7046, longitude: 76.7179 });
    expect(parseLatLong('(30.7046, 76.7179)')).toEqual({ latitude: 30.7046, longitude: 76.7179 });
    expect([parseLatLong('Mohali'), parseLatLong('99, 10'), parseLatLong('30.7')]).toEqual([null, null, null]);
    expect([metresText(431.6), metresText(2340), metresText(231_900), metresText(null)]).toEqual(['432 m', '2.3 km', '232 km', '—']);
  });
});
