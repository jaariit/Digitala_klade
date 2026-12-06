import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getISOWeekNumber,
  formatDurationHMS,
  formatLatvianHeaderDate,
  formatDayMonthHM,
} from './dateTime';
import {
  computeDailyWindowStatus,
  computeWeeklyRestStatus,
  classifyRestTypeByDuration,
  computeRestThresholds,
  computeStartTimeFromDuration,
  wouldExceedExtended10hLimit,
} from './euRules';
import {
  startShiftOperation,
  endShiftOperation,
  updateShiftWithSmartCorrection,
  updateRestWithSmartCorrection,
  swapTrailerOperation,
  toggleRestFerryOperation,
  toggleShiftExtended10hOperation,
  applyFerryNoteSync,
  pushUndoSnapshot,
  restoreFromUndoSnapshot,
  validateBackupPayload,
  getPreviousShiftDefaults,
} from './stateOperations';
import { computeDriverStatistics } from './stats';
import { normalizeForSearch, runGlobalSearch } from './globalSearch';
import {
  buildOsrmRouteUrl,
  parseOsrmRouteResponse,
  filterGpsMarksForShift,
} from './routing';
import { createSeedData, createEmptyState } from './seedData';
import type { UndoSnapshot } from '../types/models';

const HOUR = 3600_000;

test('ISO week number and Latvian header date formatting', () => {
  assert.equal(getISOWeekNumber(new Date(2026, 0, 1)), 1);
  assert.equal(getISOWeekNumber(new Date(2026, 11, 5)), 49);
  const header = formatLatvianHeaderDate(new Date(2026, 11, 5));
  assert.equal(header.weekday, 'Sestdiena');
  assert.equal(header.dayMonth, '5. decembris');
  assert.equal(header.isoWeek, 49);
  assert.equal(formatDurationHMS(3661_000), '01:01:01');
});

test('Auto rest classification by duration (<24h daily, 24-44h59m weekly_24, 45h+ weekly_45)', () => {
  assert.equal(classifyRestTypeByDuration(10 * HOUR), 'daily');
  assert.equal(classifyRestTypeByDuration(23.99 * HOUR), 'daily');
  assert.equal(classifyRestTypeByDuration(24 * HOUR), 'weekly_24');
  assert.equal(classifyRestTypeByDuration(44.99 * HOUR), 'weekly_24');
  assert.equal(classifyRestTypeByDuration(45 * HOUR), 'weekly_45');
  assert.equal(classifyRestTypeByDuration(60 * HOUR), 'weekly_45');
});

test('Rest thresholds (9h, 11h, 24h, 45h) and duration-to-start calculation', () => {
  const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();
  const startIso = new Date(nowMs - 9.5 * HOUR).toISOString();
  const thresholds = computeRestThresholds(startIso, nowMs);

  assert.equal(thresholds.length, 4);
  assert.equal(thresholds[0].hours, 9);
  assert.equal(thresholds[0].reached, true);
  assert.equal(thresholds[0].progressPct, 100);
  assert.equal(thresholds[0].remainingMs, 0);

  assert.equal(thresholds[1].hours, 11);
  assert.equal(thresholds[1].reached, false);
  assert.equal(thresholds[1].remainingMs, 1.5 * HOUR);

  assert.equal(thresholds[2].hours, 24);
  assert.equal(thresholds[3].hours, 45);

  const computedStart = computeStartTimeFromDuration(nowMs, 2, 30);
  assert.equal(computedStart, new Date(nowMs - 2.5 * HOUR).toISOString());
});

