import { Capacitor } from '@capacitor/core';

type VerigenceDeviceType = 'MOBILE' | 'WEB';
type VerigencePlatform = 'ANDROID' | 'IOS' | 'WINDOWS' | 'MACOS' | 'LINUX' | 'OTHER';

export interface VerigenceDeviceContext {
  deviceId: string;
  deviceType: VerigenceDeviceType;
  platform: VerigencePlatform;
  deviceName?: string;
  deviceModel?: string;
  osVersion?: string;
  browserName?: string;
  browserVersion?: string;
  appVersion?: string;
}

const DEVICE_ID_STORAGE_KEY = 'verigence.device.installation-id.v1';
let cachedDeviceContext: VerigenceDeviceContext | undefined;

function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function installationId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY)?.trim();
    if (existing) return existing;
    const created = uuid();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    // Privacy modes can disable persistent storage. Keep the identifier stable for this running
    // application instance; a future launch is correctly observed as a new browser installation.
    return uuid();
  }
}

function browser(): { name?: string; version?: string } {
  const ua = navigator.userAgent;
  const patterns: Array<[string, RegExp]> = [
    ['Edge', /(?:Edg|EdgA|EdgiOS)\/([\d.]+)/],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
    ['Safari', /Version\/([\d.]+).*Safari/],
  ];
  for (const [name, pattern] of patterns) {
    const match = ua.match(pattern);
    if (match) return { name, version: match[1] };
  }
  return {};
}

/**
 * Phones first (2026-12-23): an iPhone's browser says "like Mac OS X" and an Android phone's says "Linux", so asking for
 * Mac and Linux first named every phone browser a computer. An iPad says it is a Mac; only its touch screen tells.
 */
export function platformOf(platform: string, userAgent: string, touchPoints = 0): VerigencePlatform {
  const value = `${platform} ${userAgent}`.toLowerCase();
  if (value.includes('android')) return 'ANDROID';
  if (/iphone|ipad|ipod/.test(value) || (value.includes('mac') && touchPoints > 1)) return 'IOS';
  if (value.includes('windows')) return 'WINDOWS';
  if (value.includes('mac')) return 'MACOS';
  if (value.includes('linux')) return 'LINUX';
  return 'OTHER';
}

type SystemDetails = { osVersion?: string; deviceModel?: string };

/**
 * The system's version and the phone's model, from what the browser says of itself. Only what it really tells: every
 * Mac browser says 10.15.7, a newer Chrome says "Android 10; K" for any phone, and Windows 10 and 11 say the same.
 */
export function systemFromUserAgent(platform: VerigencePlatform, userAgent: string): SystemDetails {
  if (platform === 'ANDROID') {
    const match = /Android (\d+(?:\.\d+)*)(?:; ([^;)]+?))?(?: Build\/[^;)]*)?[;)]/.exec(userAgent);
    if (!match || match[2] === 'K') return {};
    return { osVersion: match[1], deviceModel: match[2] };
  }
  if (platform === 'IOS') {
    // Safari's own version is the system's; from version 26 the "OS 18_6" beside it no longer changes.
    const version = /Version\/(\d+(?:\.\d+)?)/.exec(userAgent)?.[1]
      ?? /(?:iPhone|CPU) OS (\d+(?:_\d+)?)/.exec(userAgent)?.[1]?.replace('_', '.');
    // An iPad asking for desktop pages calls itself a Mac.
    return { osVersion: version, deviceModel: /iPhone|iPad/.exec(userAgent)?.[0] ?? (userAgent.includes('Macintosh') ? 'iPad' : undefined) };
  }
  if (platform === 'WINDOWS' && userAgent.includes('Windows NT 10.0')) return { osVersion: '10 or 11' };
  return {};
}

/** Chrome, Edge and the Android app answer the question directly; that answer replaces the guess above. */
export function systemFromHints(platform: VerigencePlatform, hints: { platformVersion?: string; model?: string }): SystemDetails {
  const parts = (hints.platformVersion ?? '').split('.').filter(Boolean);
  const major = Number(parts[0]);
  const details: SystemDetails = {};
  if (major > 0) {
    if (platform === 'WINDOWS') details.osVersion = major >= 13 ? '11' : '10';
    else if (platform === 'ANDROID') details.osVersion = parts[0];
    else if (platform === 'MACOS') details.osVersion = parts.slice(0, 2).join('.');
  }
  if (hints.model?.trim()) details.deviceModel = hints.model.trim();
  return details;
}

type HintSource = { getHighEntropyValues?: (hints: string[]) => Promise<{ platformVersion?: string; model?: string }> };

/** Fills the kept context when the answer comes, which is long before anyone has typed a password. */
function askSystemDetails(context: VerigenceDeviceContext): void {
  const source = (navigator as Navigator & { userAgentData?: HintSource }).userAgentData;
  if (!source?.getHighEntropyValues) return;
  source.getHighEntropyValues(['platformVersion', 'model'])
    .then((hints) => Object.assign(context, systemFromHints(context.platform, hints)))
    .catch(() => undefined);
}

const webPlatform = () => platformOf(navigator.platform ?? '', navigator.userAgent, navigator.maxTouchPoints ?? 0);

function nativePlatform(): VerigencePlatform {
  switch (Capacitor.getPlatform()) {
    case 'android': return 'ANDROID';
    case 'ios': return 'IOS';
    default: return 'OTHER';
  }
}

export function getVerigenceDeviceContext(): VerigenceDeviceContext {
  if (cachedDeviceContext) return cachedDeviceContext;

  const isNative = Capacitor.isNativePlatform();
  const detectedBrowser = browser();
  const platform = isNative ? nativePlatform() : webPlatform();
  cachedDeviceContext = {
    deviceId: installationId(),
    deviceType: isNative ? 'MOBILE' : 'WEB',
    platform,
    deviceName: isNative ? 'Verigence Mobile' : detectedBrowser.name,
    browserName: isNative ? 'Capacitor WebView' : detectedBrowser.name,
    browserVersion: detectedBrowser.version,
    ...systemFromUserAgent(platform, navigator.userAgent),
    // Only the installed app reports a version (the web page is always the latest).
    appVersion: isNative && typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : undefined,
  };
  askSystemDetails(cachedDeviceContext);
  return cachedDeviceContext;
}
