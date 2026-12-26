import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Gauge,
  Info,
  Pencil,
  Route,
  Ship,
  Trash2,
} from 'lucide-react';
import type {
  FuelLog,
  GpsMark,
  RestPeriod,
  RestType,
  Shift,
} from '../types/models';
import {
  EXTENDED_10H_LIMIT_WARNING,
  FERRY_EU_RULE_HINT,
  REST_TYPE_LABELS,
} from '../types/models';
import {
  buildGoogleMapsUrl,
  formatCoords,
  formatDateShort,
  formatDurationHM,
  formatTimeHM,
  fromDateTimeLocalValue,
  getLatvianMonthName,
  getLatvianWeekdayShortHeaders,
  toDateTimeLocalValue,
  toLocalDateKey,
} from '../utils/dateTime';
import type { WeeklyRestStatus } from '../utils/euRules';
import {
  analyzeReducedDailyRests,
  getShiftRestContext,
  isCompletedReducedDailyRest,
  isWeeklyRestPeriod,
  wouldExceedExtended10hLimit,
} from '../utils/euRules';
import { filterGpsMarksForShift } from '../utils/routing';
import { applyFerryNoteSync } from '../utils/stateOperations';
import { LightLeafletMap, type MapRouteInfo } from './LightLeafletMap';
import { Modal } from './Modal';

export interface CalendarDateJump {
  dateKey: string;
  nonce: number;
}

