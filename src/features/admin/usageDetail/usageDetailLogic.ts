import type { UsagePerson, UsageSignIn } from '../../../services/security/usageDetail';

const PLATFORM: Record<string, string> = {
  WINDOWS: 'Windows', MACOS: 'Mac', LINUX: 'Linux', ANDROID: 'Android', IOS: 'iPhone / iPad',
};

export const platformLabel = (platform: string | null | undefined): string =>
  (platform ? PLATFORM[platform] ?? platform : 'Not known');

/** People matching the search; those with usage detail on come first, then A to Z. */
export function shownPeople(people: readonly UsagePerson[], search: string, onlyOn: boolean): UsagePerson[] {
  const needle = search.trim().toLowerCase();
  return people
    .filter((p) => (!onlyOn || p.enabled)
      && (!needle || p.name.toLowerCase().includes(needle) || p.email.toLowerCase().includes(needle)))
    .sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.name.localeCompare(b.name));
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
