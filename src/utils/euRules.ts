import type { AppSettings, RestPeriod, Shift } from '../types/models';
import { formatDayMonth, formatDurationHM, toLocalDateKey } from './dateTime';

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;
const MAX_WORK_WEEK_MS = 6 * DAY_MS; // 144 hours between weekly rests (EU 561/2006)
const ADJACENCY_TOLERANCE_MS = 10 * 60_000; // 10 min tolerance when matching adjacent shift/rest boundaries

export type ReducedDailyRestReason = 'rest_duration' | 'shift_over_13h' | 'both';

export interface ReducedDailyRestEvent {
  id: string;
  dateIso: string;
  dateKey: string;
  reason: ReducedDailyRestReason;
  shiftId: string | null;
  restId: string | null;
  shiftDurationMs: number | null;
  restDurationMs: number | null;
  windowRemainingRestMs: number | null;
  summaryText: string;
  reasonDetail: string;
  isShiftOver13h: boolean;
}

export interface AdjacentRestInfo {
  rest: RestPeriod;
  durationMs: number;
  isOngoing: boolean;
  isReduced9h: boolean;
}

export interface ShiftRestContext {
  shiftDurationMs: number;
  isShiftOver13h: boolean;
  windowRemainingRestMs: number | null;
  precedingRest: AdjacentRestInfo | null;
  followingRest: AdjacentRestInfo | null;
  countsAsReduced9h: boolean;
  reducedReason: ReducedDailyRestReason | null;
}

export interface DailyWindowStatus {
  mode: 'working' | 'resting' | 'idle';
  reducedDailyRestsUsed: number;
  reducedDailyRestsRemaining: number;
  reducedDailyRestEvents: ReducedDailyRestEvent[];
  canUse15hWindow: boolean;
  // When working
  standardEnd13h: string | null;
  extendedEnd15h: string | null;
  activeDeadline: string | null;
  remainingTo13hMs: number | null;
  remainingTo15hMs: number | null;
  isPast13h: boolean;
  isPast15h: boolean;
  nextRequiredRestHours: 9 | 11;
  // When resting
  rest9hDoneAt: string | null;
  rest11hDoneAt: string | null;
  rest24hDoneAt: string | null;
  rest45hDoneAt: string | null;
  elapsedRestHours: number | null;
}

export interface WeeklyRestStatus {
  lastWeeklyRest: RestPeriod | null;
  lastWeeklyRestEndIso: string | null;
  lastWeeklyRestKind: 24 | 45 | null;
  lastWeeklyRestHours: number | null;
  lastWeeklyRestWasReduced: boolean;
  lastFull45hRest: RestPeriod | null;
  lastFull45hRestEndIso: string | null;
  workWeekStartIso: string | null;
  currentWorkDay: number; // 1..6 (or >6 if overdue)
  isOverdue: boolean;
  weeklyRestDeadlineIso: string | null;
  remainingUntilWeeklyRestMs: number | null;
  recommendedHours: 24 | 45;
  effectiveTargetHours: 24 | 45;
  isMandatory45h: boolean;
  hasWarningOverride: boolean;
  recommendationNote: string;
  extended10hDaysUsed: number;
  extended10hDaysRemaining: number;
}

export interface RestThresholdItem {
  hours: 9 | 11 | 24 | 45;
  label: string;
  endTimeIso: string;
  remainingMs: number;
  reached: boolean;
  progressPct: number;
}

export function classifyRestTypeByDuration(durationMs: number): 'daily' | 'weekly_24' | 'weekly_45' {
  const hours = Math.max(0, durationMs) / HOUR_MS;
  if (hours >= 45) return 'weekly_45';
  if (hours >= 24) return 'weekly_24';
  return 'daily';
}

export function computeStartTimeFromDuration(
  nowMs: number,
  hours: number,
  minutes: number
): string {
  const safeHours = Math.max(0, Math.floor(hours));
  const safeMinutes = Math.max(0, Math.floor(minutes));
  const elapsedMs = (safeHours * 60 + safeMinutes) * 60_000;
  return new Date(nowMs - elapsedMs).toISOString();
}

