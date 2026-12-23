import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

export interface VerigenceLocation {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  source: 'browser' | 'native';
}

export async function getCurrentLocation(): Promise<VerigenceLocation> {
  if (Capacitor.isNativePlatform()) {
    const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true });
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
      source: 'native',
    };
  }

  if (!navigator.geolocation) {
    throw new Error('Geolocation is not supported by this browser.');
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true });
  });

  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
    source: 'browser',
  };
}

/** A location as Security takes it (HumanLocation). */
export interface SecurityLocation {
  latitude: number;
  longitude: number;
  accuracyM: number;
}

const SECURITY_LOCATION_TIMEOUT_MS = 20_000;

/** Where the device is now, never from the cache; null when it cannot or may not say. */
export async function locationForSecurity(): Promise<SecurityLocation | null> {
  const options = { enableHighAccuracy: true, timeout: SECURITY_LOCATION_TIMEOUT_MS, maximumAge: 0 };
  try {
    const { coords } = Capacitor.isNativePlatform()
      ? await Geolocation.getCurrentPosition(options)
      : await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, options);
        });
    return { latitude: coords.latitude, longitude: coords.longitude, accuracyM: coords.accuracy };
  } catch {
    return null;
  }
}
