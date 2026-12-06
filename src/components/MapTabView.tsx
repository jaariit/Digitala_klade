import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  MapPin,
  Route,
  Search,
  Trash2,
} from 'lucide-react';
import type { GpsMark, GpsMarkCategory, Shift } from '../types/models';
import { GPS_CATEGORY_LABELS } from '../types/models';
import {
  buildGoogleMapsUrl,
  formatCoords,
  formatDateShort,
  formatDateTimeShort,
  formatTimeHM,
} from '../utils/dateTime';
import { filterGpsMarksForShift } from '../utils/routing';
import { LightLeafletMap, type MapRouteInfo } from './LightLeafletMap';

export interface MapExternalFocus {
  lat: number;
  lng: number;
  zoom?: number;
  markId?: string;
  shiftId?: string | null;
  nonce: number;
}

interface MapTabViewProps {
  shifts: Shift[];
  gpsMarks: GpsMark[];
  externalFocusPoint?: MapExternalFocus | null;
  onOpenQuickGps: () => void;
  onDeleteGpsMark: (id: string) => void;
}

export const MapTabView: React.FC<MapTabViewProps> = ({
  shifts,
  gpsMarks,
  externalFocusPoint,
  onOpenQuickGps,
  onDeleteGpsMark,
}) => {
  const sortedShifts = useMemo(
    () =>
      [...shifts].sort(
        (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
      ),
    [shifts]
  );

  const defaultShiftId =
    (externalFocusPoint?.shiftId &&
    sortedShifts.some((s) => s.id === externalFocusPoint.shiftId)
      ? externalFocusPoint.shiftId
      : null) ??
    sortedShifts.find((s) => s.endTime === null)?.id ??
    sortedShifts[0]?.id ??
    '';

  const [selectedShiftId, setSelectedShiftId] = useState<string>(defaultShiftId);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GpsMarkCategory>('all');
  const [focusedMarkId, setFocusedMarkId] = useState<string | null>(
    externalFocusPoint?.markId ?? null
  );
  const [focusPoint, setFocusPoint] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
  } | null>(() =>
    externalFocusPoint
      ? {
          lat: externalFocusPoint.lat,
          lng: externalFocusPoint.lng,
          zoom: externalFocusPoint.zoom ?? 14,
        }
      : null
  );
  const [routeInfo, setRouteInfo] = useState<MapRouteInfo>({
    status: 'idle',
    distanceKm: null,
  });
  const mapSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!externalFocusPoint) return;
    if (
      externalFocusPoint.shiftId &&
      sortedShifts.some((s) => s.id === externalFocusPoint.shiftId)
    ) {
      setSelectedShiftId(externalFocusPoint.shiftId);
    }
    setFocusedMarkId(externalFocusPoint.markId ?? null);
    setFocusPoint({
      lat: externalFocusPoint.lat,
      lng: externalFocusPoint.lng,
      zoom: externalFocusPoint.zoom ?? 14,
    });
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [externalFocusPoint, sortedShifts]);

  const selectedShift =
    sortedShifts.find((s) => s.id === selectedShiftId) ?? sortedShifts[0] ?? null;

  // GPS marks registered during the selected shift's time window (plus any explicitly focused mark)
  const shiftGpsMarks = useMemo(() => {
    const scoped = filterGpsMarksForShift(selectedShift, gpsMarks);
    if (focusedMarkId && !scoped.some((m) => m.id === focusedMarkId)) {
      const extra = gpsMarks.find((m) => m.id === focusedMarkId);
      if (extra) return [...scoped, extra];
    }
    return scoped;
  }, [selectedShift, gpsMarks, focusedMarkId]);

  const filteredMarks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return gpsMarks
      .filter((m) => (categoryFilter === 'all' ? true : m.category === categoryFilter))
      .filter((m) => {
        if (!q) return true;
        return (
          m.note.toLowerCase().includes(q) ||
          GPS_CATEGORY_LABELS[m.category].toLowerCase().includes(q) ||
          formatDateTimeShort(m.createdAt).toLowerCase().includes(q)
        );
      });
  }, [gpsMarks, categoryFilter, searchQuery]);

  const handleFocusMarkFromList = (mark: GpsMark) => {
    if (mark.shiftId && sortedShifts.some((s) => s.id === mark.shiftId)) {
      setSelectedShiftId(mark.shiftId);
    }
    setFocusedMarkId(mark.id);
    setFocusPoint({ lat: mark.lat, lng: mark.lng, zoom: 14 });
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="pt-2 sm:pt-3 space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F4F6]">Karte un GPS atzīmes</h1>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            OpenStreetMap gaišā karte ar reālo ceļu maršrutu un maiņas GPS atzīmēm
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenQuickGps}
          className="min-h-[48px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <MapPin className="w-4 h-4" />
          Ātrā GPS atzīme
        </button>
      </div>

      {/* Map Card */}
      <section
        ref={mapSectionRef}
        className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 sm:p-5 space-y-4 scroll-mt-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label
              htmlFor="map-shift-select"
              className="text-xs font-medium text-[#A1A1AA] whitespace-nowrap shrink-0"
            >
              Maiņa kartē:
            </label>
            <select
              id="map-shift-select"
              value={selectedShift?.id ?? ''}
              onChange={(e) => {
                setSelectedShiftId(e.target.value);
                setFocusPoint(null);
                setFocusedMarkId(null);
              }}
              className="min-h-[44px] w-full sm:w-auto sm:min-w-[290px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-sm font-mono tabular-nums text-[#F4F4F6] focus:outline-none focus:border-amber-500"
            >
              {sortedShifts.length === 0 && <option value="">Nav maiņu</option>}
              {sortedShifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatDateShort(s.startTime)} ({formatTimeHM(s.startTime)}) ·{' '}
                  {s.distanceDriven !== null ? `${s.distanceDriven} km` : 'aktīva'}
                </option>
              ))}
            </select>
          </div>

          {selectedShift && (
            <div className="text-xs text-[#A1A1AA] font-mono tabular-nums">
              Šajā maiņā:{' '}
              <strong className="text-[#F4F4F6]">{shiftGpsMarks.length}</strong> GPS{' '}
              {shiftGpsMarks.length === 1 ? 'atzīme' : 'atzīmes'}
            </div>
          )}
        </div>

        {/* Always-light OpenStreetMap Leaflet map with OSRM highway route */}
        <LightLeafletMap
          shift={selectedShift}
          gpsMarks={shiftGpsMarks}
          focusPoint={focusPoint}
          heightClass="h-[340px] sm:h-[420px]"
          onRouteInfoChange={setRouteInfo}
        />

        {/* Selected Shift Start/End Coordinates + OSRM Highway Distance */}
        {selectedShift && (selectedShift.startLocation || selectedShift.endLocation) && (
          <div className="space-y-3 pt-1">
            {selectedShift.startLocation && selectedShift.endLocation && (
              <div
                data-testid="map-route-distance"
                className="rounded-xl bg-[#242428] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="inline-flex items-center gap-2 text-[#A1A1AA]">
                  <Route className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>
                    {routeInfo.status === 'osrm' && routeInfo.distanceKm !== null ? (
                      <>
                        Pa ceļu:{' '}
                        <strong className="text-[#F4F4F6] font-mono tabular-nums">
                          ~{routeInfo.distanceKm.toLocaleString('lv-LV')} km
                        </strong>
                      </>
                    ) : routeInfo.status === 'loading' ? (
                      'Aprēķina maršrutu pa šoseju...'
                    ) : (
                      'Tiešā līnija (bezsaistes režīms)'
                    )}
                  </span>
                </span>
                {selectedShift.distanceDriven !== null && (
                  <span className="font-mono tabular-nums text-[#A1A1AA]">
                    Odometrs:{' '}
                    <strong className="text-emerald-400">
                      {selectedShift.distanceDriven.toLocaleString('lv-LV')} km
                    </strong>
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {selectedShift.startLocation && (
                <div className="rounded-xl bg-[#242428] px-3.5 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-emerald-400">
                      Sākuma punkts (S)
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#F4F4F6] mt-0.5 truncate">
                      {formatCoords(
                        selectedShift.startLocation.lat,
                        selectedShift.startLocation.lng
                      )}
                    </div>
                  </div>
                  <a
                    href={buildGoogleMapsUrl(
                      selectedShift.startLocation.lat,
                      selectedShift.startLocation.lng
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 rounded-lg bg-[#1C1C1C] border border-[#2E2E34] hover:border-amber-500 text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    Google Maps
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {selectedShift.endLocation && (
                <div className="rounded-xl bg-[#242428] px-3.5 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-red-400">
                      Beigu punkts (B)
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#F4F4F6] mt-0.5 truncate">
                      {formatCoords(
                        selectedShift.endLocation.lat,
                        selectedShift.endLocation.lng
                      )}
                    </div>
                  </div>
                  <a
                    href={buildGoogleMapsUrl(
                      selectedShift.endLocation.lat,
                      selectedShift.endLocation.lng
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 rounded-lg bg-[#1C1C1C] border border-[#2E2E34] hover:border-amber-500 text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    Google Maps
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Saved Quick GPS Locations List */}
      <section className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#F4F4F6]">
            Saglabātās GPS lokācijas ({filteredMarks.length})
          </h2>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Meklēt piezīmēs..."
              aria-label="Meklēt GPS lokācijās"
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-sm text-[#F4F4F6] placeholder-[#71717A] focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Kategoriju filtrs">
          {(
            [
              { id: 'all', label: 'Visas' },
              { id: 'pause', label: 'Pauzes vieta' },
              { id: 'route', label: 'Ceļš / Maršruts' },
              { id: 'exit', label: 'Nobrauktuve / Iebrauktuve' },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              aria-pressed={categoryFilter === cat.id}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                categoryFilter === cat.id
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-[#242428] border-[#2E2E34] text-[#A1A1AA] hover:text-[#F4F4F6]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {filteredMarks.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#A1A1AA]">
            Nav atrastu GPS atzīmju. Nospied &ldquo;Ātrā GPS atzīme&rdquo;, lai saglabātu pirmo punktu.
          </div>
        ) : (
          <div className="divide-y divide-[#2E2E34]">
            {filteredMarks.map((mark) => {
              const catColor =
                mark.category === 'pause'
                  ? 'text-amber-400'
                  : mark.category === 'route'
                  ? 'text-sky-400'
                  : 'text-emerald-400';

              return (
                <div
                  key={mark.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className={`font-semibold ${catColor}`}>
                        {GPS_CATEGORY_LABELS[mark.category]}
                      </span>
                      <span className="text-[#71717A]" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-[#A1A1AA]">
                        {formatDateTimeShort(mark.createdAt)}
                      </span>
                    </div>
                    {mark.note && (
                      <p className="text-sm text-[#F4F4F6] break-words">{mark.note}</p>
                    )}
                    <div className="text-xs font-mono tabular-nums text-[#71717A]">
                      {formatCoords(mark.lat, mark.lng)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleFocusMarkFromList(mark)}
                      aria-label={`Parādīt kartē: ${GPS_CATEGORY_LABELS[mark.category]}`}
                      className="min-h-[42px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      Kartē
                    </button>

                    <a
                      href={buildGoogleMapsUrl(mark.lat, mark.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      Atvērt Google Maps
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => onDeleteGpsMark(mark.id)}
                      aria-label={`Dzēst atzīmi ${formatDateTimeShort(mark.createdAt)}`}
                      className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#242428] border border-[#2E2E34] text-[#A1A1AA] hover:text-red-400 hover:border-red-500/40 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
