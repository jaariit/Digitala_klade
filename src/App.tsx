import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Calendar as CalendarIcon,
  Clock,
  ExternalLink,
  History,
  Map as MapIcon,
  Search,
  Settings,
  Smartphone,
  Timer,
  Truck,
  WifiOff,
} from 'lucide-react';
import type {
  AppDataState,
  AppSettings,
  GpsMark,
  GpsMarkCategory,
  NavTab,
  RestType,
  UndoSnapshot,
} from './types/models';
import { EXTENDED_10H_LIMIT_WARNING, GPS_CATEGORY_LABELS } from './types/models';
import { loadAppState, saveAppState } from './utils/db';
import { createEmptyState, createSeedData } from './utils/seedData';
import {
  addFuelLogOperation,
  addGpsMarkOperation,
  cloneState,
  endShiftOperation,
  getActiveRest,
  getActiveShift,
  getPreviousShiftDefaults,
  loadUndoHistoryFromStorage,
  pushUndoSnapshot,
  restoreFromUndoSnapshot,
  saveUndoHistoryToStorage,
  startShiftOperation,
  swapTrailerOperation,
  toggleRestFerryOperation,
  toggleShiftExtended10hOperation,
  updateRestWithSmartCorrection,
  updateShiftWithSmartCorrection,
  validateBackupPayload,
} from './utils/stateOperations';
import {
  computeDailyWindowStatus,
  computeWeeklyRestStatus,
  wouldExceedExtended10hLimit,
} from './utils/euRules';
import {
  buildGoogleMapsUrl,
  formatDateTimeShort,
  formatDayMonthHM,
  formatDurationHM,
  formatDurationHMS,
  formatLatvianHeaderDate,
} from './utils/dateTime';
import { playTachoAlertSound } from './utils/sound';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWA';
import { ActiveTimerCard } from './components/ActiveTimerCard';
import { EuRegulationCards } from './components/EuRegulationCards';
import {
  AddFuelModal,
  EditActiveTimeModal,
  EndShiftModal,
  StartShiftModal,
} from './components/ShiftActionModals';
import {
  SettingsModal,
  TachoModal,
  type TachoTimerState,
  UndoHistoryModal,
} from './components/HeaderModals';
import {
  EndShiftGpsPromptModal,
  type EndShiftGpsPromptPayload,
  GpsNoteModal,
  QuickGpsModal,
} from './components/QuickGpsModal';
import { DraggableGpsFab } from './components/DraggableGpsFab';
import { MapTabView, type MapExternalFocus } from './components/MapTabView';
import { TrailersTabView } from './components/TrailersTabView';
import { CalendarTabView, type CalendarDateJump } from './components/CalendarTabView';
import { StatsTabView } from './components/StatsTabView';
import { GlobalSearchModal } from './components/GlobalSearchModal';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Galvenais', icon: Clock },
  { id: 'map', label: 'Karte', icon: MapIcon },
  { id: 'trailers', label: 'Piekabes', icon: Truck },
  { id: 'calendar', label: 'Kalendārs', icon: CalendarIcon },
  { id: 'stats', label: 'Statistika', icon: BarChart3 },
];