export function computeRestThresholds(
  startTimeIso: string,
  nowMs: number
): RestThresholdItem[] {
  const startMs = new Date(startTimeIso).getTime();
  const elapsedMs = Math.max(0, nowMs - startMs);
  const specs: Array<{ hours: 9 | 11 | 24 | 45; label: string }> = [
    { hours: 9, label: 'Saīsinātā ikdienas atpūta' },
    { hours: 11, label: 'Pilnā ikdienas atpūta' },
    { hours: 24, label: 'Saīsinātā iknedēļas atpūta' },
    { hours: 45, label: 'Pilnā iknedēļas atpūta' },
  ];

  return specs.map((spec) => {
    const targetMs = spec.hours * HOUR_MS;
    const endTimeIso = new Date(startMs + targetMs).toISOString();
    const remainingMs = Math.max(0, targetMs - elapsedMs);
    const reached = elapsedMs >= targetMs;
    const progressPct = Math.min(100, Math.round((elapsedMs / targetMs) * 100));
    return {
      hours: spec.hours,
      label: spec.label,
      endTimeIso,
      remainingMs,
      reached,
      progressPct,
    };
  });
}

export function getRestDurationMs(rest: RestPeriod, nowMs: number): number {
  const start = new Date(rest.startTime).getTime();
  const end = rest.endTime ? new Date(rest.endTime).getTime() : nowMs;
  return Math.max(0, end - start);
}

export function isWeeklyRestPeriod(rest: RestPeriod, nowMs: number): boolean {
  if (rest.type === 'weekly_24' || rest.type === 'weekly_45') return true;
  return getRestDurationMs(rest, nowMs) >= 24 * HOUR_MS;
}

export function computeWeeklyRestStatus(
  shifts: Shift[],
  rests: RestPeriod[],
  settings: AppSettings,
  nowMs: number
): WeeklyRestStatus {
  const sortedRests = [...rests].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );
  const sortedShifts = [...shifts].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );

  // Last COMPLETED weekly rest (with endTime set and duration >= 24h or marked weekly)
  const completedWeeklyRests = sortedRests.filter(
    (r) => r.endTime !== null && isWeeklyRestPeriod(r, nowMs)
  );
  const lastWeeklyRest =
    completedWeeklyRests.length > 0
      ? completedWeeklyRests[completedWeeklyRests.length - 1]
      : null;

  const lastWeeklyRestHours = lastWeeklyRest
    ? getRestDurationMs(lastWeeklyRest, nowMs) / HOUR_MS
    : null;

  const lastWeeklyRestWasReduced = lastWeeklyRest
    ? lastWeeklyRest.type === 'weekly_24' ||
      (lastWeeklyRestHours !== null && lastWeeklyRestHours < 45)
    : false;

  const lastWeeklyRestEndIso = lastWeeklyRest?.endTime ?? null;
  const lastWeeklyRestKind: 24 | 45 | null = lastWeeklyRest
    ? lastWeeklyRestWasReduced
      ? 24
      : 45
    : null;

  // Last COMPLETED full 45h weekly rest (duration >= 45h or explicitly marked weekly_45)
  const completedFull45hRests = completedWeeklyRests.filter(
    (r) => r.type === 'weekly_45' || getRestDurationMs(r, nowMs) >= 45 * HOUR_MS
  );
  const lastFull45hRest =
    completedFull45hRests.length > 0
      ? completedFull45hRests[completedFull45hRests.length - 1]
      : null;
  const lastFull45hRestEndIso = lastFull45hRest?.endTime ?? null;

  // Determine start of current work week
  let workWeekStartMs: number | null = null;
  if (lastWeeklyRest && lastWeeklyRest.endTime) {
    // Either end of last weekly rest or start of the first shift after it
    const afterRestShift = sortedShifts.find(
      (s) => new Date(s.startTime).getTime() >= new Date(lastWeeklyRest.endTime!).getTime() - 60_000
    );
    workWeekStartMs = afterRestShift
      ? new Date(afterRestShift.startTime).getTime()
      : new Date(lastWeeklyRest.endTime).getTime();
  } else if (sortedShifts.length > 0) {
    workWeekStartMs = new Date(sortedShifts[0].startTime).getTime();
  }

  let currentWorkDay = 1;
  let weeklyRestDeadlineIso: string | null = null;
  let remainingUntilWeeklyRestMs: number | null = null;
  let isOverdue = false;

  if (workWeekStartMs !== null) {
    const elapsed = Math.max(0, nowMs - workWeekStartMs);
    currentWorkDay = Math.floor(elapsed / DAY_MS) + 1;
    const deadlineMs = workWeekStartMs + MAX_WORK_WEEK_MS;
    weeklyRestDeadlineIso = new Date(deadlineMs).toISOString();
    remainingUntilWeeklyRestMs = deadlineMs - nowMs;
    isOverdue = remainingUntilWeeklyRestMs < 0;
  }

  const isMandatory45h = lastWeeklyRestWasReduced;
  const recommendedHours: 24 | 45 = isMandatory45h ? 45 : 24;

  const effectiveTargetHours: 24 | 45 =
    settings.manualWeeklyRestTarget === '24'
      ? 24
      : settings.manualWeeklyRestTarget === '45'
      ? 45
      : recommendedHours;

  const hasWarningOverride = isMandatory45h && effectiveTargetHours === 24;

  let recommendationNote = '';
  if (isMandatory45h) {
    recommendationNote = hasWarningOverride
      ? 'Brīdinājums: pēc iepriekšējās 24h atpūtas ES regula pieprasa pilnu 45h atpūtu.'
      : 'Iepriekšējā bija 24h atpūta — nākamajai obligāti jābūt 45h.';
  } else if (lastWeeklyRest) {
    recommendationNote =
      'Iepriekšējā bija 45h atpūta — atļauta saīsinātā 24h vai pilnā 45h atpūta.';
  } else {
    recommendationNote = 'Nav reģistrētas iepriekšējās iknedēļas atpūtas — ieteicama 45h vai 24h.';
  }

  // Count extended 10h driving days since the last completed weekly rest (24h or 45h)
  const extended10hDaysUsed = sortedShifts.filter((s) => {
    if (!s.isExtended10h) return false;
    if (workWeekStartMs === null) return true;
    const shiftStartMs = new Date(s.startTime).getTime();
    return shiftStartMs >= workWeekStartMs - 60_000;
  }).length;
  const extended10hDaysRemaining = Math.max(0, 2 - extended10hDaysUsed);

  return {
    lastWeeklyRest,
    lastWeeklyRestEndIso,
    lastWeeklyRestKind,
    lastWeeklyRestHours,
    lastWeeklyRestWasReduced,
    lastFull45hRest,
    lastFull45hRestEndIso,
    workWeekStartIso: workWeekStartMs ? new Date(workWeekStartMs).toISOString() : null,
    currentWorkDay,
    isOverdue,
    weeklyRestDeadlineIso,
    remainingUntilWeeklyRestMs,
    recommendedHours,
    effectiveTargetHours,
    isMandatory45h,
    hasWarningOverride,
    recommendationNote,
    extended10hDaysUsed,
    extended10hDaysRemaining,
  };
}