test('EU weekly rest strictly recommends 45h after a 24h reduced weekly rest', () => {
  const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();
  const seed = createSeedData(nowMs);

  const weekly = computeWeeklyRestStatus(seed.shifts, seed.rests, seed.settings, nowMs);
  assert.equal(weekly.lastWeeklyRestWasReduced, true);
  assert.equal(weekly.lastWeeklyRestKind, 24);
  assert.ok(weekly.lastWeeklyRestEndIso);
  assert.equal(weekly.lastFull45hRest?.id, 'rest_seed_weekly_45');
  assert.ok(weekly.lastFull45hRestEndIso);
  assert.equal(formatDayMonthHM(new Date(2026, 11, 2, 14, 23)), '02.12 14:23');
  assert.equal(weekly.isMandatory45h, true);
  assert.equal(weekly.recommendedHours, 45);
  assert.equal(weekly.effectiveTargetHours, 45);
  assert.equal(weekly.hasWarningOverride, false);
  assert.equal(weekly.currentWorkDay, 3); // 67.5h elapsed since shift 1 -> day 3

  // Manual override to 24h triggers warning while respecting driver toggle
  const overridden = computeWeeklyRestStatus(
    seed.shifts,
    seed.rests,
    { ...seed.settings, manualWeeklyRestTarget: '24' },
    nowMs
  );
  assert.equal(overridden.effectiveTargetHours, 24);
  assert.equal(overridden.hasWarningOverride, true);
});

test('EU daily window calculates 13h/15h limits and reduced rest allowance', () => {
  const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();
  const seed = createSeedData(nowMs);

  // Start a new shift at nowMs - 2h
  const started = startShiftOperation(seed, {
    startTime: new Date(nowMs - 2 * HOUR).toISOString(),
    startOdometer: 413616,
    truckPlate: 'NM-4821',
    trailerPlate: 'C-8912',
    startLocation: null,
  });

  const weekly = computeWeeklyRestStatus(started.shifts, started.rests, started.settings, nowMs);
  const daily = computeDailyWindowStatus(started.shifts, started.rests, weekly, nowMs);

  assert.equal(daily.mode, 'working');
  assert.equal(daily.reducedDailyRestsUsed, 1); // seed had 1 extended day / 9.5h rest
  assert.equal(daily.reducedDailyRestsRemaining, 2);
  assert.equal(daily.canUse15hWindow, true);
  assert.equal(daily.standardEnd13h, new Date(nowMs + 11 * HOUR).toISOString());
  assert.equal(daily.extendedEnd15h, new Date(nowMs + 13 * HOUR).toISOString());
});

test('Shift start/end lifecycle computes distanceDriven and pre-fills previous odometer & plates', () => {
  const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();
  const seed = createSeedData(nowMs);

  const defaults = getPreviousShiftDefaults(seed);
  assert.equal(defaults.odometer, 413616);
  assert.equal(defaults.truckPlate, 'NM-4821');
  assert.equal(defaults.trailerPlate, 'C-8912');

  const startIso = new Date(nowMs).toISOString();
  const afterStart = startShiftOperation(seed, {
    startTime: startIso,
    startOdometer: defaults.odometer,
    truckPlate: defaults.truckPlate,
    trailerPlate: defaults.trailerPlate,
    startLocation: { lat: 52.4064, lng: 16.9252, capturedAt: startIso },
  });

  // Previous active rest must be closed at exact shift startTime and auto-classified
  const closedPrevRest = afterStart.rests.find((r) => r.id === 'rest_seed_active');
  assert.equal(closedPrevRest?.endTime, startIso);
  assert.equal(closedPrevRest?.type, 'daily');

  const endIso = new Date(nowMs + 8 * HOUR).toISOString();
  const afterEnd = endShiftOperation(afterStart, {
    endTime: endIso,
    endOdometer: 414100,
    endLocation: { lat: 52.52, lng: 13.405, capturedAt: endIso },
    notes: 'Berlīnes virziens',
  });

  const finishedShift = afterEnd.shifts[afterEnd.shifts.length - 1];
  assert.equal(finishedShift.distanceDriven, 484);
  assert.equal(finishedShift.endTime, endIso);

  // Ending shift automatically starts a new active rest at exact endIso
  const newActiveRest = afterEnd.rests.find((r) => r.endTime === null);
  assert.ok(newActiveRest);
  assert.equal(newActiveRest.startTime, endIso);
});

