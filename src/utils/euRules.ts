import type { AppSettings, RestPeriod, Shift } from '../types/models';

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;
const MAX_WORK_WEEK_MS = 6 * DAY_MS; // 144 hours between weekly rests (EU 561/2006)

export interface DailyWindowStatus {
  mode: 'working' | 'resting' | 'idle';
  reducedDailyRestsUsed: number;
  reducedDailyRestsRemaining: number;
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

export function computeDailyWindowStatus(
  shifts: Shift[],
  rests: RestPeriod[],
  weeklyStatus: WeeklyRestStatus,
  nowMs: number
): DailyWindowStatus {
  const workWeekStartMs = weeklyStatus.workWeekStartIso
    ? new Date(weeklyStatus.workWeekStartIso).getTime()
    : 0;

  // Count reduced daily rests (duration >= 8.5h and < 11h, and not weekly) since workWeekStart
  const reducedRestsSinceWeekly = rests.filter((r) => {
    if (!r.endTime) return false;
    if (r.type !== 'daily') return false;
    const startMs = new Date(r.startTime).getTime();
    if (startMs < workWeekStartMs) return false;
    const hours = getRestDurationMs(r, nowMs) / HOUR_MS;
    return hours >= 8.5 && hours < 11;
  });

  // Also count completed shifts > 13h since workWeekStart if rest wasn't logged separately
  const extendedShiftsCount = shifts.filter((s) => {
    if (!s.endTime) return false;
    const startMs = new Date(s.startTime).getTime();
    if (startMs < workWeekStartMs) return false;
    const hours = (new Date(s.endTime).getTime() - startMs) / HOUR_MS;
    return hours > 13;
  }).length;

  const reducedDailyRestsUsed = Math.min(
    3,
    Math.max(reducedRestsSinceWeekly.length, extendedShiftsCount)
  );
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