/**
 * Checks whether enabling 10h extended driving on `shiftId` would exceed
 * the EU 561/2006 weekly limit of 2 extended 10h driving days in the current work week.
 */
export function wouldExceedExtended10hLimit(
  shifts: Shift[],
  weeklyStatus: WeeklyRestStatus,
  shiftId: string,
  nextEnabled: boolean
): boolean {
  if (!nextEnabled) return false;
  const target = shifts.find((s) => s.id === shiftId);
  if (!target || target.isExtended10h) return false;

  const workWeekStartMs = weeklyStatus.workWeekStartIso
    ? new Date(weeklyStatus.workWeekStartIso).getTime()
    : null;
  const shiftStartMs = new Date(target.startTime).getTime();
  const inCurrentWorkWeek =
    workWeekStartMs === null || shiftStartMs >= workWeekStartMs - 60_000;

  return inCurrentWorkWeek && weeklyStatus.extended10hDaysUsed >= 2;
}

export function isCompletedReducedDailyRest(rest: RestPeriod, nowMs: number): boolean {
  if (!rest.endTime) return false;
  if (rest.type !== 'daily') return false;
  const durMs = getRestDurationMs(rest, nowMs);
  return durMs >= 9 * HOUR_MS && durMs < 11 * HOUR_MS;
}