test('Smart time correction synchronizes adjacent shift and rest boundaries with zero gaps', () => {
  const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();
  const seed = createSeedData(nowMs);
  const startIso = new Date(nowMs - 1 * HOUR).toISOString();
  const workingState = startShiftOperation(seed, {
    startTime: startIso,
    startOdometer: 413616,
    truckPlate: 'NM-4821',
    trailerPlate: 'C-8912',
    startLocation: null,
  });

  const activeShift = workingState.shifts.find((s) => s.endTime === null)!;
  const adjustedStart = new Date(nowMs - 2 * HOUR).toISOString();

  const { nextState, error } = updateShiftWithSmartCorrection(workingState, activeShift.id, {
    startTime: adjustedStart,
  });
  assert.equal(error, undefined);

  const updatedShift = nextState.shifts.find((s) => s.id === activeShift.id)!;
  const prevRest = nextState.rests.find((r) => r.id === 'rest_seed_active')!;
  assert.equal(updatedShift.startTime, adjustedStart);
  assert.equal(prevRest.endTime, adjustedStart);

  // Vice versa: editing active rest start adjusts previous shift end
  const activeRest = seed.rests.find((r) => r.endTime === null)!;
  const adjustedRestStart = new Date(new Date(activeRest.startTime).getTime() + 30 * 60_000).toISOString();
  const restRes = updateRestWithSmartCorrection(seed, activeRest.id, {
    startTime: adjustedRestStart,
  });
  assert.equal(restRes.error, undefined);
  const prevShift = restRes.nextState.shifts.find((s) => s.id === 'shift_seed_3')!;
  assert.equal(prevShift.endTime, adjustedRestStart);
});

test('Undo snapshot restoration is itself undoable', () => {
  const state0 = createEmptyState();
  state0.settings.defaultTruckPlate = 'AA-1111';

  let history: UndoSnapshot[] = [];
  history = pushUndoSnapshot(history, state0, 'Pirms piekabes maiņas');
  const state1 = swapTrailerOperation(state0, 'TR-900', '2026-12-05T10:00:00.000Z', 'Jauna piekabe');
  assert.equal(state1.trailers.length, 1);

  const restoreRes = restoreFromUndoSnapshot(history, state1, history[0].id);
  assert.ok(restoreRes);
  assert.equal(restoreRes.restoredState.trailers.length, 0);
  // Pre-restore state1 was pushed onto history so user can undo the restore!
  assert.equal(restoreRes.nextHistory.length, 2);
  assert.equal(restoreRes.nextHistory[0].state.trailers.length, 1);
});

test('Statistics aggregation, search filtering, and JSON backup validation', () => {
  const now = new Date('2026-12-05T12:00:00.000Z');
  const seed = createSeedData(now.getTime());

  const allStats = computeDriverStatistics(seed.shifts, seed.fuelLogs, 'all', '', now);
  assert.equal(allStats.shiftCount, 3);
  assert.equal(allStats.totalKm, 312 + 468 + 496);
  assert.equal(allStats.totalFuelLiters, 805);

  const filteredByTrailer = computeDriverStatistics(seed.shifts, seed.fuelLogs, 'all', 'T-4401', now);
  assert.equal(filteredByTrailer.shiftCount, 1);
  assert.equal(filteredByTrailer.totalKm, 312);

  const validRes = validateBackupPayload({ version: 1, data: seed });
  assert.equal(validRes.valid, true);
  assert.equal(validRes.data?.shifts.length, 3);
  assert.equal(validRes.data?.settings.fuelTrackingEnabled, false);

  const invalidRes = validateBackupPayload({ foo: 'bar' });
  assert.equal(invalidRes.valid, false);
});

