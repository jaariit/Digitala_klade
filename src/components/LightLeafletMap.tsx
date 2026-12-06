import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { GpsMark, Shift } from '../types/models';
import { GPS_CATEGORY_LABELS } from '../types/models';
import { buildGoogleMapsUrl, formatCoords, formatDateTimeShort } from '../utils/dateTime';
import { fetchOsrmDrivingRoute, getCachedOsrmRoute } from '../utils/routing';

export interface MapRouteInfo {
  status: 'idle' | 'loading' | 'osrm' | 'fallback';
  distanceKm: number | null;
}

interface LightLeafletMapProps {
  shift: Shift | null;
  gpsMarks: GpsMark[];
  focusPoint?: { lat: number; lng: number; zoom?: number } | null;
  heightClass?: string;
  onRouteInfoChange?: (info: MapRouteInfo) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function makePinIcon(color: string, label: string): L.DivIcon {
  return L.divIcon({
    className: 'custom-leaflet-pin',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.4);display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:700;font-size:11px;font-family:'Plus Jakarta Sans',sans-serif;">${escapeHtml(label)}</div>`,
  });
}

export const LightLeafletMap: React.FC<LightLeafletMapProps> = ({
  shift,
  gpsMarks,
  focusPoint,
  heightClass = 'h-[360px]',
  onRouteInfoChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const onRouteInfoRef = useRef(onRouteInfoChange);
  onRouteInfoRef.current = onRouteInfoChange;
  const focusPointRef = useRef(focusPoint);
  focusPointRef.current = focusPoint;

  // Initialize Leaflet map once with clean OpenStreetMap light tiles
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [54.8985, 23.9036],
      zoom: 6,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    }).addTo(map);

    const routeLayer = L.layerGroup().addTo(map);
    const overlays = L.layerGroup().addTo(map);
    mapRef.current = map;
    routeLayerRef.current = routeLayer;
    overlayLayerRef.current = overlays;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      overlayLayerRef.current = null;
    };
  }, []);

  // Render shift start/end markers + shift GPS marks
  useEffect(() => {
    const map = mapRef.current;
    const overlays = overlayLayerRef.current;
    if (!map || !overlays) return;

    overlays.clearLayers();
    const boundsPoints: L.LatLngTuple[] = [];

    if (shift?.startLocation) {
      const { lat, lng } = shift.startLocation;
      boundsPoints.push([lat, lng]);
      const startMarker = L.marker([lat, lng], {
        icon: makePinIcon('#16A34A', 'S'),
      }).addTo(overlays);
      startMarker.bindPopup(
        `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;line-height:1.45;color:#18181B;">
          <div style="font-weight:700;color:#15803D;">Maiņas sākums</div>
          <div style="margin-top:2px;">${escapeHtml(formatDateTimeShort(shift.startTime))}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#52525B;margin-top:2px;">${escapeHtml(formatCoords(lat, lng))}</div>
          <a href="${buildGoogleMapsUrl(lat, lng)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;color:#1D4ED8;font-weight:600;text-decoration:underline;">Atvērt Google Maps</a>
        </div>`
      );
    }

    if (shift?.endLocation) {
      const { lat, lng } = shift.endLocation;
      boundsPoints.push([lat, lng]);
      const endMarker = L.marker([lat, lng], {
        icon: makePinIcon('#DC2626', 'B'),
      }).addTo(overlays);
      endMarker.bindPopup(
        `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;line-height:1.45;color:#18181B;">
          <div style="font-weight:700;color:#B91C1C;">Maiņas beigas</div>
          <div style="margin-top:2px;">${escapeHtml(shift.endTime ? formatDateTimeShort(shift.endTime) : '')}</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#52525B;margin-top:2px;">${escapeHtml(formatCoords(lat, lng))}</div>
          <a href="${buildGoogleMapsUrl(lat, lng)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;color:#1D4ED8;font-weight:600;text-decoration:underline;">Atvērt Google Maps</a>
        </div>`
      );
    }

    // Shift-scoped GPS marks (pauses, routes, exits)
    for (const mark of gpsMarks) {
      const color =
        mark.category === 'pause'
          ? '#D97706'
          : mark.category === 'route'
          ? '#0284C7'
          : '#059669';
      const letter =
        mark.category === 'pause' ? 'P' : mark.category === 'route' ? 'C' : 'N';
      boundsPoints.push([mark.lat, mark.lng]);

      const m = L.marker([mark.lat, mark.lng], {
        icon: makePinIcon(color, letter),
      }).addTo(overlays);
      m.bindPopup(
        `<div style="font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;line-height:1.45;color:#18181B;max-width:220px;">
          <div style="font-weight:700;color:${color};">${escapeHtml(GPS_CATEGORY_LABELS[mark.category])}</div>
          <div style="font-size:11px;color:#52525B;margin-top:2px;">${escapeHtml(formatDateTimeShort(mark.createdAt))}</div>
          ${mark.note ? `<div style="margin-top:4px;">${escapeHtml(mark.note)}</div>` : ''}
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#52525B;margin-top:4px;">${escapeHtml(formatCoords(mark.lat, mark.lng))}</div>
          <a href="${buildGoogleMapsUrl(mark.lat, mark.lng)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;color:#1D4ED8;font-weight:600;text-decoration:underline;">Atvērt Google Maps</a>
        </div>`
      );
    }

    if (!focusPoint) {
      if (boundsPoints.length >= 2) {
        map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 12 });
      } else if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 11);
      }
    }
  }, [shift, gpsMarks, focusPoint]);

  // Fetch & draw real OSRM highway route between S and B (with instant offline dashed fallback)
  const startLat = shift?.startLocation?.lat ?? null;
  const startLng = shift?.startLocation?.lng ?? null;
  const endLat = shift?.endLocation?.lat ?? null;
  const endLng = shift?.endLocation?.lng ?? null;

  useEffect(() => {
    const map = mapRef.current;
    const routeLayer = routeLayerRef.current;
    if (!map || !routeLayer) return;

    routeLayer.clearLayers();

    if (startLat === null || startLng === null || endLat === null || endLng === null) {
      onRouteInfoRef.current?.({ status: 'idle', distanceKm: null });
      return;
    }

    const start = { lat: startLat, lng: startLng };
    const end = { lat: endLat, lng: endLng };

    // Use cached highway geometry immediately if available
    const cached = getCachedOsrmRoute(start, end);
    if (cached) {
      const poly = L.polyline(cached.coordinates, {
        color: '#1D4ED8',
        weight: 4,
        opacity: 0.9,
      }).addTo(routeLayer);
      if (!focusPointRef.current) {
        map.fitBounds(poly.getBounds(), { padding: [36, 36], maxZoom: 12 });
      }
      onRouteInfoRef.current?.({ status: 'osrm', distanceKm: cached.distanceKm });
      return;
    }

    // Immediate dashed straight-line fallback while OSRM loads (or when offline)
    const fallbackLine = L.polyline(
      [
        [startLat, startLng],
        [endLat, endLng],
      ],
      {
        color: '#1D4ED8',
        weight: 3,
        opacity: 0.75,
        dashArray: '8 6',
      }
    ).addTo(routeLayer);

    const controller = new AbortController();
    onRouteInfoRef.current?.({ status: 'loading', distanceKm: null });

    fetchOsrmDrivingRoute(start, end, controller.signal).then((route) => {
      if (controller.signal.aborted) return;
      if (route && route.coordinates.length >= 2) {
        routeLayer.clearLayers();
        const highwayLine = L.polyline(route.coordinates, {
          color: '#1D4ED8',
          weight: 4,
          opacity: 0.9,
        }).addTo(routeLayer);
        if (!focusPointRef.current) {
          map.fitBounds(highwayLine.getBounds(), { padding: [36, 36], maxZoom: 12 });
        }
        onRouteInfoRef.current?.({ status: 'osrm', distanceKm: route.distanceKm });
      } else {
        // Keep the dashed fallback line untouched
        fallbackLine.setStyle({ opacity: 0.85 });
        onRouteInfoRef.current?.({ status: 'fallback', distanceKm: null });
      }
    });

    return () => {
      controller.abort();
    };
  }, [startLat, startLng, endLat, endLng]);

  // Center on focused point if requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusPoint) return;
    map.setView([focusPoint.lat, focusPoint.lng], focusPoint.zoom ?? 14, {
      animate: false,
    });
  }, [focusPoint]);

  return (
    <div
      data-testid="light-leaflet-map"
      className={`light-map-surface isolate w-full ${heightClass} rounded-xl overflow-hidden border border-[#2E2E34] relative z-0`}
    >
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};