export default function App() {
  const [data, setData] = useState<AppDataState | null>(null);
  const [undoHistory, setUndoHistory] = useState<UndoSnapshot[]>([]);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toast, setToast] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  // Modal open flags
  const [startShiftOpen, setStartShiftOpen] = useState(false);
  const [endShiftOpen, setEndShiftOpen] = useState(false);
  const [editActiveTimeOpen, setEditActiveTimeOpen] = useState(false);
  const [quickGpsOpen, setQuickGpsOpen] = useState(false);
  const [noteModalMark, setNoteModalMark] = useState<GpsMark | null>(null);
  const [endShiftGpsPrompt, setEndShiftGpsPrompt] =
    useState<EndShiftGpsPromptPayload | null>(null);
  const [addFuelOpen, setAddFuelOpen] = useState(false);
  const [tachoOpen, setTachoOpen] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showLastFull45h, setShowLastFull45h] = useState(false);
  const [calendarDateJump, setCalendarDateJump] = useState<CalendarDateJump | null>(null);
  const [mapFocusJump, setMapFocusJump] = useState<MapExternalFocus | null>(null);

  // Taho 4:30 / 0:45 countdown timer
  const [tacho, setTacho] = useState<TachoTimerState>({
    presetMinutes: 270,
    remainingMs: 270 * 60_000,
    running: false,
    finished: false,
  });

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const toastTimerRef = useRef<number | null>(null);
  const dataRef = useRef<AppDataState | null>(null);
  dataRef.current = data;

  const showToast = useCallback(
    (
      message: string,
      options?: { actionLabel?: string; onAction?: () => void; durationMs?: number }
    ) => {
      setToast({
        message,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      const duration = options?.durationMs ?? (options?.actionLabel ? 6500 : 2800);
      toastTimerRef.current = window.setTimeout(() => setToast(null), duration);
    },
    []
  );

  // Load persisted IndexedDB state & localStorage undo history
  useEffect(() => {
    let active = true;
    loadAppState().then((loaded) => {
      if (!active) return;
      dataRef.current = loaded;
      setData(loaded);
    });
    setUndoHistory(loadUndoHistoryFromStorage());
    return () => {
      active = false;
    };
  }, []);

  // 1-second clock + Taho countdown tick
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
      setTacho((prev) => {
        if (!prev.running) return prev;
        const nextRem = prev.remainingMs - 1000;
        if (nextRem <= 0) {
          if (dataRef.current?.settings.soundEnabled !== false) {
            playTachoAlertSound();
          }
          return { ...prev, remainingMs: 0, running: false, finished: true };
        }
        return { ...prev, remainingMs: nextRem };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Ctrl+K / Cmd+K shortcut for Global Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Unified state mutation helper: computes next state cleanly, pushes Undo snapshot to localStorage + saves to IndexedDB
  const commitState = useCallback(
    (
      updater: (current: AppDataState) => AppDataState,
      actionLabel: string,
      toastMsg?: string
    ) => {
      const current = dataRef.current;
      if (!current) return;
      const nextState = updater(current);
      dataRef.current = nextState;
      setData(nextState);
      setUndoHistory((prevHist) => {
        const nextHist = pushUndoSnapshot(prevHist, current, actionLabel);
        saveUndoHistoryToStorage(nextHist);
        return nextHist;
      });
      saveAppState(nextState);
      if (toastMsg) showToast(toastMsg);
    },
    [showToast]
  );

  // Derived active records & EU rules
  const activeShift = useMemo(() => (data ? getActiveShift(data) : null), [data]);
  const activeRest = useMemo(() => (data ? getActiveRest(data) : null), [data]);
  const prevDefaults = useMemo(
    () =>
      data
        ? getPreviousShiftDefaults(data)
        : { odometer: 0, truckPlate: '', trailerPlate: '' },
    [data]
  );

  const lastKnownCoords = useMemo(() => {
    if (!data) return null;
    if (activeShift?.startLocation) return activeShift.startLocation;
    const sorted = [...data.shifts].sort(
      (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
    );
    for (const s of sorted) {
      if (s.endLocation) return s.endLocation;
      if (s.startLocation) return s.startLocation;
    }
    return data.gpsMarks[0] ? { lat: data.gpsMarks[0].lat, lng: data.gpsMarks[0].lng } : null;
  }, [data, activeShift]);

  const weeklyStatus = useMemo(
    () =>
      data
        ? computeWeeklyRestStatus(data.shifts, data.rests, data.settings, nowMs)
        : null,
    [data, nowMs]
  );

  const dailyStatus = useMemo(
    () =>
      data && weeklyStatus
        ? computeDailyWindowStatus(data.shifts, data.rests, weeklyStatus, nowMs)
        : null,
    [data, weeklyStatus, nowMs]
  );

  const headerDate = useMemo(() => formatLatvianHeaderDate(new Date(nowMs)), [nowMs]);

  // Handlers
  const handleStartShift = (input: Parameters<typeof startShiftOperation>[1]) => {
    commitState(
      (cur) => startShiftOperation(cur, input),
      `Sākta maiņa (${input.truckPlate})`,
      'Maiņa sākta'
    );
  };

  const handleEndShift = (input: Parameters<typeof endShiftOperation>[1]) => {
    const finishedShiftId = activeShift?.id ?? '';
    const dist = activeShift ? Math.max(0, input.endOdometer - activeShift.startOdometer) : 0;
    commitState(
      (cur) => endShiftOperation(cur, input),
      `Beigta maiņa (${dist} km)`,
      `Maiņa beigta (${dist} km) — sākta atpūtas uzskaite`
    );
    if (input.endLocation && finishedShiftId) {
      setEndShiftGpsPrompt({
        lat: input.endLocation.lat,
        lng: input.endLocation.lng,
        capturedAt: input.endTime,
        shiftId: finishedShiftId,
      });
    }
  };

  const handleToggleFerryRest = (restId: string, isFerry: boolean) => {
    commitState(
      (cur) => toggleRestFerryOperation(cur, restId, isFerry),
      isFerry ? 'Atzīmēta atpūta uz prāmja / vilciena' : 'Noņemta prāmja atzīme',
      isFerry
        ? 'Atpūta atzīmēta kā Prāmis / vilciens'
        : 'Prāmja / vilciena atzīme noņemta'
    );
  };

  const handleToggleExtended10h = (shiftId: string, isExtended10h: boolean): boolean => {
    if (!data || !weeklyStatus) return false;
    if (
      isExtended10h &&
      wouldExceedExtended10hLimit(data.shifts, weeklyStatus, shiftId, true)
    ) {
      showToast(EXTENDED_10H_LIMIT_WARNING, { durationMs: 4200 });
      return false;
    }
    commitState(
      (cur) => toggleShiftExtended10hOperation(cur, shiftId, isExtended10h),
      isExtended10h ? 'Atzīmēta 10h braukšanas diena' : 'Noņemta 10h braukšanas diena',
      isExtended10h
        ? 'Atzīmēta 10h pagarinātā braukšanas diena'
        : '10h braukšanas dienas atzīme noņemta'
    );
    return true;
  };

  const handleSmartShiftStartEdit = (shiftId: string, newStartIso: string): string | null => {
    if (!data) return 'Dati nav ielādēti.';
    const res = updateShiftWithSmartCorrection(data, shiftId, { startTime: newStartIso });
    if (res.error) return res.error;
    commitState(
      () => res.nextState,
      'Koriģēts maiņas sākuma laiks',
      'Laiks un iepriekšējā atpūta sinhronizēta'
    );
    return null;
  };

  const handleSmartRestStartEdit = (restId: string, newStartIso: string): string | null => {
    if (!data) return 'Dati nav ielādēti.';
    const res = updateRestWithSmartCorrection(data, restId, { startTime: newStartIso });
    if (res.error) return res.error;
    commitState(
      () => res.nextState,
      'Koriģēts atpūtas sākuma laiks',
      'Laiks un iepriekšējā maiņa sinhronizēta'
    );
    return null;
  };

  const handleInstantSaveGps = (
    category: GpsMarkCategory,
    lat: number,
    lng: number,
    createdAt: string
  ): GpsMark => {
    let created!: GpsMark;
    commitState(
      (cur) => {
        const res = addGpsMarkOperation(cur, category, lat, lng, createdAt, '');
        created = res.createdMark;
        return res.nextState;
      },
      `GPS atzīme: ${GPS_CATEGORY_LABELS[category]}`
    );
    showToast(`Saglabāta GPS atzīme: ${GPS_CATEGORY_LABELS[category]}`, {
      actionLabel: 'Pievienot piezīmi',
      onAction: () => {
        setToast(null);
        setNoteModalMark(created);
      },
    });
    return created;
  };

  const handleSaveEndShiftGpsPoint = (
    category: GpsMarkCategory,
    lat: number,
    lng: number,
    createdAt: string,
    note: string,
    shiftId: string
  ) => {
    commitState(
      (cur) =>
        addGpsMarkOperation(cur, category, lat, lng, createdAt, note, shiftId).nextState,
      `Maiņas beigu GPS atzīme: ${GPS_CATEGORY_LABELS[category]}`,
      `Beigu punkts saglabāts: ${GPS_CATEGORY_LABELS[category]}`
    );
  };

  const handleUpdateGpsNote = (markId: string, note: string) => {
    commitState(
      (cur) => {
        const next = cloneState(cur);
        const found = next.gpsMarks.find((m) => m.id === markId);
        if (found) found.note = note;
        return next;
      },
      'Pievienota GPS piezīme',
      'Piezīme saglabāta'
    );
  };

  const handleDeleteGpsMark = (id: string) => {
    commitState(
      (cur) => {
        const next = cloneState(cur);
        next.gpsMarks = next.gpsMarks.filter((m) => m.id !== id);
        return next;
      },
      'Dzēsta GPS atzīme',
      'GPS atzīme dzēsta'
    );
  };

  const handleSwapTrailer = (plate: string, startDateIso: string, notes: string) => {
    commitState(
      (cur) => swapTrailerOperation(cur, plate, startDateIso, notes),
      `Piekabināta piekabe ${plate}`,
      `Aktīvā piekabe: ${plate}`
    );
  };

  const handleUpdateTrailer = (
    id: string,
    updates: { plate: string; startDate: string; endDate: string | null; notes: string }
  ) => {
    commitState(
      (cur) => {
        const next = cloneState(cur);
        const trl = next.trailers.find((t) => t.id === id);
        if (trl) {
          trl.plate = updates.plate;
          trl.startDate = updates.startDate;
          trl.endDate = updates.endDate;
          trl.notes = updates.notes;
        }
        return next;
      },
      `Rediģēta piekabe ${updates.plate}`,
      'Puspiekabes ieraksts atjaunināts'
    );
  };

  const handleDetachActiveTrailer = (id: string) => {
    commitState(
      (cur) => {
        const next = cloneState(cur);
        const trl = next.trailers.find((t) => t.id === id);
        if (trl) trl.endDate = new Date().toISOString();
        return next;
      },
      'Atkabināta puspiekabe',
      'Puspiekabe atkabināta'
    );
  };

  const handleDeleteTrailer = (id: string) => {
    commitState(
      (cur) => {
        const next = cloneState(cur);
        next.trailers = next.trailers.filter((t) => t.id !== id);
        return next;
      },
      'Dzēsts puspiekabes ieraksts',
      'Ieraksts dzēsts'
    );
  };

  const handleAddFuel = (input: {
    dateTime: string;
    truckPlate: string;
    odometer: number;
    liters: number;
    totalCost: number | null;
    adBlueLiters: number | null;
    notes: string;
  }) => {
    commitState(
      (cur) => addFuelLogOperation(cur, input),
      `Degvielas uzpilde (${input.liters} L)`,
      `Saglabāta uzpilde (${input.liters} L)`
    );
  };

  const handleUpdateShiftFromCalendar = (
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
  ): string | null => {
    if (!data) return 'Dati nav ielādēti.';
    if (
      weeklyStatus &&
      updates.isExtended10h &&
      wouldExceedExtended10hLimit(data.shifts, weeklyStatus, shiftId, true)
    ) {
      return EXTENDED_10H_LIMIT_WARNING;
    }
    const res = updateShiftWithSmartCorrection(data, shiftId, updates);
    if (res.error) return res.error;
    commitState(() => res.nextState, 'Rediģēta maiņa kalendārā', 'Maiņa atjaunināta');
    return null;
  };

  const handleDeleteShift = (shiftId: string) => {
    commitState(
      (cur) => {
        const next = cloneState(cur);
        next.shifts = next.shifts.filter((s) => s.id !== shiftId);
        return next;
      },
      'Dzēsta maiņa',
      'Maiņa dzēsta'
    );
  };

  const handleUpdateRestFromCalendar = (
    restId: string,
    updates: {
      startTime: string;
      endTime: string | null;
      type: RestType;
      notes: string;
      isFerry: boolean;
    }
  ): string | null => {
    if (!data) return 'Dati nav ielādēti.';
    const res = updateRestWithSmartCorrection(data, restId, updates);
    if (res.error) return res.error;
    commitState(() => res.nextState, 'Rediģēta atpūta kalendārā', 'Atpūta atjaunināta');
    return null;
  };

  const handleDeleteFuel = (fuelId: string) => {
    commitState(
      (cur) => {
        const next = cloneState(cur);
        next.fuelLogs = next.fuelLogs.filter((f) => f.id !== fuelId);
        return next;
      },
      'Dzēsta degvielas uzpilde',
      'Uzpilde dzēsta'
    );
  };

  const handleUpdateSettings = (partial: Partial<AppSettings>) => {
    setData((cur) => {
      if (!cur) return cur;
      const next: AppDataState = {
        ...cur,
        settings: { ...cur.settings, ...partial },
      };
      saveAppState(next);
      return next;
    });
  };

  const handleRestoreSnapshot = (snapshotId: string) => {
    if (!data) return;
    const result = restoreFromUndoSnapshot(undoHistory, data, snapshotId);
    if (!result) return;
    setData(result.restoredState);
    setUndoHistory(result.nextHistory);
    saveAppState(result.restoredState);
    saveUndoHistoryToStorage(result.nextHistory);
    showToast('Stāvoklis atjaunots (arī šo var atsaukt)');
  };

  const handleExportJson = () => {
    if (!data) return;
    const payload = {
      app: 'Fūrista Darba Klade',
      version: 1,
      exportedAt: new Date().toISOString(),
      data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `furista-darba-klade-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (jsonText: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(jsonText);
      const res = validateBackupPayload(parsed);
      if (!res.valid || !res.data) {
        return { ok: false, message: res.error || 'Nederīgs rezerves kopijas fails.' };
      }
      commitState(
        () => res.data!,
        'Importēta JSON rezerves kopija',
        'Dati veiksmīgi importēti'
      );
      return {
        ok: true,
        message: `Importētas ${res.data.shifts.length} maiņas un ${res.data.gpsMarks.length} GPS atzīmes.`,
      };
    } catch {
      return { ok: false, message: 'Neizdevās nolasīt JSON failu.' };
    }
  };

  const handleResetDemoData = () => {
    commitState(() => createSeedData(), 'Atjaunoti parauga dati', 'Parauga dati ielādēti');
  };

  const handleClearAllData = () => {
    commitState(() => createEmptyState(), 'Notīrīti visi dati', 'Visi dati notīrīti');
  };

  if (!data || !weeklyStatus || !dailyStatus) {
    return (
      <div className="min-h-screen bg-[#151419] text-[#F4F4F6] flex items-center justify-center p-6">
        <div className="text-sm text-[#A1A1AA]">Ielādē darba kladi...</div>
      </div>
    );
  }

  const recentShifts = [...data.shifts]
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
    .slice(0, 3);
  const recentMarks = data.gpsMarks.slice(0, 3);

  return (
    <div className="min-h-screen bg-[#151419] text-[#F4F4F6] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#1C1C1C] border-r border-[#2E2E34] sticky top-0 h-screen p-4 justify-between">
        <div className="space-y-6">
          <div className="px-2 pt-1">
            <div className="text-lg font-bold tracking-tight text-[#F4F4F6] whitespace-nowrap">
              Fūrista Darba Klade
            </div>
            <div className="text-xs text-[#A1A1AA] mt-0.5">
              Offline darba un maršrutu uzskaite
            </div>
          </div>

          <nav aria-label="Galvenā navigācija" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#242428] text-amber-400 border border-[#2E2E34]'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-[#242428]/60'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-[#2E2E34]">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => install()}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Smartphone className="w-4 h-4" />
              Instalēt lietotni
            </button>
          )}
          <div className="px-2 text-xs text-[#71717A] font-mono tabular-nums">
            Vilcējs: {data.settings.defaultTruckPlate || '—'} · Piekabe:{' '}
            {data.settings.defaultTrailerPlate || '—'}
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header with Date/ISO Week + Compact 2-Column Weekly Rest Bar */}
        <header className="sticky top-0 z-30 bg-[#151419]/95 backdrop-blur-sm border-b border-[#2E2E34] px-4 sm:px-6 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <div className="text-sm sm:text-base font-semibold text-[#F4F4F6] truncate">
                {headerDate.full}
              </div>
              <div className="text-xs text-[#A1A1AA] font-mono tabular-nums whitespace-nowrap">
                · {headerDate.isoWeek}. nedēļa
              </div>
            </div>

            {/* Header Quick Action Icons: Global Search, Taho Timer, Undo History, Settings */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Meklēt visu"
                title="Meklēt visu (Ctrl+K)"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#1C1C1C] border border-[#2E2E34] text-[#F4F4F6] hover:bg-[#242428] hover:border-amber-500/50 inline-flex items-center justify-center transition-colors"
              >
                <Search className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setTachoOpen(true)}
                aria-label="Taho taimeris"
                title="Taho taimeris (4:30 / 0:45)"
                className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  tacho.finished
                    ? 'bg-red-500/20 border-red-500 text-red-300'
                    : tacho.running
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                    : 'bg-[#1C1C1C] border-[#2E2E34] text-[#F4F4F6] hover:bg-[#242428]'
                }`}
              >
                <Timer className="w-5 h-5 shrink-0" />
                {(tacho.running || tacho.finished) && (
                  <span className="text-xs font-mono font-semibold tabular-nums">
                    {formatDurationHMS(tacho.remainingMs)}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setUndoOpen(true)}
                aria-label={`Darbību vēsture (Undo), ${undoHistory.length} ieraksti`}
                title="Darbību vēsture (Undo)"
                className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-[#1C1C1C] border border-[#2E2E34] text-[#F4F4F6] hover:bg-[#242428] inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <History className="w-5 h-5 shrink-0" />
                {undoHistory.length > 0 && (
                  <span className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                    {undoHistory.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Iestatījumi"
                title="Iestatījumi un rezerves kopijas"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#1C1C1C] border border-[#2E2E34] text-[#F4F4F6] hover:bg-[#242428] inline-flex items-center justify-center transition-colors"
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Compact 2-Column Weekly Rest Capsules */}
          <div
            data-testid="header-weekly-rest-bar"
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] sm:grid-cols-2 gap-1.5 sm:gap-2"
          >
            <div className="rounded-lg bg-[#1C1C1C] border border-[#2E2E34] px-2 sm:px-2.5 py-1.5 text-[10.5px] sm:text-xs tracking-tight sm:tracking-normal font-mono tabular-nums truncate">
              <span className="text-[#A1A1AA] font-sans">
                Pēdējā
                {weeklyStatus.lastWeeklyRestKind
                  ? ` (${weeklyStatus.lastWeeklyRestKind}h)`
                  : ''}
                :{' '}
              </span>
              <span className="text-[#F4F4F6] font-medium">
                {weeklyStatus.lastWeeklyRestEndIso
                  ? formatDayMonthHM(weeklyStatus.lastWeeklyRestEndIso)
                  : '—'}
              </span>
            </div>

            <button
              type="button"
              data-testid="header-next-45h-toggle"
              onClick={() => setShowLastFull45h((prev) => !prev)}
              aria-pressed={showLastFull45h}
              aria-label={
                showLastFull45h
                  ? 'Rādīt nākamo plānoto iknedēļas atpūtu'
                  : 'Rādīt pēdējo pabeigto 45h iknedēļas atpūtu'
              }
              title={
                showLastFull45h
                  ? 'Uzspied, lai redzētu nākamo plānoto atpūtu'
                  : 'Uzspied, lai redzētu pēdējo pabeigto 45h atpūtu'
              }
              className={`rounded-lg border px-2 sm:px-2.5 py-1.5 text-[10.5px] sm:text-xs tracking-tight sm:tracking-normal font-mono tabular-nums flex items-center justify-between gap-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 cursor-pointer ${
                showLastFull45h
                  ? 'bg-[#242428] border-orange-500/50 hover:border-orange-400/70'
                  : 'bg-[#1C1C1C] border-orange-500/30 hover:bg-[#242428] hover:border-orange-500/55'
              }`}
            >
              <span className="truncate">
                {showLastFull45h ? (
                  <>
                    <span className="text-[#A1A1AA] font-sans">Pēdējā (45h): </span>
                    <span className="text-amber-300 font-medium">
                      {weeklyStatus.lastFull45hRestEndIso
                        ? formatDayMonthHM(weeklyStatus.lastFull45hRestEndIso)
                        : '—'}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[#A1A1AA] font-sans">
                      Nākamā ({weeklyStatus.effectiveTargetHours}h):{' '}
                    </span>
                    <span className="text-orange-400 font-medium">
                      {weeklyStatus.weeklyRestDeadlineIso
                        ? formatDayMonthHM(weeklyStatus.weeklyRestDeadlineIso)
                        : '—'}
                    </span>
                  </>
                )}
              </span>
              <ArrowLeftRight
                className={`w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 transition-colors ${
                  showLastFull45h ? 'text-orange-400' : 'text-[#71717A]'
                }`}
                aria-hidden="true"
              />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-24 lg:pb-10">
          {activeTab === 'home' && (
            <div className="space-y-5">
              {/* Hero Active Timer Card */}
              <ActiveTimerCard
                activeShift={activeShift}
                activeRest={activeRest}
                dailyStatus={dailyStatus}
                lastFull45hRestEndIso={weeklyStatus.lastFull45hRestEndIso}
                extended10hDaysUsed={weeklyStatus.extended10hDaysUsed}
                nowMs={nowMs}
                defaultTruck={data.settings.defaultTruckPlate}
                defaultTrailer={data.settings.defaultTrailerPlate}
                fuelTrackingEnabled={data.settings.fuelTrackingEnabled}
                onOpenStartShift={() => setStartShiftOpen(true)}
                onOpenEndShift={() => setEndShiftOpen(true)}
                onOpenEditActiveTime={() => setEditActiveTimeOpen(true)}
                onOpenAddFuel={() => setAddFuelOpen(true)}
                onToggleFerryRest={handleToggleFerryRest}
                onToggleExtended10h={handleToggleExtended10h}
              />

              {/* EU 561/2006 Regulation Helper Cards (or interactive Rest Thresholds when resting) */}
              <EuRegulationCards
                daily={dailyStatus}
                weekly={weeklyStatus}
                activeRestStartIso={activeRest?.startTime ?? null}
                nowMs={nowMs}
                manualWeeklyTarget={data.settings.manualWeeklyRestTarget}
                onChangeWeeklyTarget={(target) =>
                  handleUpdateSettings({ manualWeeklyRestTarget: target })
                }
                onJumpToCalendarDate={(dateKey) => {
                  setCalendarDateJump({ dateKey, nonce: Date.now() });
                  setActiveTab('calendar');
                }}
              />

              {/* Compact Secondary Summary Grid: Recent Shifts + Recent GPS Marks */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-[#F4F4F6]">
                      Pēdējās maiņas
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('calendar')}
                      className="text-xs font-medium text-amber-400 hover:underline min-h-[36px] px-2"
                    >
                      Skatīt kalendārā
                    </button>
                  </div>

                  {recentShifts.length === 0 ? (
                    <p className="text-sm text-[#A1A1AA] py-4">
                      Vēl nav reģistrētu maiņu.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#2E2E34]">
                      {recentShifts.map((shift) => {
                        const durMs =
                          (shift.endTime ? new Date(shift.endTime).getTime() : nowMs) -
                          new Date(shift.startTime).getTime();
                        return (
                          <div
                            key={shift.id}
                            className="py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-sm font-medium text-[#F4F4F6] font-mono tabular-nums truncate">
                                <span className="truncate">
                                  {formatDateTimeShort(shift.startTime)} · {formatDurationHM(durMs)}
                                </span>
                                {shift.isExtended10h && (
                                  <span
                                    data-testid="recent-shift-10h-badge"
                                    className="px-1.5 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/40 text-orange-400 text-[10px] font-mono font-semibold leading-none shrink-0"
                                  >
                                    10h
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-[#A1A1AA] font-mono truncate mt-0.5">
                                {shift.truckPlate} / {shift.trailerPlate || '—'}
                                {shift.notes ? ` · ${shift.notes}` : ''}
                              </div>
                            </div>
                            <div className="text-sm font-bold font-mono tabular-nums text-emerald-400 whitespace-nowrap shrink-0">
                              {shift.distanceDriven !== null
                                ? `${shift.distanceDriven} km`
                                : 'Aktīva'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-[#F4F4F6]">
                      Pēdējās GPS atzīmes
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('map')}
                      className="text-xs font-medium text-amber-400 hover:underline min-h-[36px] px-2"
                    >
                      Atvērt karti
                    </button>
                  </div>

                  {recentMarks.length === 0 ? (
                    <p className="text-sm text-[#A1A1AA] py-4">
                      Vēl nav saglabātu GPS punktu.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#2E2E34]">
                      {recentMarks.map((mark) => (
                        <div
                          key={mark.id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-amber-400">
                              {GPS_CATEGORY_LABELS[mark.category]}{' '}
                              <span className="text-[#A1A1AA] font-mono font-normal">
                                · {formatDateTimeShort(mark.createdAt)}
                              </span>
                            </div>
                            <div className="text-sm text-[#F4F4F6] truncate mt-0.5">
                              {mark.note || `${mark.lat.toFixed(4)}, ${mark.lng.toFixed(4)}`}
                            </div>
                          </div>
                          <a
                            href={buildGoogleMapsUrl(mark.lat, mark.lng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Atvērt Google Maps: ${GPS_CATEGORY_LABELS[mark.category]}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] hover:border-amber-500 shrink-0"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeTab === 'map' && (
            <MapTabView
              shifts={data.shifts}
              gpsMarks={data.gpsMarks}
              externalFocusPoint={mapFocusJump}
              onOpenQuickGps={() => setQuickGpsOpen(true)}
              onDeleteGpsMark={handleDeleteGpsMark}
            />
          )}

          {activeTab === 'trailers' && (
            <TrailersTabView
              trailers={data.trailers}
              onSwapTrailer={handleSwapTrailer}
              onUpdateTrailer={handleUpdateTrailer}
              onDetachActiveTrailer={handleDetachActiveTrailer}
              onDeleteTrailer={handleDeleteTrailer}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarTabView
              shifts={data.shifts}
              rests={data.rests}
              gpsMarks={data.gpsMarks}
              fuelLogs={data.fuelLogs}
              fuelTrackingEnabled={data.settings.fuelTrackingEnabled}
              weeklyStatus={weeklyStatus}
              selectedDateJump={calendarDateJump}
              nowMs={nowMs}
              onUpdateShift={handleUpdateShiftFromCalendar}
              onDeleteShift={handleDeleteShift}
              onUpdateRest={handleUpdateRestFromCalendar}
              onDeleteFuel={handleDeleteFuel}
            />
          )}

          {activeTab === 'stats' && (
            <StatsTabView
              shifts={data.shifts}
              fuelLogs={data.fuelLogs}
              fuelTrackingEnabled={data.settings.fuelTrackingEnabled}
              nowMs={nowMs}
            />
          )}
        </main>

        {/* Mobile Bottom Tab Bar (64px) */}
        <nav
          aria-label="Mobilā navigācija"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-[#1C1C1C]/95 backdrop-blur-md border-t border-[#2E2E34] grid grid-cols-5 items-center"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`h-full min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-amber-400' : 'text-[#A1A1AA]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none truncate max-w-full px-1">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Offline Connectivity Banner (only visible when browser is offline) */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-5 left-4 z-40 rounded-xl bg-[#242428] border border-amber-500/50 px-3.5 py-2 text-xs text-amber-300 flex items-center gap-2 shadow-lg"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          Bezsaistes režīms — dati saglabājas lokāli
        </div>
      )}

      {/* Action Confirmation Toast (with optional quick action button) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="action-toast"
          className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-40 rounded-xl bg-[#242428] border border-[#2E2E34] px-4 py-2.5 text-sm font-medium text-[#F4F4F6] shadow-2xl flex items-center justify-between gap-3 sm:min-w-[340px] max-w-md"
        >
          <span className="min-w-0 truncate">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={toast.onAction}
              className="min-h-[36px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#151419] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}

      {/* Freely Draggable Floating Quick GPS Button */}
      <DraggableGpsFab onOpenQuickGps={() => setQuickGpsOpen(true)} />

      {/* Modals */}
      <StartShiftModal
        isOpen={startShiftOpen}
        onClose={() => setStartShiftOpen(false)}
        defaultOdometer={prevDefaults.odometer}
        defaultTruckPlate={prevDefaults.truckPlate}
        defaultTrailerPlate={prevDefaults.trailerPlate}
        lastKnownCoords={lastKnownCoords}
        onConfirm={handleStartShift}
      />

      <EndShiftModal
        isOpen={endShiftOpen}
        onClose={() => setEndShiftOpen(false)}
        activeShift={activeShift}
        recommendedWeeklyHours={weeklyStatus.recommendedHours}
        onConfirm={handleEndShift}
      />

      <EditActiveTimeModal
        isOpen={editActiveTimeOpen}
        onClose={() => setEditActiveTimeOpen(false)}
        activeShift={activeShift}
        activeRest={activeRest}
        onSaveShiftStart={handleSmartShiftStartEdit}
        onSaveRestStart={handleSmartRestStartEdit}
      />

      <QuickGpsModal
        isOpen={quickGpsOpen}
        onClose={() => setQuickGpsOpen(false)}
        lastKnownCoords={lastKnownCoords}
        onInstantSave={handleInstantSaveGps}
      />

      <GpsNoteModal
        mark={noteModalMark}
        onClose={() => setNoteModalMark(null)}
        onSaveNote={handleUpdateGpsNote}
      />

      <EndShiftGpsPromptModal
        payload={endShiftGpsPrompt}
        onClose={() => setEndShiftGpsPrompt(null)}
        onSaveEndPoint={handleSaveEndShiftGpsPoint}
      />

      <AddFuelModal
        isOpen={addFuelOpen}
        onClose={() => setAddFuelOpen(false)}
        defaultTruckPlate={activeShift?.truckPlate || data.settings.defaultTruckPlate}
        defaultOdometer={activeShift?.startOdometer || prevDefaults.odometer}
        onConfirm={handleAddFuel}
      />

      <TachoModal
        isOpen={tachoOpen}
        onClose={() => setTachoOpen(false)}
        timer={tacho}
        soundEnabled={data.settings.soundEnabled}
        onSelectPreset={(minutes) =>
          setTacho({
            presetMinutes: minutes,
            remainingMs: minutes * 60_000,
            running: false,
            finished: false,
          })
        }
        onToggleRun={() =>
          setTacho((prev) => ({
            ...prev,
            running: prev.remainingMs > 0 ? !prev.running : false,
            finished: false,
          }))
        }
        onReset={() =>
          setTacho((prev) => ({
            ...prev,
            remainingMs: prev.presetMinutes * 60_000,
            running: false,
            finished: false,
          }))
        }
        onToggleSound={() =>
          handleUpdateSettings({ soundEnabled: !data.settings.soundEnabled })
        }
      />

      <UndoHistoryModal
        isOpen={undoOpen}
        onClose={() => setUndoOpen(false)}
        history={undoHistory}
        onRestore={handleRestoreSnapshot}
      />

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={data.settings}
        onUpdateSettings={handleUpdateSettings}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onResetDemoData={handleResetDemoData}
        onClearAllData={handleClearAllData}
      />

      <GlobalSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        data={data}
        nowMs={nowMs}
        onJumpToCalendarDate={(dateKey) => {
          setCalendarDateJump({ dateKey, nonce: Date.now() });
          setActiveTab('calendar');
        }}
        onJumpToGpsMark={(mark) => {
          setMapFocusJump({
            lat: mark.lat,
            lng: mark.lng,
            zoom: 14,
            markId: mark.id,
            shiftId: mark.shiftId,
            nonce: Date.now(),
          });
          setActiveTab('map');
        }}
        onJumpToTrailers={() => setActiveTab('trailers')}
      />
    </div>
  );
}