test('Global search handles diacritic-insensitive queries, km comparators, odometer, rest types, and sums shift km', () => {
  const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();
  const seed = createSeedData(nowMs);

  // Diacritic-insensitive normalization
  assert.equal(normalizeForSearch('Apvedceļš ČŽŠĀĒĪŪ'), 'apvedcels czsaeiu');

  // Search by GPS note without diacritics
  const gpsRes = runGlobalSearch(seed, 'apvedcels', nowMs);
  assert.ok(gpsRes.gpsMarks.length >= 1);
  assert.ok(gpsRes.gpsMarks.some((m) => m.note.includes('apvedceļš')));

  // Search by trailer plate returns shifts + trailer + exact total km sum (468 + 496 = 964)
  const trailerRes = runGlobalSearch(seed, 'c-8912', nowMs);
  assert.equal(trailerRes.shifts.length, 2);
  assert.equal(trailerRes.trailers.length, 1);
  assert.equal(trailerRes.totalShiftKm, 964);

  // Numeric km comparator >400 matches 468 km and 496 km shifts only
  const gtRes = runGlobalSearch(seed, '>400', nowMs);
  assert.equal(gtRes.shifts.length, 2);
  assert.equal(gtRes.totalShiftKm, 964);
  assert.equal(gtRes.gpsMarks.length, 0);

  const ltRes = runGlobalSearch(seed, '< 350 km', nowMs);
  assert.equal(ltRes.shifts.length, 1);
  assert.equal(ltRes.totalShiftKm, 312);

  // Odometer match
  const odoRes = runGlobalSearch(seed, '413120', nowMs);
  assert.equal(odoRes.shifts.length, 2);

  // Rest type match (24h weekly rest)
  const restRes = runGlobalSearch(seed, '24h', nowMs);
  assert.equal(restRes.rests.length, 1);
  assert.equal(restRes.rests[0].type, 'weekly_24');

  // Latvian month name match without diacritics
  const monthRes = runGlobalSearch(seed, 'decembris', nowMs);
  assert.equal(monthRes.shifts.length, 3);
  assert.equal(monthRes.totalShiftKm, 312 + 468 + 496);
});

test('OSRM route builder, GeoJSON coordinate parser, and shift-scoped GPS mark filter', () => {
  const url = buildOsrmRouteUrl(
    { lat: 56.9496, lng: 24.1052 },
    { lat: 54.8985, lng: 23.9036 }
  );
  assert.equal(
    url,
    'https://router.project-osrm.org/route/v1/driving/24.1052,56.9496;23.9036,54.8985?overview=full&geometries=geojson'
  );

  // GeoJSON [lng, lat] converts to Leaflet [lat, lng] and meters convert to km
  const parsed = parseOsrmRouteResponse({
    code: 'Ok',
    routes: [
      {
        distance: 268450,
        duration: 12600,
        geometry: {
          type: 'LineString',
          coordinates: [
            [24.1052, 56.9496],
            [24.0, 55.8],
            [23.9036, 54.8985],
          ],
        },
      },
    ],
  });
  assert.ok(parsed);
  assert.equal(parsed.distanceKm, 268);
  assert.deepEqual(parsed.coordinates[0], [56.9496, 24.1052]);
  assert.deepEqual(parsed.coordinates[2], [54.8985, 23.9036]);
  assert.equal(parseOsrmRouteResponse({ code: 'NoRoute', routes: [] }), null);

  // Shift-scoped GPS marks filter matches marks in shift time window or matching shiftId
  const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();
  const seed = createSeedData(nowMs);
  const shift1Marks = filterGpsMarksForShift(seed.shifts[0], seed.gpsMarks, nowMs);
  assert.equal(shift1Marks.length, 1);
  assert.equal(shift1Marks[0].id, 'gps_seed_1');

  const shift3Marks = filterGpsMarksForShift(seed.shifts[2], seed.gpsMarks, nowMs);
  assert.equal(shift3Marks.length, 1);
  assert.equal(shift3Marks[0].id, 'gps_seed_3');
});

