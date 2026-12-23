import { describe, expect, it } from 'vitest';

import { platformOf, systemFromHints, systemFromUserAgent } from '../identity';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPHONE_26 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.1 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const APP = 'Mozilla/5.0 (Linux; Android 14; SM-A155F Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36';
const REDUCED = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

describe('the device named to Security', () => {
  it('names a phone browser a phone', () => {
    expect(platformOf('iPhone', IPHONE, 5)).toBe('IOS');
    expect(platformOf('Linux armv81', REDUCED, 5)).toBe('ANDROID');
    expect(platformOf('MacIntel', MAC, 5)).toBe('IOS'); // an iPad
    expect(platformOf('MacIntel', MAC, 0)).toBe('MACOS');
    expect(platformOf('Win32', WINDOWS, 10)).toBe('WINDOWS'); // a touch laptop
    expect(platformOf('Linux x86_64', 'Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0')).toBe('LINUX');
  });

  it('reads the version and model only where the browser really tells them', () => {
    expect(systemFromUserAgent('ANDROID', APP)).toEqual({ osVersion: '14', deviceModel: 'SM-A155F' });
    expect(systemFromUserAgent('ANDROID', REDUCED)).toEqual({});
    expect(systemFromUserAgent('IOS', IPHONE)).toEqual({ osVersion: '17.5', deviceModel: 'iPhone' });
    expect(systemFromUserAgent('IOS', IPHONE_26)).toEqual({ osVersion: '26.1', deviceModel: 'iPhone' });
    expect(systemFromUserAgent('IOS', IPHONE_CHROME)).toEqual({ osVersion: '17.5', deviceModel: 'iPhone' });
    expect(systemFromUserAgent('WINDOWS', WINDOWS)).toEqual({ osVersion: '10 or 11' });
    expect(systemFromUserAgent('MACOS', MAC)).toEqual({});
  });

  it('takes the direct answer of Chrome, Edge and the app', () => {
    expect(systemFromHints('WINDOWS', { platformVersion: '15.0.0', model: '' })).toEqual({ osVersion: '11' });
    expect(systemFromHints('WINDOWS', { platformVersion: '10.0.0' })).toEqual({ osVersion: '10' });
    expect(systemFromHints('ANDROID', { platformVersion: '14.0.0', model: 'SM-A155F' })).toEqual({ osVersion: '14', deviceModel: 'SM-A155F' });
    expect(systemFromHints('MACOS', { platformVersion: '15.3.1' })).toEqual({ osVersion: '15.3' });
    expect(systemFromHints('LINUX', { platformVersion: '' })).toEqual({});
  });
});
