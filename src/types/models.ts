export interface GeoPoint {
  lat: number;
  lng: number;
  accuracy?: number;
  capturedAt: string;
  label?: string;
}

export interface Shift {
  id: string;
  startTime: string;
  endTime: string | null;
  truckPlate: string;
  trailerPlate: string;
  startOdometer: number;
  endOdometer: number | null;
  distanceDriven: number | null;
  startLocation: GeoPoint | null;
  endLocation: GeoPoint | null;
  notes: string;
  isExtended10h?: boolean;
}

export const EXTENDED_10H_LIMIT_WARNING =
  'Šajā darba nedēļā jau izmantotas 2/2 pagarinātās 10h braukšanas dienas (ES 561/2006 limits).';

export type RestType = 'daily' | 'weekly_24' | 'weekly_45';

export interface RestPeriod {
  id: string;
  startTime: string;
  endTime: string | null;
  type: RestType;
  notes: string;
  isFerry?: boolean;
}

export const FERRY_NOTE_TAG = 'Prāmis / vilciens';
export const FERRY_EU_RULE_HINT =
  '11h pilno ikdienas atpūtu drīkst pārtraukt līdz 2 reizēm uzbraukšanai/nobraukšanai (kopā max 1h)';

export type GpsMarkCategory = 'pause' | 'route' | 'exit';

export interface GpsMark {
  id: string;
  category: GpsMarkCategory;
  lat: number;
  lng: number;
  createdAt: string;
  note: string;
  shiftId: string | null;
}

export interface TrailerRecord {
  id: string;
  plate: string;
  startDate: string;
  endDate: string | null;
  notes: string;
}

export interface FuelLog {
  id: string;
  dateTime: string;
  truckPlate: string;
  odometer: number;
  liters: number;
  totalCost: number | null;
  adBlueLiters: number | null;
  notes: string;
  shiftId: string | null;
}

export interface AppSettings {
  defaultTruckPlate: string;
  defaultTrailerPlate: string;
  mapStyle: 'osm' | 'positron';
  manualWeeklyRestTarget: 'auto' | '24' | '45';
  soundEnabled: boolean;
  fuelTrackingEnabled: boolean;
}

export interface AppDataState {
  shifts: Shift[];
  rests: RestPeriod[];
  gpsMarks: GpsMark[];
  trailers: TrailerRecord[];
  fuelLogs: FuelLog[];
  settings: AppSettings;
}

export interface UndoSnapshot {
  id: string;
  timestamp: string;
  actionLabel: string;
  state: AppDataState;
}

export type StatsPeriod = 'week' | 'month' | 'year' | 'all';

export type NavTab = 'home' | 'map' | 'trailers' | 'calendar' | 'stats';

export const GPS_CATEGORY_LABELS: Record<GpsMarkCategory, string> = {
  pause: 'Pauzes vieta',
  route: 'Ceļš / Maršruts',
  exit: 'Nobrauktuve / Iebrauktuve',
};

export const REST_TYPE_LABELS: Record<RestType, string> = {
  daily: 'Ikdienas atpūta',
  weekly_24: 'Iknedēļas atpūta (24h)',
  weekly_45: 'Iknedēļas atpūta (45h)',
};
