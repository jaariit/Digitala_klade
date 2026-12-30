const LV_WEEKDAYS = [
  'Svētdiena',
  'Pirmdiena',
  'Otrdiena',
  'Trešdiena',
  'Ceturtdiena',
  'Piektdiena',
  'Sestdiena',
];

const LV_WEEKDAYS_SHORT = ['Pr', 'Ot', 'Tr', 'Ce', 'Pk', 'Se', 'Sv'];

// Indexed by Date.prototype.getDay() (0 = Sunday .. 6 = Saturday)
const LV_WEEKDAYS_COMPACT_BY_DAY = ['Sv', 'P', 'O', 'T', 'C', 'Pk', 'S'];
const LV_WEEKDAYS_ABBR_BY_DAY = [
  'Svētd.',
  'Pirmd.',
  'Otrd.',
  'Trešd.',
  'Ceturtd.',
  'Piektd.',
  'Sestd.',
];

const LV_MONTHS_GENITIVE = [
  'janvāris',
  'februāris',
  'marts',
  'aprīlis',
  'maijs',
  'jūnijs',
  'jūlijs',
  'augusts',
  'septembris',
  'oktobris',
  'novembris',
  'decembris',
];

const LV_MONTHS_NOMINATIVE = [
  'Janvāris',
  'Februāris',
  'Marts',
  'Aprīlis',
  'Maijs',
  'Jūnijs',
  'Jūlijs',
  'Augusts',
  'Septembris',
  'Oktobris',
  'Novembris',
  'Decembris',
];

export function getLatvianWeekdayShortHeaders(): string[] {
  return LV_WEEKDAYS_SHORT;
}

export function getLatvianMonthName(monthIndex: number): string {
  return LV_MONTHS_NOMINATIVE[((monthIndex % 12) + 12) % 12];
}

export function formatLatvianHeaderDate(date: Date): {
  weekday: string;
  dayMonth: string;
  isoWeek: number;
  full: string;
} {
  const weekday = LV_WEEKDAYS[date.getDay()];
  const day = date.getDate();
  const month = LV_MONTHS_GENITIVE[date.getMonth()];
  const isoWeek = getISOWeekNumber(date);
  return {
    weekday,
    dayMonth: `${day}. ${month}`,
    isoWeek,
    full: `${weekday}, ${day}. ${month}`,
  };
}

/**
 * Computes ISO-8601 week number (Monday as first day of week, week 1 contains Jan 4).
 */
export function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function formatDurationHMS(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationHM(ms: number): string {
  const sign = ms < 0 ? '-' : '';
  const absMinutes = Math.floor(Math.abs(ms) / 60000);
  const hours = Math.floor(absMinutes / 60);
  const minutes = absMinutes % 60;
  return `${sign}${hours}h ${String(minutes).padStart(2, '0')}m`;
}

export function formatTimeHM(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '--:--';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDateShort(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '--.--.----';
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

export function formatDateTimeShort(isoOrDate: string | Date): string {
  return `${formatDateShort(isoOrDate)} ${formatTimeHM(isoOrDate)}`;
}

export function formatDateTimeWithWeekday(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '—';
  return `${LV_WEEKDAYS_ABBR_BY_DAY[d.getDay()]}, ${formatDateTimeShort(d)}`;
}

/**
 * Returns 6 short Latvian weekday labels (e.g. ['Sv', 'P', 'O', 'T', 'C', 'Pk'])
 * starting from the first working day of the current 6-day work week cycle.
 */
export function getWorkWeekWeekdayLabels(workWeekStartIso: string | null): string[] | null {
  if (!workWeekStartIso) return null;
  const d = new Date(workWeekStartIso);
  if (Number.isNaN(d.getTime())) return null;
  const startDay = d.getDay();
  return Array.from({ length: 6 }, (_, i) => LV_WEEKDAYS_COMPACT_BY_DAY[(startDay + i) % 7]);
}

export function formatDayMonth(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '--.--';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}`;
}

export function formatDayMonthHM(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '--.-- --:--';
  return `${formatDayMonth(d)} ${formatTimeHM(d)}`;
}

export function toLocalDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function toDateTimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeLocalValue(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function getStartOfISOWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
