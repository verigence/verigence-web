import { expect, it } from 'vitest';

import { deviceText } from '../deviceText';

it('names the system, the phone and the app or browser, leaving out what was not reported', () => {
  expect(deviceText({ deviceType: 'MOBILE', platform: 'ANDROID', osVersion: '14', deviceModel: 'SM-A155F', appVersion: '1.10' }))
    .toBe('Android 14 · SM-A155F · Verigence app 1.10');
  expect(deviceText({ deviceType: 'WEB', platform: 'WINDOWS', osVersion: '11', browser: 'Chrome 140' })).toBe('Windows 11 · Chrome 140');
  expect(deviceText({ deviceType: 'WEB', platform: 'IOS', osVersion: '17.5', deviceModel: 'iPhone', browser: 'Safari 17' })).toBe('iPhone · iOS 17.5 · Safari 17');
  expect(deviceText({ deviceType: 'WEB', platform: 'MACOS' })).toBe('Mac');
  expect(deviceText({ deviceType: null, platform: null })).toBe('Not known');
});
