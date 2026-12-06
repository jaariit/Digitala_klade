import type { GeoPoint } from '../types/models';

export interface GpsCaptureResult {
  point: GeoPoint;
  source: 'gps' | 'fallback';
  message?: string;
}

// Default fallback near Rīga / Via Baltica when GPS is unavailable (e.g. desktop / denied permission)
const DEFAULT_FALLBACK_COORDS = { lat: 56.9496, lng: 24.1052 };

export function captureCurrentPosition(
  fallbackCoords?: { lat: number; lng: number } | null
): Promise<GpsCaptureResult> {
  const nowIso = new Date().toISOString();
  const baseFallback = fallbackCoords ?? DEFAULT_FALLBACK_COORDS;

  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve({
      point: {
        lat: baseFallback.lat,
        lng: baseFallback.lng,
        capturedAt: nowIso,
      },
      source: 'fallback',
      message: 'GPS nav pieejams — izmantotas pēdējās zināmās koordinātes.',
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        point: {
          lat: baseFallback.lat,
          lng: baseFallback.lng,
          capturedAt: new Date().toISOString(),
        },
        source: 'fallback',
        message: 'GPS signāla gaidīšanas laiks beidzās — izmantotas aptuvenās koordinātes.',
      });
    }, 3500);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve({
          point: {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracy: Math.round(pos.coords.accuracy),
            capturedAt: new Date().toISOString(),
          },
          source: 'gps',
        });
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve({
          point: {
            lat: baseFallback.lat,
            lng: baseFallback.lng,
            capturedAt: new Date().toISOString(),
          },
          source: 'fallback',
          message: 'GPS atļauja liegta vai nav signāla — saglabātas pēdējās koordinātes.',
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 3200,
        maximumAge: 30_000,
      }
    );
  });
}
