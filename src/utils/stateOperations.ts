import type {
  AppDataState,
  FuelLog,
  GeoPoint,
  GpsMark,
  GpsMarkCategory,
  RestPeriod,
  RestType,
  Shift,
  TrailerRecord,
  UndoSnapshot,
} from '../types/models';
import { FERRY_NOTE_TAG } from '../types/models';
import { classifyRestTypeByDuration } from './euRules';

export const UNDO_STORAGE_KEY = 'furista_darba_klade_undo_v1';
const MAX_UNDO_SNAPSHOTS = 40;

export function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function cloneState(state: AppDataState): AppDataState {
  return JSON.parse(JSON.stringify(state)) as AppDataState;
}

export function getActiveShift(state: AppDataState): Shift | null {
  return state.shifts.find((s) => s.endTime === null) ?? null;
}

export function getActiveRest(state: AppDataState): RestPeriod | null {
  return state.rests.find((r) => r.endTime === null) ?? null;
}

export function getActiveTrailer(state: AppDataState): TrailerRecord | null {
  return state.trailers.find((t) => t.endDate === null) ?? null;
}

export function getPreviousShiftDefaults(state: AppDataState): {
  odometer: number;
  truckPlate: string;
  trailerPlate: string;
} {
  const sorted = [...state.shifts].sort(
    (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
  );
  const latest = sorted[0];
  const activeTrailer = getActiveTrailer(state);

  const odometer =
    latest?.endOdometer ?? latest?.startOdometer ?? 0;
  const truckPlate =
    latest?.truckPlate || state.settings.defaultTruckPlate || '';
  const trailerPlate =
    activeTrailer?.plate ||
    latest?.trailerPlate ||
    state.settings.defaultTrailerPlate ||
    '';

  return { odometer, truckPlate, trailerPlate };
}

export interface StartShiftInput {
  startTime: string;
  startOdometer: number;
  truckPlate: string;
  trailerPlate: string;
  startLocation: GeoPoint | null;
  notes?: string;
}

export function startShiftOperation(
  state: AppDataState,
  input: StartShiftInput
): AppDataState {
  const next = cloneState(state);
  const cleanTruck = input.truckPlate.trim().toUpperCase();
  const cleanTrailer = input.trailerPlate.trim().toUpperCase();

  // Close any active rest seamlessly at shift startTime and auto-classify by elapsed duration
  for (const r of next.rests) {
    if (r.endTime === null) {
      r.endTime = input.startTime;
      const durMs =
        new Date(input.startTime).getTime() - new Date(r.startTime).getTime();
      r.type = classifyRestTypeByDuration(durMs);
    }
  }

  // Close any lingering active shift defensively
  for (const s of next.shifts) {
    if (s.endTime === null) {
      s.endTime = input.startTime;
    }
  }

  const newShift: Shift = {
    id: createId('shift'),
    startTime: input.startTime,
    endTime: null,
    truckPlate: cleanTruck,
    trailerPlate: cleanTrailer,
    startOdometer: Math.max(0, Math.round(input.startOdometer)),
    endOdometer: null,
    distanceDriven: null,
    startLocation: input.startLocation,
    endLocation: null,
    notes: input.notes?.trim() ?? '',
    isExtended10h: false,
  };

  next.shifts.push(newShift);
  if (cleanTruck) next.settings.defaultTruckPlate = cleanTruck;
  if (cleanTrailer) {
    next.settings.defaultTrailerPlate = cleanTrailer;
    // Ensure active trailer record matches
    const currentTrailer = next.trailers.find((t) => t.endDate === null);
    if (!currentTrailer) {
      next.trailers.push({
        id: createId('trl'),
        plate: cleanTrailer,
        startDate: input.startTime,
        endDate: null,
        notes: '',
      });
    } else if (currentTrailer.plate.toUpperCase() !== cleanTrailer) {
      currentTrailer.endDate = input.startTime;
      next.trailers.push({
        id: createId('trl'),
        plate: cleanTrailer,
        startDate: input.startTime,
        endDate: null,
        notes: '',
      });
    }
  }

  return next;
}

export interface EndShiftInput {
  endTime: string;
  endOdometer: number;
  endLocation: GeoPoint | null;
  notes?: string;
  restType?: RestType;
}

export function endShiftOperation(
  state: AppDataState,
  input: EndShiftInput
): AppDataState {
  const next = cloneState(state);
  const active = next.shifts.find((s) => s.endTime === null);
  if (!active) return next;

  const endOdo = Math.max(active.startOdometer, Math.round(input.endOdometer));
  active.endTime = input.endTime;
  active.endOdometer = endOdo;
  active.distanceDriven = Math.max(0, endOdo - active.startOdometer);
  active.endLocation = input.endLocation;
  if (typeof input.notes === 'string') {
    active.notes = input.notes.trim();
  }

  // Automatically start rest period at exact shift end time
  const newRest: RestPeriod = {
    id: createId('rest'),
    startTime: input.endTime,
    endTime: null,
    type: input.restType ?? 'daily',
    notes: '',
    isFerry: false,
  };
  next.rests.push(newRest);

  return next;
}

export function applyFerryNoteSync(existingNotes: string, isFerry: boolean): string {
  const trimmed = existingNotes.trim();
  const normalized = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (isFerry) {
    if (normalized.includes('pram') || normalized.includes('vilcien')) {
      return trimmed;
    }
    return trimmed ? `${FERRY_NOTE_TAG} · ${trimmed}` : FERRY_NOTE_TAG;
  }

  // Remove the auto-added ferry tag cleanly while keeping any custom driver notes
  const stripped = trimmed
    .replace(/Prāmis\s*\/\s*vilciens/gi, '')
    .replace(/^[\s·,;-]+|[\s·,;-]+$/g, '')
    .replace(/\s*·\s*·\s*/g, ' · ')
    .trim();
  return stripped;
}

export function toggleRestFerryOperation(
  state: AppDataState,
  restId: string,
  isFerry: boolean
): AppDataState {
  const next = cloneState(state);
  const target = next.rests.find((r) => r.id === restId);
  if (!target) return next;
  target.isFerry = isFerry;
  target.notes = applyFerryNoteSync(target.notes, isFerry);
  return next;
}

export function toggleShiftExtended10hOperation(
  state: AppDataState,
  shiftId: string,
  isExtended10h: boolean
): AppDataState {
  const next = cloneState(state);
  const target = next.shifts.find((s) => s.id === shiftId);
  if (!target) return next;
  target.isExtended10h = isExtended10h;
  return next;
}

/**
 * Smart Time Correction for a Shift:
 * - Changing shift.startTime automatically adjusts the preceding rest's endTime.
 * - Changing shift.endTime automatically adjusts the following rest's startTime.
 * Ensures no gaps or overlaps between adjacent shift & rest periods.
 */
export function updateShiftWithSmartCorrection(
  state: AppDataState,
  shiftId: string,
  updates: {
    startTime?: string;
    endTime?: string | null;
    truckPlate?: string;
    trailerPlate?: string;
    startOdometer?: number;
    endOdometer?: number | null;
    notes?: string;
    isExtended10h?: boolean;
  }
): { nextState: AppDataState; error?: string } {
  const next = cloneState(state);
  const target = next.shifts.find((s) => s.id === shiftId);
  if (!target) return { nextState: state, error: 'Maiņa netika atrasta.' };

  const oldStartMs = new Date(target.startTime).getTime();
  const oldEndMs = target.endTime ? new Date(target.endTime).getTime() : null;

  const newStartIso = updates.startTime ?? target.startTime;
  const newEndIso = updates.endTime !== undefined ? updates.endTime : target.endTime;

  const newStartMs = new Date(newStartIso).getTime();
  const newEndMs = newEndIso ? new Date(newEndIso).getTime() : null;

  if (Number.isNaN(newStartMs)) {
    return { nextState: state, error: 'Nederīgs sākuma laiks.' };
  }
  if (newEndMs !== null && (Number.isNaN(newEndMs) || newEndMs <= newStartMs)) {
    return { nextState: state, error: 'Beigu laikam jābūt pēc sākuma laika.' };
  }

  // Find adjacent preceding rest (whose endTime matched oldStart or was closest before oldStart)
  if (updates.startTime && updates.startTime !== target.startTime) {
    const prevRest = findPrecedingRest(next.rests, oldStartMs);
    if (prevRest) {
      const prevRestStartMs = new Date(prevRest.startTime).getTime();
      if (newStartMs <= prevRestStartMs) {
        return {
          nextState: state,
          error: 'Maiņas sākums nevar būt pirms iepriekšējās atpūtas sākuma.',
        };
      }
      prevRest.endTime = newStartIso;
    }
  }

  // Find adjacent following rest (whose startTime matched oldEnd)
  if (updates.endTime !== undefined && oldEndMs !== null && newEndIso !== null && newEndIso !== target.endTime) {
    const nextRest = findFollowingRest(next.rests, oldEndMs);
    if (nextRest) {
      const nextRestEndMs = nextRest.endTime ? new Date(nextRest.endTime).getTime() : null;
      if (nextRestEndMs !== null && newEndMs! >= nextRestEndMs) {
        return {
          nextState: state,
          error: 'Maiņas beigas nevar būt pēc nākamās atpūtas beigām.',
        };
      }
      nextRest.startTime = newEndIso;
    }
  }

  target.startTime = newStartIso;
  target.endTime = newEndIso;
  if (updates.truckPlate !== undefined) target.truckPlate = updates.truckPlate.trim().toUpperCase();
  if (updates.trailerPlate !== undefined) target.trailerPlate = updates.trailerPlate.trim().toUpperCase();
  if (updates.startOdometer !== undefined) target.startOdometer = Math.max(0, Math.round(updates.startOdometer));
  if (updates.endOdometer !== undefined) {
    target.endOdometer = updates.endOdometer === null ? null : Math.max(0, Math.round(updates.endOdometer));
  }
  if (target.endOdometer !== null) {
    target.distanceDriven = Math.max(0, target.endOdometer - target.startOdometer);
  }
  if (updates.notes !== undefined) target.notes = updates.notes.trim();
  if (updates.isExtended10h !== undefined) target.isExtended10h = updates.isExtended10h;

  return { nextState: next };
}

/**
 * Smart Time Correction for a RestPeriod:
 * - Changing rest.startTime automatically adjusts the preceding shift's endTime.
 * - Changing rest.endTime automatically adjusts the following shift's startTime.
 */
export function updateRestWithSmartCorrection(
  state: AppDataState,
  restId: string,
  updates: {
    startTime?: string;
    endTime?: string | null;
    type?: RestType;
    notes?: string;
    isFerry?: boolean;
  }
): { nextState: AppDataState; error?: string } {
  const next = cloneState(state);
  const target = next.rests.find((r) => r.id === restId);
  if (!target) return { nextState: state, error: 'Atpūtas ieraksts netika atrasts.' };

  const oldStartMs = new Date(target.startTime).getTime();
  const oldEndMs = target.endTime ? new Date(target.endTime).getTime() : null;

  const newStartIso = updates.startTime ?? target.startTime;
  const newEndIso = updates.endTime !== undefined ? updates.endTime : target.endTime;

  const newStartMs = new Date(newStartIso).getTime();
  const newEndMs = newEndIso ? new Date(newEndIso).getTime() : null;

  if (Number.isNaN(newStartMs)) {
    return { nextState: state, error: 'Nederīgs sākuma laiks.' };
  }
  if (newEndMs !== null && (Number.isNaN(newEndMs) || newEndMs <= newStartMs)) {
    return { nextState: state, error: 'Atpūtas beigām jābūt pēc sākuma laika.' };
  }

  if (updates.startTime && updates.startTime !== target.startTime) {
    const prevShift = findPrecedingShift(next.shifts, oldStartMs);
    if (prevShift) {
      const prevShiftStartMs = new Date(prevShift.startTime).getTime();
      if (newStartMs <= prevShiftStartMs) {
        return {
          nextState: state,
          error: 'Atpūtas sākums nevar būt pirms iepriekšējās maiņas sākuma.',
        };
      }
      prevShift.endTime = newStartIso;
    }
  }

  if (updates.endTime !== undefined && oldEndMs !== null && newEndIso !== null && newEndIso !== target.endTime) {
    const nextShift = findFollowingShift(next.shifts, oldEndMs);
    if (nextShift) {
      const nextShiftEndMs = nextShift.endTime ? new Date(nextShift.endTime).getTime() : null;
      if (nextShiftEndMs !== null && newEndMs! >= nextShiftEndMs) {
        return {
          nextState: state,
          error: 'Atpūtas beigas nevar būt pēc nākamās maiņas beigām.',
        };
      }
      nextShift.startTime = newEndIso;
    }
  }

  target.startTime = newStartIso;
  target.endTime = newEndIso;
  if (updates.type !== undefined) target.type = updates.type;
  if (updates.notes !== undefined) target.notes = updates.notes.trim();
  if (updates.isFerry !== undefined) {
    target.isFerry = updates.isFerry;
    target.notes = applyFerryNoteSync(target.notes, updates.isFerry);
  }

  return { nextState: next };
}

function findPrecedingRest(rests: RestPeriod[], shiftStartMs: number): RestPeriod | null {
  const candidates = rests
    .filter((r) => r.endTime !== null)
    .map((r) => ({ rest: r, endMs: new Date(r.endTime!).getTime() }))
    .filter((item) => item.endMs <= shiftStartMs + 60_000)
    .sort((a, b) => Math.abs(a.endMs - shiftStartMs) - Math.abs(b.endMs - shiftStartMs));

  return candidates[0]?.rest ?? null;
}

function findFollowingRest(rests: RestPeriod[], shiftEndMs: number): RestPeriod | null {
  const candidates = rests
    .map((r) => ({ rest: r, startMs: new Date(r.startTime).getTime() }))
    .filter((item) => item.startMs >= shiftEndMs - 60_000)
    .sort((a, b) => Math.abs(a.startMs - shiftEndMs) - Math.abs(b.startMs - shiftEndMs));

  return candidates[0]?.rest ?? null;
}

function findPrecedingShift(shifts: Shift[], restStartMs: number): Shift | null {
  const candidates = shifts
    .filter((s) => s.endTime !== null)
    .map((s) => ({ shift: s, endMs: new Date(s.endTime!).getTime() }))
    .filter((item) => item.endMs <= restStartMs + 60_000)
    .sort((a, b) => Math.abs(a.endMs - restStartMs) - Math.abs(b.endMs - restStartMs));

  return candidates[0]?.shift ?? null;
}

function findFollowingShift(shifts: Shift[], restEndMs: number): Shift | null {
  const candidates = shifts
    .map((s) => ({ shift: s, startMs: new Date(s.startTime).getTime() }))
    .filter((item) => item.startMs >= restEndMs - 60_000)
    .sort((a, b) => Math.abs(a.startMs - restEndMs) - Math.abs(b.startMs - restEndMs));

  return candidates[0]?.shift ?? null;
}

export function swapTrailerOperation(
  state: AppDataState,
  plate: string,
  dateTimeIso: string,
  notes = ''
): AppDataState {
  const next = cloneState(state);
  const cleanPlate = plate.trim().toUpperCase();
  if (!cleanPlate) return next;

  for (const t of next.trailers) {
    if (t.endDate === null) {
      t.endDate = dateTimeIso;
    }
  }

  next.trailers.push({
    id: createId('trl'),
    plate: cleanPlate,
    startDate: dateTimeIso,
    endDate: null,
    notes: notes.trim(),
  });

  // Also update active shift trailer plate if a shift is running
  const activeShift = next.shifts.find((s) => s.endTime === null);
  if (activeShift) {
    activeShift.trailerPlate = cleanPlate;
  }
  next.settings.defaultTrailerPlate = cleanPlate;

  return next;
}

export function addGpsMarkOperation(
  state: AppDataState,
  category: GpsMarkCategory,
  lat: number,
  lng: number,
  createdAt: string,
  note = '',
  explicitShiftId?: string | null
): { nextState: AppDataState; createdMark: GpsMark } {
  const next = cloneState(state);
  const activeShift = next.shifts.find((s) => s.endTime === null);
  const createdMark: GpsMark = {
    id: createId('gps'),
    category,
    lat,
    lng,
    createdAt,
    note: note.trim(),
    shiftId: explicitShiftId !== undefined ? explicitShiftId : (activeShift?.id ?? null),
  };
  next.gpsMarks.unshift(createdMark);
  return { nextState: next, createdMark };
}

export function addFuelLogOperation(
  state: AppDataState,
  input: Omit<FuelLog, 'id' | 'shiftId'>
): AppDataState {
  const next = cloneState(state);
  const activeShift = next.shifts.find((s) => s.endTime === null);
  next.fuelLogs.unshift({
    ...input,
    id: createId('fuel'),
    truckPlate: input.truckPlate.trim().toUpperCase(),
    notes: input.notes.trim(),
    shiftId: activeShift?.id ?? null,
  });
  return next;
}

/**
 * Pure Undo Snapshot Stack helpers
 */
export function pushUndoSnapshot(
  history: UndoSnapshot[],
  previousState: AppDataState,
  actionLabel: string,
  timestamp = new Date().toISOString()
): UndoSnapshot[] {
  const entry: UndoSnapshot = {
    id: createId('snap'),
    timestamp,
    actionLabel,
    state: cloneState(previousState),
  };
  return [entry, ...history].slice(0, MAX_UNDO_SNAPSHOTS);
}

/**
 * Restoring any snapshot also pushes the pre-restore current state as a snapshot,
 * so even a restoration can be undone!
 */
export function restoreFromUndoSnapshot(
  history: UndoSnapshot[],
  currentState: AppDataState,
  snapshotId: string,
  timestamp = new Date().toISOString()
): { restoredState: AppDataState; nextHistory: UndoSnapshot[] } | null {
  const found = history.find((h) => h.id === snapshotId);
  if (!found) return null;

  const nextHistory = pushUndoSnapshot(
    history,
    currentState,
    `Pirms atjaunošanas (${found.actionLabel})`,
    timestamp
  );

  return {
    restoredState: cloneState(found.state),
    nextHistory,
  };
}

export function loadUndoHistoryFromStorage(): UndoSnapshot[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(UNDO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as UndoSnapshot[];
  } catch {
    return [];
  }
}

export function saveUndoHistoryToStorage(history: UndoSnapshot[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(UNDO_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Trim history if quota is tight
    try {
      window.localStorage.setItem(
        UNDO_STORAGE_KEY,
        JSON.stringify(history.slice(0, 15))
      );
    } catch {
      // Ignore storage quota failure
    }
  }
}

/**
 * Validate imported JSON backup payload
 */
export function validateBackupPayload(raw: unknown): {
  valid: boolean;
  data?: AppDataState;
  error?: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Faila saturs nav derīgs JSON objekts.' };
  }
  const obj = raw as Record<string, unknown>;
  const payload = (obj.data && typeof obj.data === 'object'
    ? obj.data
    : obj) as Record<string, unknown>;

  if (
    !Array.isArray(payload.shifts) ||
    !Array.isArray(payload.rests) ||
    !Array.isArray(payload.gpsMarks) ||
    !Array.isArray(payload.trailers) ||
    !Array.isArray(payload.fuelLogs)
  ) {
    return {
      valid: false,
      error: 'Trūkst obligāto sadaļu (shifts, rests, gpsMarks, trailers, fuelLogs).',
    };
  }

  const settingsObj = (payload.settings && typeof payload.settings === 'object'
    ? payload.settings
    : {}) as Record<string, unknown>;

  const normalized: AppDataState = {
    shifts: (payload.shifts as Shift[]).map((s) => ({
      ...s,
      isExtended10h: Boolean(s.isExtended10h),
    })),
    rests: payload.rests as RestPeriod[],
    gpsMarks: payload.gpsMarks as GpsMark[],
    trailers: payload.trailers as TrailerRecord[],
    fuelLogs: payload.fuelLogs as FuelLog[],
    settings: {
      defaultTruckPlate:
        typeof settingsObj.defaultTruckPlate === 'string'
          ? settingsObj.defaultTruckPlate
          : '',
      defaultTrailerPlate:
        typeof settingsObj.defaultTrailerPlate === 'string'
          ? settingsObj.defaultTrailerPlate
          : '',
      mapStyle: settingsObj.mapStyle === 'positron' ? 'positron' : 'osm',
      manualWeeklyRestTarget:
        settingsObj.manualWeeklyRestTarget === '24' ||
        settingsObj.manualWeeklyRestTarget === '45'
          ? settingsObj.manualWeeklyRestTarget
          : 'auto',
      soundEnabled:
        typeof settingsObj.soundEnabled === 'boolean'
          ? settingsObj.soundEnabled
          : true,
      fuelTrackingEnabled:
        typeof settingsObj.fuelTrackingEnabled === 'boolean'
          ? settingsObj.fuelTrackingEnabled
          : false,
    },
  };

  return { valid: true, data: normalized };
}
