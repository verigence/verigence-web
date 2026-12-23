/** The device behind a sign-in, in words (product owner, 23 Dec 2026: "also capture the device/OS"). */

export interface DeviceUsed {
  deviceType: string | null;
  platform: string | null;
  appVersion?: string | null;
  osVersion?: string | null;
  deviceModel?: string | null;
  browser?: string | null;
}

const PLATFORM: Record<string, string> = {
  WINDOWS: 'Windows', MACOS: 'Mac', LINUX: 'Linux', ANDROID: 'Android', IOS: 'iPhone / iPad',
};

export const platformLabel = (platform: string | null | undefined): string =>
  (platform ? PLATFORM[platform] ?? platform : 'Not known');

const usedOn = (d: DeviceUsed) => (d.deviceType === 'MOBILE' ? `Verigence app${d.appVersion ? ` ${d.appVersion}` : ''}` : d.browser);

/** "Android 14 · SM-A155F · Verigence app 1.10", "Windows 11 · Chrome 140". What was not reported is left out. */
export function deviceText(d: DeviceUsed): string {
  if (d.platform === 'IOS' && d.deviceModel) {
    return [d.deviceModel, d.osVersion && `iOS ${d.osVersion}`, usedOn(d)].filter(Boolean).join(' · ');
  }
  const system = d.osVersion ? `${platformLabel(d.platform)} ${d.osVersion}` : platformLabel(d.platform);
  return [system, d.deviceModel, usedOn(d)].filter(Boolean).join(' · ');
}