const ShiftCalendarMiniMap: React.FC<{
  shift: Shift;
  gpsMarks: GpsMark[];
  nowMs: number;
}> = ({ shift, gpsMarks, nowMs }) => {
  const [routeInfo, setRouteInfo] = useState<MapRouteInfo>({
    status: 'idle',
    distanceKm: null,
  });
  const shiftMarks = useMemo(
    () => filterGpsMarksForShift(shift, gpsMarks, nowMs),
    [shift, gpsMarks, nowMs]
  );

  return (
    <div className="space-y-2.5 pt-2 border-t border-[#2E2E34]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {shift.startLocation && (
          <a
            href={buildGoogleMapsUrl(
              shift.startLocation.lat,
              shift.startLocation.lng
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-400 hover:underline inline-flex items-center gap-1 font-mono tabular-nums"
          >
            S: {formatCoords(shift.startLocation.lat, shift.startLocation.lng)}
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
        {shift.endLocation && (
          <a
            href={buildGoogleMapsUrl(
              shift.endLocation.lat,
              shift.endLocation.lng
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="text-red-400 hover:underline inline-flex items-center gap-1 font-mono tabular-nums"
          >
            B: {formatCoords(shift.endLocation.lat, shift.endLocation.lng)}
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
        {shift.startLocation && shift.endLocation && (
          <span className="inline-flex items-center gap-1 text-sky-400 font-mono tabular-nums">
            <Route className="w-3.5 h-3.5 shrink-0" />
            {routeInfo.status === 'osrm' && routeInfo.distanceKm !== null
              ? `Pa ceļu: ~${routeInfo.distanceKm} km`
              : routeInfo.status === 'loading'
              ? 'Aprēķina ceļu...'
              : 'Tiešā līnija'}
          </span>
        )}
      </div>
      <LightLeafletMap
        shift={shift}
        gpsMarks={shiftMarks}
        heightClass="h-[190px]"
        onRouteInfoChange={setRouteInfo}
      />
    </div>
  );
};

interface CalendarTabViewProps {
  shifts: Shift[];
  rests: RestPeriod[];
  gpsMarks: GpsMark[];
  fuelLogs: FuelLog[];
  fuelTrackingEnabled: boolean;
  weeklyStatus: WeeklyRestStatus;
  selectedDateJump?: CalendarDateJump | null;
  nowMs: number;
  onUpdateShift: (
    shiftId: string,
    updates: {
      startTime: string;
      endTime: string | null;
      truckPlate: string;
      trailerPlate: string;
      startOdometer: number;
      endOdometer: number | null;
      notes: string;
      isExtended10h: boolean;
    }
  ) => string | null;
  onDeleteShift: (shiftId: string) => void;
  onUpdateRest: (
    restId: string,
    updates: {
      startTime: string;
      endTime: string | null;
      type: RestType;
      notes: string;
      isFerry: boolean;
    }
  ) => string | null;
  onDeleteFuel: (fuelId: string) => void;
}

export const CalendarTabView: React.FC<CalendarTabViewProps> = ({
  shifts,
  rests,
  gpsMarks,
  fuelLogs,
  fuelTrackingEnabled,
  weeklyStatus,
  selectedDateJump,
  nowMs,
  onUpdateShift,
  onDeleteShift,
  onUpdateRest,
  onDeleteFuel,
}) => {
  const today = new Date(nowMs);
  const initialDateParts = selectedDateJump
    ? selectedDateJump.dateKey.split('-').map(Number)
    : null;
  const [viewYear, setViewYear] = useState(
    initialDateParts?.[0] || today.getFullYear()
  );
  const [viewMonth, setViewMonth] = useState(
    initialDateParts?.[1] ? initialDateParts[1] - 1 : today.getMonth()
  );
  const [selectedDayKey, setSelectedDayKey] = useState<string>(
    selectedDateJump?.dateKey || toLocalDateKey(today)
  );

  useEffect(() => {
    if (!selectedDateJump) return;
    const [y, m] = selectedDateJump.dateKey.split('-').map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
      setSelectedDayKey(selectedDateJump.dateKey);
    }
  }, [selectedDateJump]);

  // Edit modals state
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [editingRest, setEditingRest] = useState<RestPeriod | null>(null);
  const [editError, setEditError] = useState('');
  const [legendOpen, setLegendOpen] = useState(false);
  const legendRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!legendOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (legendRef.current && !legendRef.current.contains(e.target as Node)) {
        setLegendOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLegendOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [legendOpen]);

  // Shift edit form fields
  const [sStart, setSStart] = useState('');
  const [sEnd, setSEnd] = useState('');
  const [sTruck, setSTruck] = useState('');
  const [sTrailer, setSTrailer] = useState('');
  const [sStartOdo, setSStartOdo] = useState('');
  const [sEndOdo, setSEndOdo] = useState('');
  const [sNotes, setSNotes] = useState('');
  const [sIsExtended10h, setSIsExtended10h] = useState(false);
  const [sLimitWarning, setSLimitWarning] = useState(false);

  // Rest edit form fields
  const [rStart, setRStart] = useState('');
  const [rEnd, setREnd] = useState('');
  const [rType, setRType] = useState<RestType>('daily');
  const [rNotes, setRNotes] = useState('');
  const [rIsFerry, setRIsFerry] = useState(false);

  const openShiftEditor = (shift: Shift) => {
    setEditingShift(shift);
    setSStart(toDateTimeLocalValue(shift.startTime));
    setSEnd(shift.endTime ? toDateTimeLocalValue(shift.endTime) : '');
    setSTruck(shift.truckPlate);
    setSTrailer(shift.trailerPlate);
    setSStartOdo(String(shift.startOdometer));
    setSEndOdo(shift.endOdometer !== null ? String(shift.endOdometer) : '');
    setSNotes(shift.notes);
    setSIsExtended10h(Boolean(shift.isExtended10h));
    setSLimitWarning(false);
    setEditError('');
  };

  const openRestEditor = (rest: RestPeriod) => {
    setEditingRest(rest);
    setRStart(toDateTimeLocalValue(rest.startTime));
    setREnd(rest.endTime ? toDateTimeLocalValue(rest.endTime) : '');
    setRType(rest.type);
    setRNotes(rest.notes);
    setRIsFerry(Boolean(rest.isFerry));
    setEditError('');
  };

  // Build day markers lookup
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7; // 0 = Monday
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: Array<{ date: Date; key: string; inMonth: boolean }> = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth, -i);
      cells.push({ date: d, key: toLocalDateKey(d), inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      cells.push({ date: d, key: toLocalDateKey(d), inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const nextDay = cells.length - startWeekday - daysInMonth + 1;
      const d = new Date(viewYear, viewMonth + 1, nextDay);
      cells.push({ date: d, key: toLocalDateKey(d), inMonth: false });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const workDaySet = useMemo(() => {
    const set = new Set<string>();
    for (const s of shifts) {
      set.add(toLocalDateKey(s.startTime));
      if (s.endTime) set.add(toLocalDateKey(s.endTime));
    }
    return set;
  }, [shifts]);

  const extended10hDaySet = useMemo(() => {
    const set = new Set<string>();
    for (const s of shifts) {
      if (s.isExtended10h) {
        set.add(toLocalDateKey(s.startTime));
      }
    }
    return set;
  }, [shifts]);

  const { reduced9hDaySet, shiftOver13hDaySet } = useMemo(() => {
    const events = analyzeReducedDailyRests(shifts, rests, nowMs);
    const set9h = new Set<string>();
    const set15h = new Set<string>();
    for (const ev of events) {
      set9h.add(ev.dateKey);
      if (ev.isShiftOver13h) {
        set15h.add(ev.dateKey);
      }
    }
    return { reduced9hDaySet: set9h, shiftOver13hDaySet: set15h };
  }, [shifts, rests, nowMs]);

  const weeklyRestDayMap = useMemo(() => {
    const map = new Map<string, '24' | '45'>();
    for (const r of rests) {
      if (!isWeeklyRestPeriod(r, nowMs)) continue;
      const start = new Date(r.startTime);
      const end = r.endTime ? new Date(r.endTime) : new Date(nowMs);
      const label: '24' | '45' =
        r.type === 'weekly_45' || end.getTime() - start.getTime() >= 45 * 3600_000
          ? '45'
          : '24';
      const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      const limit = new Date(end.getFullYear(), end.getMonth(), end.getDate());
      while (cursor <= limit) {
        map.set(toLocalDateKey(cursor), label);
        cursor.setDate(cursor.getDate() + 1);
      }
    }
    return map;
  }, [rests, nowMs]);

  const isInActiveWorkWeek = (date: Date): boolean => {
    if (!weeklyStatus.workWeekStartIso) return false;
    const start = new Date(weeklyStatus.workWeekStartIso);
    const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const weekStartDay = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate()
    ).getTime();
    const todayStart = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    ).getTime();
    return dayStart >= weekStartDay && dayStart <= todayStart;
  };

  // Records for selected day
  const dayShifts = useMemo(
    () =>
      shifts
        .filter(
          (s) =>
            toLocalDateKey(s.startTime) === selectedDayKey ||
            (s.endTime !== null && toLocalDateKey(s.endTime) === selectedDayKey)
        )
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    [shifts, selectedDayKey]
  );

  const dayRests = useMemo(
    () =>
      rests
        .filter((r) => {
          const startKey = toLocalDateKey(r.startTime);
          const endKey = r.endTime ? toLocalDateKey(r.endTime) : toLocalDateKey(today);
          return selectedDayKey >= startKey && selectedDayKey <= endKey;
        })
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    [rests, selectedDayKey, today]
  );

  const dayFuel = useMemo(
    () => fuelLogs.filter((f) => toLocalDateKey(f.dateTime) === selectedDayKey),
    [fuelLogs, selectedDayKey]
  );

  const selectedDateDisplay = useMemo(() => {
    const [y, m, d] = selectedDayKey.split('-').map(Number);
    return formatDateShort(new Date(y, (m || 1) - 1, d || 1));
  }, [selectedDayKey]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSaveShiftEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShift) return;
    const startIso = fromDateTimeLocalValue(sStart);
    const endIso = sEnd.trim() ? fromDateTimeLocalValue(sEnd) : null;
    if (!startIso) {
      setEditError('Nederīgs sākuma laiks.');
      return;
    }
    const err = onUpdateShift(editingShift.id, {
      startTime: startIso,
      endTime: endIso,
      truckPlate: sTruck.trim().toUpperCase(),
      trailerPlate: sTrailer.trim().toUpperCase(),
      startOdometer: Number(sStartOdo) || 0,
      endOdometer: sEndOdo.trim() ? Number(sEndOdo) : null,
      notes: sNotes.trim(),
      isExtended10h: sIsExtended10h,
    });
    if (err) {
      setEditError(err);
      return;
    }
    setEditingShift(null);
  };

  const handleSaveRestEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRest) return;
    const startIso = fromDateTimeLocalValue(rStart);
    const endIso = rEnd.trim() ? fromDateTimeLocalValue(rEnd) : null;
    if (!startIso) {
      setEditError('Nederīgs sākuma laiks.');
      return;
    }
    const err = onUpdateRest(editingRest.id, {
      startTime: startIso,
      endTime: endIso,
      type: rType,
      notes: rNotes.trim(),
      isFerry: rIsFerry,
    });
    if (err) {
      setEditError(err);
      return;
    }
    setEditingRest(null);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#F4F4F6]">Kalendārs un dienas pārskats</h1>
        <p className="text-xs text-[#A1A1AA] mt-0.5">
          Darba dienas, iknedēļas atpūtas (24h/45h) un aktīvās darba nedēļas periods
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Monthly Calendar Grid */}
        <section className="lg:col-span-6 rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 sm:p-5 space-y-4">
          <div className="relative flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Iepriekšējais mēnesis"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] hover:bg-[#2E2E34]"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div ref={legendRef} className="relative flex items-center gap-1.5">
              <h2 className="text-base font-semibold text-[#F4F4F6]">
                {getLatvianMonthName(viewMonth)} {viewYear}
              </h2>
              <button
                type="button"
                data-testid="calendar-legend-trigger"
                onClick={() => setLegendOpen((open) => !open)}
                aria-label="Kalendāra krāsu un birku skaidrojums"
                aria-expanded={legendOpen}
                aria-haspopup="dialog"
                title="Krāsu un birku skaidrojums"
                className={`h-7 w-7 rounded-full border inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 ${
                  legendOpen
                    ? 'bg-orange-500/15 border-orange-500/50 text-orange-400'
                    : 'bg-[#242428] border-[#2E2E34] text-[#A1A1AA] hover:text-[#F4F4F6] hover:border-[#3A3A42]'
                }`}
              >
                <Info className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              {legendOpen && (
                <div
                  role="dialog"
                  aria-label="Kalendāra apzīmējumi"
                  data-testid="calendar-legend-popover"
                  className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-30 w-64 max-w-[calc(100vw-3rem)] rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] shadow-2xl p-3.5 space-y-2.5 text-left"
                >
                  <div className="text-xs font-semibold text-[#F4F4F6] pb-1.5 border-b border-[#2E2E34]">
                    Kalendāra apzīmējumi
                  </div>
                  <div className="space-y-2 text-xs text-[#A1A1AA]">
                    <div className="flex items-center gap-2.5">
                      <span className="w-3.5 h-3.5 rounded bg-emerald-500/30 border border-emerald-500/60 shrink-0" />
                      <span>Darba diena (aktīvā nedēļa)</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400 font-mono text-[10px] font-semibold leading-none shrink-0">
                        10h
                      </span>
                      <span>Pagarinātā 10h braukšanas diena</span>
                    </div>
                    <div
                      data-testid="calendar-legend-9h"
                      className="flex items-center gap-2.5"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-violet-500/25 border border-violet-500/40 text-violet-300 font-mono text-[10px] font-semibold leading-none shrink-0">
                        9h
                      </span>
                      <span>Saīsinātā 9h atpūta / 15h maiņa</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-3.5 h-3.5 rounded bg-sky-500/25 border border-sky-500/50 shrink-0" />
                      <span>Iknedēļas atpūta (24h/45h)</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={nextMonth}
              aria-label="Nākamais mēnesis"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] hover:bg-[#2E2E34]"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {getLatvianWeekdayShortHeaders().map((w) => (
              <div key={w} className="text-xs font-medium text-[#71717A] py-1">
                {w}
              </div>
            ))}

            {calendarDays.map((cell) => {
              const isSelected = cell.key === selectedDayKey;
              const isToday = cell.key === toLocalDateKey(today);
              const hasWork = workDaySet.has(cell.key);
              const has10h = extended10hDaySet.has(cell.key);
              const has9h = reduced9hDaySet.has(cell.key);
              const has15h = shiftOver13hDaySet.has(cell.key);
              const weeklyRest = weeklyRestDayMap.get(cell.key);
              const inActiveWeek = isInActiveWorkWeek(cell.date);

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedDayKey(cell.key)}
                  aria-label={`${cell.date.getDate()}. ${getLatvianMonthName(cell.date.getMonth())}${
                    hasWork ? ', darba diena' : ''
                  }${has10h ? ', 10h braukšanas diena' : ''}${
                    has9h ? ', saīsinātā 9h atpūta' : ''
                  }${has15h ? ', 15h maiņa' : ''}${
                    weeklyRest ? `, iknedēļas atpūta ${weeklyRest}h` : ''
                  }`}
                  aria-pressed={isSelected}
                  className={`min-h-[54px] rounded-xl p-1 flex flex-col items-center justify-center gap-0.5 text-sm font-mono tabular-nums transition-colors border ${
                    isSelected
                      ? 'bg-amber-500 text-[#151419] border-amber-400 font-bold'
                      : weeklyRest
                      ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                      : inActiveWeek && hasWork
                      ? 'bg-emerald-500/15 text-[#F4F4F6] border-emerald-500/35'
                      : hasWork
                      ? 'bg-[#242428] text-[#F4F4F6] border-[#2E2E34]'
                      : inActiveWeek
                      ? 'bg-[#242428]/50 text-[#F4F4F6] border-[#2E2E34]'
                      : 'bg-transparent border-transparent text-[#A1A1AA] hover:bg-[#242428]'
                  } ${!cell.inMonth ? 'opacity-35' : ''} ${
                    isToday && !isSelected ? 'ring-1 ring-amber-500/70' : ''
                  }`}
                >
                  <span>{cell.date.getDate()}</span>
                  {weeklyRest ? (
                    <span className="text-[10px] leading-none font-sans font-medium">
                      {weeklyRest}h
                    </span>
                  ) : has10h || has9h ? (
                    <span className="flex items-center justify-center flex-wrap gap-0.5 leading-none">
                      {has10h && (
                        <span
                          data-testid="calendar-cell-10h-badge"
                          className={`text-[9px] leading-none font-mono font-semibold px-1 py-0.5 rounded ${
                            isSelected
                              ? 'bg-[#151419]/20 text-[#151419]'
                              : 'bg-orange-500/20 text-orange-400'
                          }`}
                        >
                          10h
                        </span>
                      )}
                      {has9h && (
                        <span
                          data-testid="calendar-cell-9h-badge"
                          className={`text-[9px] leading-none font-mono font-semibold px-1 py-0.5 rounded ${
                            isSelected
                              ? 'bg-[#151419]/20 text-[#151419]'
                              : 'bg-violet-500/25 text-violet-300'
                          }`}
                        >
                          9h
                        </span>
                      )}
                      {has15h && (
                        <span
                          data-testid="calendar-cell-15h-badge"
                          className={`hidden sm:inline text-[9px] leading-none font-mono font-semibold px-1 py-0.5 rounded ${
                            isSelected
                              ? 'bg-[#151419]/20 text-[#151419]'
                              : 'bg-violet-500/15 text-violet-300'
                          }`}
                        >
                          15h
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-[10px] leading-none font-sans font-medium">
                      {hasWork ? 'Darbs' : ''}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Compact Day Overview Panel */}
        <section
          aria-label="Dienas pārskats"
          className="lg:col-span-6 rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[#2E2E34]">
            <h2 className="text-base font-semibold text-[#F4F4F6]">
              Dienas pārskats · <span className="font-mono tabular-nums">{selectedDateDisplay}</span>
            </h2>
            <span className="text-xs text-[#A1A1AA] font-mono tabular-nums">
              {dayShifts.length} maiņas
              {fuelTrackingEnabled ? ` · ${dayFuel.length} uzpildes` : ''}
            </span>
          </div>

          {dayShifts.length === 0 &&
          dayRests.length === 0 &&
          (!fuelTrackingEnabled || dayFuel.length === 0) ? (
            <p className="py-6 text-sm text-[#A1A1AA] text-center">
              Šajā datumā nav reģistrētu maiņu vai atpūtas ierakstu.
            </p>
          ) : (
            <div className="space-y-4">
              {/* Shifts on selected day */}
              {dayShifts.map((shift) => {
                const restCtx = getShiftRestContext(shift, shifts, rests, nowMs);
                const durMs = restCtx.shiftDurationMs;
                return (
                  <div
                    key={shift.id}
                    className="rounded-xl bg-[#242428] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[#F4F4F6] font-mono tabular-nums">
                          <span>
                            {formatTimeHM(shift.startTime)} —{' '}
                            {shift.endTime ? formatTimeHM(shift.endTime) : 'aktīva'}{' '}
                            <span className="text-[#A1A1AA] font-normal">
                              ({formatDurationHM(durMs)})
                            </span>
                          </span>
                          {shift.isExtended10h && (
                            <span
                              data-testid="shift-10h-badge"
                              className="px-1.5 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/40 text-orange-400 text-[11px] font-mono font-semibold leading-none"
                            >
                              10h
                            </span>
                          )}
                          {restCtx.countsAsReduced9h && (
                            <span
                              data-testid="shift-9h-badge"
                              className="px-1.5 py-0.5 rounded-md bg-violet-500/20 border border-violet-500/40 text-violet-300 text-[11px] font-mono font-semibold leading-none"
                            >
                              9h
                            </span>
                          )}
                          {restCtx.isShiftOver13h && (
                            <span
                              data-testid="shift-15h-badge"
                              className="px-1.5 py-0.5 rounded-md bg-violet-500/15 border border-violet-500/35 text-violet-300 text-[11px] font-mono font-semibold leading-none"
                            >
                              15h
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#A1A1AA] mt-0.5 font-mono tabular-nums">
                          {shift.truckPlate} / {shift.trailerPlate || 'bez piekabes'} ·{' '}
                          <strong className="text-emerald-400">
                            {shift.distanceDriven !== null
                              ? `${shift.distanceDriven} km`
                              : 'procesā'}
                          </strong>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openShiftEditor(shift)}
                          aria-label={`Rediģēt maiņu ${formatTimeHM(shift.startTime)}`}
                          className="min-h-[38px] px-3 rounded-lg bg-[#1C1C1C] border border-[#2E2E34] hover:border-amber-500 text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Rediģēt
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteShift(shift.id)}
                          aria-label={`Dzēst maiņu ${formatTimeHM(shift.startTime)}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#1C1C1C] border border-[#2E2E34] text-[#A1A1AA] hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                      Odometrs: {shift.startOdometer.toLocaleString('lv-LV')} →{' '}
                      {shift.endOdometer !== null
                        ? shift.endOdometer.toLocaleString('lv-LV')
                        : '—'}{' '}
                      km
                    </div>

                    {/* Preceding / Following Rest Duration & EU 9h Reduced Rest Annotation */}
                    {(restCtx.precedingRest ||
                      restCtx.followingRest ||
                      restCtx.countsAsReduced9h) && (
                      <div
                        data-testid="shift-rest-context"
                        className="rounded-lg bg-[#1C1C1C] border border-[#2E2E34] px-3 py-2 space-y-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[#A1A1AA]">
                          {restCtx.precedingRest && (
                            <span className="inline-flex items-center gap-1.5">
                              <span>
                                Atpūta pirms:{' '}
                                <strong className="text-[#F4F4F6] font-medium">
                                  {formatDurationHM(restCtx.precedingRest.durationMs)}
                                </strong>
                              </span>
                              {restCtx.precedingRest.isReduced9h && (
                                <span className="px-1 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[10px] font-semibold leading-none">
                                  9h pauze
                                </span>
                              )}
                            </span>
                          )}
                          {restCtx.followingRest && (
                            <span className="inline-flex items-center gap-1.5">
                              <span>
                                Atpūta pēc:{' '}
                                <strong className="text-[#F4F4F6] font-medium">
                                  {formatDurationHM(restCtx.followingRest.durationMs)}
                                  {restCtx.followingRest.isOngoing ? ' (aktīva)' : ''}
                                </strong>
                              </span>
                              {restCtx.followingRest.isReduced9h && (
                                <span className="px-1 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[10px] font-semibold leading-none">
                                  9h pauze
                                </span>
                              )}
                            </span>
                          )}
                        </div>

                        {restCtx.countsAsReduced9h && (
                          <div
                            data-testid="shift-9h-reason"
                            className="text-[11px] text-violet-300 leading-snug"
                          >
                            {restCtx.reducedReason === 'shift_over_13h' &&
                            restCtx.windowRemainingRestMs !== null
                              ? `Skaitās kā 9h atpūta: >13h maiņa (${formatDurationHM(
                                  restCtx.shiftDurationMs
                                )} → ${formatDurationHM(
                                  restCtx.windowRemainingRestMs
                                )} atpūta 24h logā)`
                              : restCtx.reducedReason === 'both' && restCtx.followingRest
                              ? `Skaitās kā 9h atpūta: >13h maiņa (${formatDurationHM(
                                  restCtx.shiftDurationMs
                                )}) un ${formatDurationHM(
                                  restCtx.followingRest.durationMs
                                )} pauze`
                              : restCtx.followingRest
                              ? `Skaitās kā 9h atpūta: pauzes ilgums ${formatDurationHM(
                                  restCtx.followingRest.durationMs
                                )} (9h–11h)`
                              : 'Skaitās kā 9h saīsinātā atpūta'}
                          </div>
                        )}
                      </div>
                    )}

                    {shift.notes && (
                      <p className="text-xs text-[#F4F4F6]">{shift.notes}</p>
                    )}

                    {/* Start / End Coordinates + Embedded Light OSRM Mini-Map */}
                    {(shift.startLocation || shift.endLocation) && (
                      <ShiftCalendarMiniMap
                        shift={shift}
                        gpsMarks={gpsMarks}
                        nowMs={nowMs}
                      />
                    )}
                  </div>
                );
              })}

              {/* Rest periods on selected day */}
              {dayRests.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#A1A1AA]">Atpūtas periodi</div>
                  {dayRests.map((rest) => {
                    const durMs =
                      (rest.endTime ? new Date(rest.endTime).getTime() : nowMs) -
                      new Date(rest.startTime).getTime();
                    const isReduced9hRest = isCompletedReducedDailyRest(rest, nowMs);
                    return (
                      <div
                        key={rest.id}
                        className="rounded-xl bg-[#242428] px-3.5 py-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-sky-400">
                            <span>{REST_TYPE_LABELS[rest.type]}</span>
                            {isReduced9hRest && (
                              <span
                                data-testid="rest-9h-badge"
                                className="px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-500/40 text-violet-300 text-[10px] font-mono font-semibold leading-none"
                              >
                                9h pauze
                              </span>
                            )}
                            {rest.isFerry && (
                              <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                                <Ship className="w-3.5 h-3.5" />
                                Prāmis / vilciens
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                            {formatTimeHM(rest.startTime)} —{' '}
                            {rest.endTime ? formatTimeHM(rest.endTime) : 'aktīva'} (
                            {formatDurationHM(durMs)})
                          </div>
                          {rest.notes && (
                            <div className="text-xs text-[#A1A1AA] truncate">
                              {rest.notes}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openRestEditor(rest)}
                          aria-label={`Rediģēt atpūtu ${formatTimeHM(rest.startTime)}`}
                          className="min-h-[38px] px-3 rounded-lg bg-[#1C1C1C] border border-[#2E2E34] hover:border-amber-500 text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5 shrink-0"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Rediģēt
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Fuel Logs on selected day (only when fuel tracking is enabled) */}
              {fuelTrackingEnabled && dayFuel.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#A1A1AA]">Degvielas uzpildes</div>
                  {dayFuel.map((fuel) => (
                    <div
                      key={fuel.id}
                      className="rounded-xl bg-[#242428] px-3.5 py-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 text-xs space-y-0.5">
                        <div className="font-mono tabular-nums text-[#F4F4F6] font-semibold">
                          {fuel.liters} L dīzelis
                          {fuel.totalCost !== null ? ` · ${fuel.totalCost.toFixed(2)} €` : ''}
                          {fuel.adBlueLiters !== null ? ` · AdBlue ${fuel.adBlueLiters} L` : ''}
                        </div>
                        <div className="text-[#A1A1AA] font-mono tabular-nums">
                          {formatTimeHM(fuel.dateTime)} · {fuel.truckPlate} ·{' '}
                          {fuel.odometer.toLocaleString('lv-LV')} km
                          {fuel.notes ? ` · ${fuel.notes}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteFuel(fuel.id)}
                        aria-label={`Dzēst uzpildi ${fuel.liters} L`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#1C1C1C] border border-[#2E2E34] text-[#A1A1AA] hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Edit Shift Modal (with Smart Time Correction) */}
      <Modal
        isOpen={Boolean(editingShift)}
        onClose={() => setEditingShift(null)}
        title="Rediģēt maiņu"
        subtitle="Laika izmaiņas automātiski izlīdzinās blakus esošās atpūtas"
      >
        <form onSubmit={handleSaveShiftEdit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-s-start" className="block text-xs text-[#A1A1AA] mb-1">
                Sākuma laiks
              </label>
              <input
                id="edit-s-start"
                type="datetime-local"
                value={sStart}
                onChange={(e) => setSStart(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm"
                required
              />
            </div>
            <div>
              <label htmlFor="edit-s-end" className="block text-xs text-[#A1A1AA] mb-1">
                Beigu laiks (tukšs = aktīva)
              </label>
              <input
                id="edit-s-end"
                type="datetime-local"
                value={sEnd}
                onChange={(e) => setSEnd(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-s-truck" className="block text-xs text-[#A1A1AA] mb-1">
                Vilcējs
              </label>
              <input
                id="edit-s-truck"
                type="text"
                value={sTruck}
                onChange={(e) => setSTruck(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono uppercase text-sm"
              />
            </div>
            <div>
              <label htmlFor="edit-s-trailer" className="block text-xs text-[#A1A1AA] mb-1">
                Piekabe
              </label>
              <input
                id="edit-s-trailer"
                type="text"
                value={sTrailer}
                onChange={(e) => setSTrailer(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono uppercase text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-s-odo1" className="block text-xs text-[#A1A1AA] mb-1">
                Sākuma odometrs
              </label>
              <input
                id="edit-s-odo1"
                type="number"
                value={sStartOdo}
                onChange={(e) => setSStartOdo(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="edit-s-odo2" className="block text-xs text-[#A1A1AA] mb-1">
                Beigu odometrs
              </label>
              <input
                id="edit-s-odo2"
                type="number"
                value={sEndOdo}
                onChange={(e) => setSEndOdo(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm"
              />
            </div>
          </div>

          {/* 10h Extended Driving Day Toggle inside Edit Shift Modal */}
          <div className="rounded-xl bg-[#242428] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Gauge
                  className={`w-4 h-4 shrink-0 ${
                    sIsExtended10h ? 'text-orange-400' : 'text-[#A1A1AA]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4F4F6]">
                    10h braukšanas diena
                  </div>
                  <div className="text-[11px] text-[#71717A]">
                    Pagarinātā diena — atļauta līdz 2x nedēļā
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                data-testid="edit-shift-10h-toggle"
                aria-checked={sIsExtended10h}
                aria-label="10h braukšanas diena"
                onClick={() => {
                  const nextVal = !sIsExtended10h;
                  if (
                    editingShift &&
                    nextVal &&
                    wouldExceedExtended10hLimit(shifts, weeklyStatus, editingShift.id, true)
                  ) {
                    setSLimitWarning(true);
                    return;
                  }
                  setSLimitWarning(false);
                  setSIsExtended10h(nextVal);
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                  sIsExtended10h
                    ? 'bg-orange-500 border-orange-400'
                    : 'bg-[#151419] border-[#2E2E34]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-[#F4F4F6] transition-transform ${
                    sIsExtended10h ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            {sLimitWarning && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs text-orange-300 leading-relaxed pt-1"
              >
                <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                <span>{EXTENDED_10H_LIMIT_WARNING}</span>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="edit-s-notes" className="block text-xs text-[#A1A1AA] mb-1">
              Piezīmes
            </label>
            <input
              id="edit-s-notes"
              type="text"
              value={sNotes}
              onChange={(e) => setSNotes(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] text-sm"
            />
          </div>

          {editError && <p className="text-sm text-red-400">{editError}</p>}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditingShift(null)}
              className="min-h-[46px] px-4 rounded-xl bg-[#242428] text-sm text-[#F4F4F6]"
            >
              Atcelt
            </button>
            <button
              type="submit"
              className="min-h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold"
            >
              Saglabāt
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Rest Modal (with Smart Time Correction) */}
      <Modal
        isOpen={Boolean(editingRest)}
        onClose={() => setEditingRest(null)}
        title="Rediģēt atpūtu"
        subtitle="Laika izmaiņas automātiski izlīdzinās blakus esošās maiņas"
      >
        <form onSubmit={handleSaveRestEdit} className="space-y-3.5">
          <div>
            <label htmlFor="edit-r-type" className="block text-xs text-[#A1A1AA] mb-1">
              Atpūtas veids
            </label>
            <select
              id="edit-r-type"
              value={rType}
              onChange={(e) => setRType(e.target.value as RestType)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] text-sm"
            >
              <option value="daily">Ikdienas atpūta</option>
              <option value="weekly_24">Iknedēļas atpūta (24h)</option>
              <option value="weekly_45">Iknedēļas atpūta (45h)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-r-start" className="block text-xs text-[#A1A1AA] mb-1">
                Sākuma laiks
              </label>
              <input
                id="edit-r-start"
                type="datetime-local"
                value={rStart}
                onChange={(e) => setRStart(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm"
                required
              />
            </div>
            <div>
              <label htmlFor="edit-r-end" className="block text-xs text-[#A1A1AA] mb-1">
                Beigu laiks (tukšs = aktīva)
              </label>
              <input
                id="edit-r-end"
                type="datetime-local"
                value={rEnd}
                onChange={(e) => setREnd(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm"
              />
            </div>
          </div>

          {/* Ferry / Train Rest Toggle inside Edit Rest Modal */}
          <div className="rounded-xl bg-[#242428] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Ship className={`w-4 h-4 shrink-0 ${rIsFerry ? 'text-sky-400' : 'text-[#A1A1AA]'}`} />
                <span className="text-sm font-medium text-[#F4F4F6]">
                  Atpūta uz prāmja / vilciena
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={rIsFerry}
                aria-label="Atpūta uz prāmja / vilciena"
                onClick={() => {
                  const nextVal = !rIsFerry;
                  setRIsFerry(nextVal);
                  setRNotes((prev) => applyFerryNoteSync(prev, nextVal));
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                  rIsFerry
                    ? 'bg-sky-500 border-sky-400'
                    : 'bg-[#151419] border-[#2E2E34]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-[#F4F4F6] transition-transform ${
                    rIsFerry ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            {rIsFerry && (
              <p className="text-xs text-sky-300 leading-relaxed">
                {FERRY_EU_RULE_HINT}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="edit-r-notes" className="block text-xs text-[#A1A1AA] mb-1">
              Piezīmes
            </label>
            <input
              id="edit-r-notes"
              type="text"
              value={rNotes}
              onChange={(e) => setRNotes(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] text-sm"
            />
          </div>

          {editError && <p className="text-sm text-red-400">{editError}</p>}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditingRest(null)}
              className="min-h-[46px] px-4 rounded-xl bg-[#242428] text-sm text-[#F4F4F6]"
            >
              Atcelt
            </button>
            <button
              type="submit"
              className="min-h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold"
            >
              Saglabāt
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