function findAdjacentPrecedingRest(
  shift: Shift,
  sortedRests: RestPeriod[]
): RestPeriod | null {
  const shiftStartMs = new Date(shift.startTime).getTime();
  let best: RestPeriod | null = null;
  let bestDiff = Infinity;

  for (const r of sortedRests) {
    if (!r.endTime) continue;
    const restEndMs = new Date(r.endTime).getTime();
    const diff = Math.abs(shiftStartMs - restEndMs);
    if (diff <= ADJACENCY_TOLERANCE_MS && diff < bestDiff) {
      best = r;
      bestDiff = diff;
    }
  }
  if (best) return best;

  // Fallback: latest completed rest ending at or before shift start (within 12h gap)
  const prior = sortedRests.filter((r) => {
    if (!r.endTime) return false;
    const endMs = new Date(r.endTime).getTime();
    return endMs <= shiftStartMs + 60_000 && shiftStartMs - endMs <= 12 * HOUR_MS;
  });
  return prior.length > 0 ? prior[prior.length - 1] : null;
}

function findAdjacentFollowingRest(
  shift: Shift,
  sortedRests: RestPeriod[],
  nextShiftStartMs: number | null
): RestPeriod | null {
  if (!shift.endTime) return null;
  const shiftEndMs = new Date(shift.endTime).getTime();
  let best: RestPeriod | null = null;
  let bestDiff = Infinity;

  for (const r of sortedRests) {
    const restStartMs = new Date(r.startTime).getTime();
    const diff = Math.abs(restStartMs - shiftEndMs);
    if (diff <= ADJACENCY_TOLERANCE_MS && diff < bestDiff) {
      best = r;
      bestDiff = diff;
    }
  }
  if (best) return best;

  // Fallback: earliest rest starting at/after shift end and before next shift start
  const following = sortedRests.find((r) => {
    const restStartMs = new Date(r.startTime).getTime();
    if (restStartMs < shiftEndMs - 60_000) return false;
    if (nextShiftStartMs !== null && restStartMs >= nextShiftStartMs) return false;
    return restStartMs - shiftEndMs <= 12 * HOUR_MS;
  });
  return following ?? null;
}

/**
 * Analyzes all EU 561/2006 reduced daily rest (9h) usages:
 * 1) Completed daily rest between shifts with duration >= 9h and < 11h.
 * 2) Shift duration > 13h (meaning < 11h remains for rest within the 24h window from shift start),
 *    even if the actual following rest was >= 11h.
 * Pairs a >13h shift with its immediately following 9h..11h rest so one daily cycle is never double-counted.
 */