test('Ferry/train rest mode syncs isFerry + notes and is searchable via Global Search', () => {
  const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();
  const seed = createSeedData(nowMs);

  assert.equal(applyFerryNoteSync('', true), 'Prāmis / vilciens');
  assert.equal(
    applyFerryNoteSync('Travemünde -> Liepāja', true),
    'Prāmis / vilciens · Travemünde -> Liepāja'
  );
  assert.equal(
    applyFerryNoteSync('Prāmis / vilciens · Travemünde -> Liepāja', false),
    'Travemünde -> Liepāja'
  );

  const toggledOn = toggleRestFerryOperation(seed, 'rest_seed_active', true);
  const activeRest = toggledOn.rests.find((r) => r.id === 'rest_seed_active')!;
  assert.equal(activeRest.isFerry, true);
  assert.equal(activeRest.notes, 'Prāmis / vilciens');

  // Search finds ferry rest without diacritics
  const searchRes = runGlobalSearch(toggledOn, 'pramis', nowMs);
  assert.equal(searchRes.rests.length, 1);
  assert.equal(searchRes.rests[0].id, 'rest_seed_active');

  // Toggling off clears auto tag
  const toggledOff = toggleRestFerryOperation(toggledOn, 'rest_seed_active', false);
  const activeRestOff = toggledOff.rests.find((r) => r.id === 'rest_seed_active')!;
  assert.equal(activeRestOff.isFerry, false);
  assert.equal(activeRestOff.notes, '');
});

test('10h extended driving days count since weekly rest, enforce 2/2 limit warning, and survive JSON backup', () => {
  const nowMs = new Date('2026-12-05T12:00:00.000Z').getTime();
  const seed = createSeedData(nowMs);

  // Seed has shift_seed_2 marked isExtended10h: true -> 1/2 used
  const w1 = computeWeeklyRestStatus(seed.shifts, seed.rests, seed.settings, nowMs);
  assert.equal(w1.extended10hDaysUsed, 1);
  assert.equal(w1.extended10hDaysRemaining, 1);

  // Marking shift_seed_3 as 10h reaches 2/2 without exceeding
  assert.equal(wouldExceedExtended10hLimit(seed.shifts, w1, 'shift_seed_3', true), false);
  const twoUsed = toggleShiftExtended10hOperation(seed, 'shift_seed_3', true);
  const w2 = computeWeeklyRestStatus(twoUsed.shifts, twoUsed.rests, twoUsed.settings, nowMs);
  assert.equal(w2.extended10hDaysUsed, 2);
  assert.equal(w2.extended10hDaysRemaining, 0);

  // Attempting to enable a 3rd 10h day in the same work week triggers limit warning check
  assert.equal(wouldExceedExtended10hLimit(twoUsed.shifts, w2, 'shift_seed_1', true), true);
  // Disabling an already-enabled 10h shift is always allowed
  assert.equal(wouldExceedExtended10hLimit(twoUsed.shifts, w2, 'shift_seed_3', false), false);

  // Editing completed shift via updateShiftWithSmartCorrection persists isExtended10h
  const editedRes = updateShiftWithSmartCorrection(twoUsed, 'shift_seed_3', {
    isExtended10h: false,
  });
  assert.equal(editedRes.error, undefined);
  assert.equal(
    editedRes.nextState.shifts.find((s) => s.id === 'shift_seed_3')?.isExtended10h,
    false
  );

  // JSON export/import round-trip preserves isExtended10h faithfully
  const backupRes = validateBackupPayload(
    JSON.parse(JSON.stringify({ version: 1, data: twoUsed }))
  );
  assert.equal(backupRes.valid, true);
  assert.equal(
    backupRes.data?.shifts.find((s) => s.id === 'shift_seed_2')?.isExtended10h,
    true
  );
  assert.equal(
    backupRes.data?.shifts.find((s) => s.id === 'shift_seed_3')?.isExtended10h,
    true
  );
  assert.equal(
    backupRes.data?.shifts.find((s) => s.id === 'shift_seed_1')?.isExtended10h,
    false
  );

  // Global search finds 10h shifts
  const search10h = runGlobalSearch(twoUsed, '10h', nowMs);
  assert.equal(search10h.shifts.length, 2);
});



