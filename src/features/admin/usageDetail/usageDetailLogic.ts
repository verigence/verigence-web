import type { UsagePerson, UsageSignIn } from '../../../services/security/usageDetail';

const PLATFORM: Record<string, string> = {
  WINDOWS: 'Windows', MACOS: 'Mac', LINUX: 'Linux', ANDROID: 'Android', IOS: 'iPhone / iPad',
};

export const platformLabel = (platform: string | null | undefined): string =>
  (platform ? PLATFORM[platform] ?? platform : 'Not known');

const isOn = (p: UsagePerson) => p.enabled || p.locationCheck;

/** People matching the search; those with something switched on come first, then A to Z. */
export function shownPeople(people: readonly UsagePerson[], search: string, onlyOn: boolean): UsagePerson[] {
  const needle = search.trim().toLowerCase();
  return people
    .filter((p) => (!onlyOn || isOn(p))
      && (!needle || p.name.toLowerCase().includes(needle) || p.email.toLowerCase().includes(needle)))
    .sort((a, b) => Number(isOn(b)) - Number(isOn(a)) || a.name.localeCompare(b.name));
}

export const SWITCH_WINDOW_MINUTES = 15;

/**
 * Times a sign-in came from another address than the one before it, within 15 minutes: two computers or phones in
 * use together, or a shared login. A fact to look at, not a finding.
 */
export function quickAddressChanges(signIns: readonly UsageSignIn[]): number {
  const ok = signIns.filter((s) => s.outcome === 'SUCCESS' && s.ip)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return ok.filter((s, i) => i > 0 && s.ip !== ok[i - 1].ip
    && Date.parse(s.at) - Date.parse(ok[i - 1].at) <= SWITCH_WINDOW_MINUTES * 60_000).length;
}

/** "30.7046, 76.7179" as Google Maps copies it; null when it is not a latitude and a longitude. */
export function parseLatLong(value: string): { latitude: number; longitude: number } | null {
  const match = /^\s*\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?\s*$/.exec(value);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

export const metresText = (metres: number | null | undefined): string => {
  if (metres === null || metres === undefined) return '—';
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(metres < 10_000 ? 1 : 0)} km`;
};