export function analyzeReducedDailyRests(
  shifts: Shift[],
  rests: RestPeriod[],
  nowMs: number,
  sinceMs?: number
): ReducedDailyRestEvent[] {
  const sortedShifts = [...shifts].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );
  const sortedRests = [...rests].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );

  const consumedRestIds = new Set<string>();
  const events: ReducedDailyRestEvent[] = [];

  // 1. Shifts > 13h (24h window rule)
  for (let i = 0; i < sortedShifts.length; i++) {
    const s = sortedShifts[i];
    const startMs = new Date(s.startTime).getTime();
    if (sinceMs !== undefined && startMs < sinceMs - 60_000) continue;

    const endMs = s.endTime ? new Date(s.endTime).getTime() : nowMs;
    const shiftDurMs = Math.max(0, endMs - startMs);
    if (shiftDurMs <= 13 * HOUR_MS) continue;

    const nextShiftStartMs =
      i + 1 < sortedShifts.length
        ? new Date(sortedShifts[i + 1].startTime).getTime()
        : null;
    const followingRest = findAdjacentFollowingRest(s, sortedRests, nextShiftStartMs);
    const windowRemainingRestMs = Math.max(0, DAY_MS - shiftDurMs);
    const dayLabel = formatDayMonth(s.startTime);

    if (followingRest && isCompletedReducedDailyRest(followingRest, nowMs)) {
      consumedRestIds.add(followingRest.id);
      const restDurMs = getRestDurationMs(followingRest, nowMs);
      const reasonDetail = `${formatDurationHM(shiftDurMs)} maiņa → ${formatDurationHM(restDurMs)} pauze`;
      events.push({
        id: `red_both_${s.id}_${followingRest.id}`,
        dateIso: s.startTime,
        dateKey: toLocalDateKey(s.startTime),
        reason: 'both',
        shiftId: s.id,
        restId: followingRest.id,
        shiftDurationMs: shiftDurMs,
        restDurationMs: restDurMs,
        windowRemainingRestMs,
        summaryText: `${dayLabel} (${reasonDetail})`,
        reasonDetail,
        isShiftOver13h: true,
      });
    } else {
      const reasonDetail = `${formatDurationHM(shiftDurMs)} maiņa → ${formatDurationHM(windowRemainingRestMs)} atpūta`;
      events.push({
        id: `red_shift_${s.id}`,
        dateIso: s.startTime,
        dateKey: toLocalDateKey(s.startTime),
        reason: 'shift_over_13h',
        shiftId: s.id,
        restId: followingRest?.id ?? null,
        shiftDurationMs: shiftDurMs,
        restDurationMs: followingRest ? getRestDurationMs(followingRest, nowMs) : null,
        windowRemainingRestMs,
        summaryText: `${dayLabel} (${reasonDetail})`,
        reasonDetail,
        isShiftOver13h: true,
      });
    }
  }

  // 2. Standalone completed daily rests >= 9h and < 11h (not already paired with a >13h shift)
  for (const r of sortedRests) {
    if (consumedRestIds.has(r.id)) continue;
    if (!isCompletedReducedDailyRest(r, nowMs)) continue;
    const startMs = new Date(r.startTime).getTime();
    if (sinceMs !== undefined && startMs < sinceMs - 60_000) continue;

    const restDurMs = getRestDurationMs(r, nowMs);
    const dayLabel = formatDayMonth(r.startTime);
    const reasonDetail = `${formatDurationHM(restDurMs)} pauze`;
    events.push({
      id: `red_rest_${r.id}`,
      dateIso: r.startTime,
      dateKey: toLocalDateKey(r.startTime),
      reason: 'rest_duration',
      shiftId: null,
      restId: r.id,
      shiftDurationMs: null,
      restDurationMs: restDurMs,
      windowRemainingRestMs: null,
      summaryText: `${dayLabel} (${reasonDetail})`,
      reasonDetail,
      isShiftOver13h: false,
    });
  }

  return events.sort(
    (a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime()
  );
}

/**
 * Computes preceding & following rest context and 9h reduced-rest status for a single shift
 * (used in Calendar Day Overview cards).
 */
export function getShiftRestContext(
  shift: Shift,
  allShifts: Shift[],
  allRests: RestPeriod[],
  nowMs: number
): ShiftRestContext {
  const sortedShifts = [...allShifts].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );
  const sortedRests = [...allRests].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );

  const shiftIdx = sortedShifts.findIndex((s) => s.id === shift.id);
  const nextShiftStartMs =
    shiftIdx >= 0 && shiftIdx + 1 < sortedShifts.length
      ? new Date(sortedShifts[shiftIdx + 1].startTime).getTime()
      : null;

  const startMs = new Date(shift.startTime).getTime();
  const endMs = shift.endTime ? new Date(shift.endTime).getTime() : nowMs;
  const shiftDurationMs = Math.max(0, endMs - startMs);
  const isShiftOver13h = shiftDurationMs > 13 * HOUR_MS;
  const windowRemainingRestMs = isShiftOver13h
    ? Math.max(0, DAY_MS - shiftDurationMs)
    : null;

  const prevRest = findAdjacentPrecedingRest(shift, sortedRests);
  const nextRest = findAdjacentFollowingRest(shift, sortedRests, nextShiftStartMs);

  const precedingRest: AdjacentRestInfo | null = prevRest
    ? {
        rest: prevRest,
        durationMs: getRestDurationMs(prevRest, nowMs),
        isOngoing: prevRest.endTime === null,
        isReduced9h: isCompletedReducedDailyRest(prevRest, nowMs),
      }
    : null;

  const followingRest: AdjacentRestInfo | null = nextRest
    ? {
        rest: nextRest,
        durationMs: getRestDurationMs(nextRest, nowMs),
        isOngoing: nextRest.endTime === null,
        isReduced9h: isCompletedReducedDailyRest(nextRest, nowMs),
      }
    : null;

  let reducedReason: ReducedDailyRestReason | null = null;
  if (isShiftOver13h && followingRest?.isReduced9h) {
    reducedReason = 'both';
  } else if (isShiftOver13h) {
    reducedReason = 'shift_over_13h';
  } else if (followingRest?.isReduced9h) {
    reducedReason = 'rest_duration';
  }

  return {
    shiftDurationMs,
    isShiftOver13h,
    windowRemainingRestMs,
    precedingRest,
    followingRest,
    countsAsReduced9h: reducedReason !== null,
    reducedReason,
  };
}

