import type {
  AppDataState,
  GpsMark,
  RestPeriod,
  Shift,
  TrailerRecord,
} from '../types/models';
import { GPS_CATEGORY_LABELS, REST_TYPE_LABELS } from '../types/models';
import {
  formatCoords,
  formatDateShort,
  formatDurationHM,
  formatTimeHM,
  getLatvianMonthName,
} from './dateTime';

const LV_MONTHS_GENITIVE = [
  'janvaris',
  'februaris',
  'marts',
  'aprilis',
  'maijs',
  'junijs',
  'julijs',
  'augusts',
  'septembris',
  'oktobris',
  'novembris',
  'decembris',
  'janvara',
  'februara',
  'marta',
  'aprila',
  'maija',
  'junija',
  'julija',
  'augusta',
  'septembra',
  'oktobra',
  'novembra',
  'decembra',
];

export function normalizeForSearch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function buildDateSearchText(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const monthIdx = d.getMonth();
  const nom = normalizeForSearch(getLatvianMonthName(monthIdx));
  const gen = LV_MONTHS_GENITIVE[monthIdx + 12] ?? '';
  const ddmm = `${String(d.getDate()).padStart(2, '0')}.${String(monthIdx + 1).padStart(2, '0')}`;
  return `${formatDateShort(d)} ${ddmm} ${formatTimeHM(d)} ${d.getFullYear()} ${nom} ${gen}`;
}

interface ParsedToken {
  raw: string;
  comparator?: { op: '>' | '>=' | '<' | '<='; value: number };
  kmNumber?: number;
}

function parseQueryTokens(query: string): ParsedToken[] {
  const norm = normalizeForSearch(query);
  if (!norm) return [];

  // Normalize "> 700" -> ">700", "749 km" -> "749km"
  const compact = norm
    .replace(/([<>]=?)\s+(\d)/g, '$1$2')
    .replace(/(\d)\s+km\b/g, '$1km');

  return compact
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const cmp = tok.match(/^([<>]=?)(\d+(?:\.\d+)?)(?:km)?$/);
      if (cmp) {
        return {
          raw: tok,
          comparator: {
            op: cmp[1] as '>' | '>=' | '<' | '<=',
            value: Number(cmp[2]),
          },
        };
      }
      const kmMatch = tok.match(/^(\d+)km$/);
      if (kmMatch) {
        return { raw: tok, kmNumber: Number(kmMatch[1]) };
      }
      return { raw: tok };
    });
}

function evaluateComparison(
  actual: number | null,
  cmp: { op: '>' | '>=' | '<' | '<='; value: number }
): boolean {
  if (actual === null) return false;
  switch (cmp.op) {
    case '>':
      return actual > cmp.value;
    case '>=':
      return actual >= cmp.value;
    case '<':
      return actual < cmp.value;
    case '<=':
      return actual <= cmp.value;
  }
}

export interface GlobalSearchResults {
  query: string;
  shifts: Shift[];
  gpsMarks: GpsMark[];
  trailers: TrailerRecord[];
  rests: RestPeriod[];
  totalCount: number;
  totalShiftKm: number;
}

export function runGlobalSearch(
  state: AppDataState,
  query: string,
  nowMs = Date.now()
): GlobalSearchResults {
  const tokens = parseQueryTokens(query);
  if (tokens.length === 0) {
    return {
      query,
      shifts: [],
      gpsMarks: [],
      trailers: [],
      rests: [],
      totalCount: 0,
      totalShiftKm: 0,
    };
  }

  const hasComparator = tokens.some((t) => Boolean(t.comparator));

  // 1. Shifts
  const shifts = state.shifts
    .filter((s) => {
      const dist =
        s.distanceDriven ??
        (s.endOdometer !== null ? Math.max(0, s.endOdometer - s.startOdometer) : null);
      const durMs =
        (s.endTime ? new Date(s.endTime).getTime() : nowMs) -
        new Date(s.startTime).getTime();
      const durHours = Math.round(durMs / 3600_000);
      const haystack = normalizeForSearch(
        [
          buildDateSearchText(s.startTime),
          buildDateSearchText(s.endTime),
          s.truckPlate,
          s.trailerPlate,
          String(s.startOdometer),
          s.endOdometer !== null ? String(s.endOdometer) : '',
          dist !== null ? `${dist} ${dist}km` : 'aktiva',
          formatDurationHM(durMs),
          `${durHours}h`,
          s.isExtended10h ? '10h pagarinata brauksana diena' : '',
          s.notes,
        ].join(' ')
      );

      return tokens.every((tok) => {
        if (tok.comparator) {
          return evaluateComparison(dist, tok.comparator);
        }
        if (tok.kmNumber !== undefined) {
          return dist !== null && String(dist).includes(String(tok.kmNumber));
        }
        return haystack.includes(tok.raw);
      });
    })
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());

  // 2. GPS Marks (skip if query uses numeric km comparator like >700)
  const gpsMarks = hasComparator
    ? []
    : state.gpsMarks
        .filter((m) => {
          const catKeywords =
            m.category === 'pause'
              ? 'pauze pauzes vieta stavieta'
              : m.category === 'route'
              ? 'cels marsruts apvedcels'
              : 'nobrauktuve iebrauktuve izbrauktuve';
          const haystack = normalizeForSearch(
            [
              GPS_CATEGORY_LABELS[m.category],
              catKeywords,
              m.note,
              buildDateSearchText(m.createdAt),
              formatCoords(m.lat, m.lng),
            ].join(' ')
          );
          return tokens.every((tok) => !tok.kmNumber && haystack.includes(tok.raw));
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // 3. Trailers
  const trailers = hasComparator
    ? []
    : state.trailers
        .filter((t) => {
          const haystack = normalizeForSearch(
            [
              t.plate,
              t.notes,
              buildDateSearchText(t.startDate),
              buildDateSearchText(t.endDate),
              t.endDate === null ? 'aktiva piekabinata' : 'atkabinata',
            ].join(' ')
          );
          return tokens.every((tok) => !tok.kmNumber && haystack.includes(tok.raw));
        })
        .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());

  // 4. Rests
  const rests = hasComparator
    ? []
    : state.rests
        .filter((r) => {
          const durMs =
            (r.endTime ? new Date(r.endTime).getTime() : nowMs) -
            new Date(r.startTime).getTime();
          const durHours = Math.floor(durMs / 3600_000);
          const typeKeywords =
            r.type === 'weekly_45'
              ? '45h iknedelas pilna atputa'
              : r.type === 'weekly_24'
              ? '24h iknedelas saisinata atputa'
              : 'ikdienas 9h 11h atputa';
          const ferryKeywords = r.isFerry ? 'pramis prami vilciens ferry' : '';
          const haystack = normalizeForSearch(
            [
              REST_TYPE_LABELS[r.type],
              typeKeywords,
              ferryKeywords,
              `${durHours}h`,
              formatDurationHM(durMs),
              buildDateSearchText(r.startTime),
              buildDateSearchText(r.endTime),
              r.notes,
            ].join(' ')
          );
          return tokens.every((tok) => !tok.kmNumber && haystack.includes(tok.raw));
        })
        .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());

  const totalShiftKm = shifts.reduce((acc, s) => {
    const km =
      s.distanceDriven ??
      (s.endOdometer !== null ? Math.max(0, s.endOdometer - s.startOdometer) : 0);
    return acc + km;
  }, 0);

  return {
    query,
    shifts,
    gpsMarks,
    trailers,
    rests,
    totalCount: shifts.length + gpsMarks.length + trailers.length + rests.length,
    totalShiftKm,
  };
}
