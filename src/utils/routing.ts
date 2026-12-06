import type { GpsMark, Shift } from '../types/models';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface OsrmRouteResult {
  coordinates: Array<[number, number]>; // [lat, lng] tuples for Leaflet
  distanceKm: number;
  durationSeconds: number;
}

const routeCache = new Map<string, OsrmRouteResult>();

export function buildRouteCacheKey(start: LatLngPoint, end: LatLngPoint): string {
  return `${start.lat.toFixed(5)},${start.lng.toFixed(5)}->${end.lat.toFixed(5)},${end.lng.toFixed(5)}`;
}

export function buildOsrmRouteUrl(start: LatLngPoint, end: LatLngPoint): string {
  return `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson`;
}

export function parseOsrmRouteResponse(payload: unknown): OsrmRouteResult | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as {
    code?: string;
    routes?: Array<{
      distance?: number;
      duration?: number;
      geometry?: {
        type?: string;
        coordinates?: unknown;
      };
    }>;
  };

  if (obj.code !== 'Ok' || !Array.isArray(obj.routes) || obj.routes.length === 0) {
    return null;
  }

  const route = obj.routes[0];
  const rawCoords = route.geometry?.coordinates;
  if (!Array.isArray(rawCoords) || rawCoords.length < 2) {
    return null;
  }

  const coordinates: Array<[number, number]> = [];
  for (const pair of rawCoords) {
    if (
      Array.isArray(pair) &&
      pair.length >= 2 &&
      typeof pair[0] === 'number' &&
      typeof pair[1] === 'number' &&
      !Number.isNaN(pair[0]) &&
      !Number.isNaN(pair[1])
    ) {
      // GeoJSON is [lng, lat], Leaflet expects [lat, lng]
      coordinates.push([pair[1], pair[0]]);
    }
  }

  if (coordinates.length < 2) return null;

  const distanceMeters = typeof route.distance === 'number' ? route.distance : 0;
  const durationSeconds = typeof route.duration === 'number' ? route.duration : 0;

  return {
    coordinates,
    distanceKm: Math.max(1, Math.round(distanceMeters / 1000)),
    durationSeconds: Math.max(0, Math.round(durationSeconds)),
  };
}

export function getCachedOsrmRoute(
  start: LatLngPoint,
  end: LatLngPoint
): OsrmRouteResult | null {
  return routeCache.get(buildRouteCacheKey(start, end)) ?? null;
}

/**
 * Fetches real highway driving geometry via public OSRM API (no API key required).
 * Returns null immediately when offline or if the request times out / fails so the
 * map gracefully falls back to a dashed straight line.
 */
export async function fetchOsrmDrivingRoute(
  start: LatLngPoint,
  end: LatLngPoint,
  externalSignal?: AbortSignal
): Promise<OsrmRouteResult | null> {
  const key = buildRouteCacheKey(start, end);
  const cached = routeCache.get(key);
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId =
    typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), 6500)
      : null;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      return null;
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(buildOsrmRouteUrl(start, end), {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    const parsed = parseOsrmRouteResponse(json);
    if (parsed) {
      routeCache.set(key, parsed);
    }
    return parsed;
  } catch {
    return null;
  } finally {
    if (timeoutId !== null) window.clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Filters GPS marks that belong to a specific shift:
 * - Explicitly linked by shiftId === shift.id, OR
 * - Timestamp falls within the shift's [startTime, endTime] window (±5 min grace for end-of-shift marks).
 */
export function filterGpsMarksForShift(
  shift: Shift | null,
  allMarks: GpsMark[],
  nowMs = Date.now()
): GpsMark[] {
  if (!shift) return [];
  const GRACE_MS = 5 * 60_000;
  const startMs = new Date(shift.startTime).getTime() - GRACE_MS;
  const endMs =
    (shift.endTime ? new Date(shift.endTime).getTime() : nowMs) + GRACE_MS;

  return allMarks.filter((mark) => {
    if (mark.shiftId && mark.shiftId === shift.id) return true;
    const t = new Date(mark.createdAt).getTime();
    if (Number.isNaN(t)) return false;
    return t >= startMs && t <= endMs;
  });
}