export function computeDailyWindowStatus(
  shifts: Shift[],
  rests: RestPeriod[],
  weeklyStatus: WeeklyRestStatus,
  nowMs: number
): DailyWindowStatus {
  const workWeekStartMs = weeklyStatus.workWeekStartIso
    ? new Date(weeklyStatus.workWeekStartIso).getTime()
    : undefined;

  const reducedDailyRestEvents = analyzeReducedDailyRests(
    shifts,
    rests,
    nowMs,
    workWeekStartMs
  );

  const reducedDailyRestsUsed = reducedDailyRestEvents.length;
  const reducedDailyRestsRemaining = Math.max(0, 3 - reducedDailyRestsUsed);
  const canUse15hWindow = reducedDailyRestsRemaining > 0;

  const activeShift = shifts.find((s) => s.endTime === null) ?? null;
  const activeRest = rests.find((r) => r.endTime === null) ?? null;

  if (activeShift) {
    const startMs = new Date(activeShift.startTime).getTime();
    const end13Ms = startMs + 13 * HOUR_MS;
    const end15Ms = startMs + 15 * HOUR_MS;
    const elapsedMs = Math.max(0, nowMs - startMs);
    const isPast13h = elapsedMs > 13 * HOUR_MS;
    const isPast15h = elapsedMs > 15 * HOUR_MS;

    const activeDeadlineMs = canUse15hWindow ? end15Ms : end13Ms;
    const nextRequiredRestHours: 9 | 11 =
      canUse15hWindow && isPast13h ? 9 : canUse15hWindow ? 9 : 11;

    return {
      mode: 'working',
      reducedDailyRestsUsed,
      reducedDailyRestsRemaining,
      reducedDailyRestEvents,
      canUse15hWindow,
      standardEnd13h: new Date(end13Ms).toISOString(),
      extendedEnd15h: new Date(end15Ms).toISOString(),
      activeDeadline: new Date(activeDeadlineMs).toISOString(),
      remainingTo13hMs: end13Ms - nowMs,
      remainingTo15hMs: end15Ms - nowMs,
      isPast13h,
      isPast15h,
      nextRequiredRestHours,
      rest9hDoneAt: null,
      rest11hDoneAt: null,
      rest24hDoneAt: null,
      rest45hDoneAt: null,
      elapsedRestHours: null,
    };
  }

  if (activeRest) {
    const startMs = new Date(activeRest.startTime).getTime();
    const elapsedHours = Math.max(0, nowMs - startMs) / HOUR_MS;
    return {
      mode: 'resting',
      reducedDailyRestsUsed,
      reducedDailyRestsRemaining,
      reducedDailyRestEvents,
      canUse15hWindow,
      standardEnd13h: null,
      extendedEnd15h: null,
      activeDeadline: null,
      remainingTo13hMs: null,
      remainingTo15hMs: null,
      isPast13h: false,
      isPast15h: false,
      nextRequiredRestHours: canUse15hWindow ? 9 : 11,
      rest9hDoneAt: new Date(startMs + 9 * HOUR_MS).toISOString(),
      rest11hDoneAt: new Date(startMs + 11 * HOUR_MS).toISOString(),
      rest24hDoneAt: new Date(startMs + 24 * HOUR_MS).toISOString(),
      rest45hDoneAt: new Date(startMs + 45 * HOUR_MS).toISOString(),
      elapsedRestHours: elapsedHours,
    };
  }

  return {
    mode: 'idle',
    reducedDailyRestsUsed,
    reducedDailyRestsRemaining,
    reducedDailyRestEvents,
    canUse15hWindow,
    standardEnd13h: null,
    extendedEnd15h: null,
    activeDeadline: null,
    remainingTo13hMs: null,
    remainingTo15hMs: null,
    isPast13h: false,
    isPast15h: false,
    nextRequiredRestHours: canUse15hWindow ? 9 : 11,
    rest9hDoneAt: null,
    rest11hDoneAt: null,
    rest24hDoneAt: null,
    rest45hDoneAt: null,
    elapsedRestHours: null,
  };
}
