import type { AppDataState } from '../types/models';

const HOUR = 3600_000;

export function createSeedData(nowMs = Date.now()): AppDataState {
  const iso = (offsetHours: number) => new Date(nowMs + offsetHours * HOUR).toISOString();

  // Timeline (working backwards from nowMs):
  // -106h .. -80h : Weekly reduced rest (26h -> weekly_24) => EU rule mandates next weekly rest = 45h!
  // -80h  .. -68h : Shift 1 (12h) Rīga -> Kauņa (312 km)
  // -68h  .. -57h : Daily rest 1 (11h)
  // -57h  .. -43.5h : Shift 2 (13.5h - extended day! uses 1/3 reduced daily rest) Kauņa -> Varšava (468 km)
  // -43.5h .. -34h : Daily rest 2 (9.5h - reduced daily rest)
  // -34h  .. -22h : Shift 3 (12h) Varšava -> Poznaņa -> Frankfurte pie Oderas (514 km)
  // -22h  .. -11h : Daily rest 3 (11h)
  // -11h  .. -9.5h ... wait let's put Shift 3 ending 9.5h ago so active rest is 9.5h!
  // Let's keep timeline strictly contiguous with zero gaps:
  // -96h .. -70h (26h) : Weekly rest (24h reduced)
  // -70h .. -58h (12h) : Shift 1 (Rīga -> Kauņa, 312 km)
  // -58h .. -47h (11h) : Daily rest 1
  // -47h .. -33.5h (13.5h) : Shift 2 (Kauņa -> Varšava, 468 km)
  // -33.5h .. -24h (9.5h) : Daily rest 2 (reduced 9h)
  // -24h .. -12h (12h) : Shift 3 (Varšava -> Poznaņa, 496 km)
  // -12h .. null (12h running) or -9.5h .. null: let's make Shift 3 end at -9.5h!
  // Shift 3: -21.5h .. -9.5h (12h), Daily rest 2: -33.5h .. -21.5h (12h? Let's keep Daily rest 2 = 9.5h -> Shift 3 = -24h .. -12h, or shift everything +2.5h)

  const tWeeklyStart = iso(-93.5);
  const tShift1Start = iso(-67.5); // 26h weekly_24 rest
  const tShift1End = iso(-55.5);   // 12h shift
  const tShift2Start = iso(-44.5); // 11h daily rest
  const tShift2End = iso(-31.0);   // 13.5h extended shift
  const tShift3Start = iso(-21.5); // 9.5h reduced daily rest
  const tShift3End = iso(-9.5);    // 12h shift -> active rest started 9.5h ago

  return {
    shifts: [
      {
        id: 'shift_seed_1',
        startTime: tShift1Start,
        endTime: tShift1End,
        truckPlate: 'NM-4821',
        trailerPlate: 'T-4401',
        startOdometer: 412340,
        endOdometer: 412652,
        distanceDriven: 312,
        startLocation: {
          lat: 56.9496,
          lng: 24.1052,
          capturedAt: tShift1Start,
          label: 'Rīga, Krasta iela',
        },
        endLocation: {
          lat: 54.8985,
          lng: 23.9036,
          capturedAt: tShift1End,
          label: 'Kauņa, A1 stāvvieta',
        },
        notes: 'Via Baltica, mierīga satiksme līdz Bauskai.',
      },
      {
        id: 'shift_seed_2',
        startTime: tShift2Start,
        endTime: tShift2End,
        truckPlate: 'NM-4821',
        trailerPlate: 'C-8912',
        startOdometer: 412652,
        endOdometer: 413120,
        distanceDriven: 468,
        startLocation: {
          lat: 54.8985,
          lng: 23.9036,
          capturedAt: tShift2Start,
          label: 'Kauņa',
        },
        endLocation: {
          lat: 52.2297,
          lng: 21.0122,
          capturedAt: tShift2End,
          label: 'Varšava, A2 MOP',
        },
        notes: 'Pagarinātā diena (13h 30m), piekabes maiņa Kauņā.',
        isExtended10h: true,
      },
      {
        id: 'shift_seed_3',
        startTime: tShift3Start,
        endTime: tShift3End,
        truckPlate: 'NM-4821',
        trailerPlate: 'C-8912',
        startOdometer: 413120,
        endOdometer: 413616,
        distanceDriven: 496,
        startLocation: {
          lat: 52.2297,
          lng: 21.0122,
          capturedAt: tShift3Start,
          label: 'Varšava, A2 MOP',
        },
        endLocation: {
          lat: 52.4064,
          lng: 16.9252,
          capturedAt: tShift3End,
          label: 'Poznaņa, Autohof A2',
        },
        notes: 'A2 maģistrāle, labs segums, bez sastrēgumiem.',
      },
    ],
    rests: [
      {
        id: 'rest_seed_weekly_45',
        startTime: iso(-285.5),
        endTime: iso(-238.5),
        type: 'weekly_45',
        notes: 'Pilnā iknedēļas atpūta (47h) mājās.',
      },
      {
        id: 'rest_seed_weekly',
        startTime: tWeeklyStart,
        endTime: tShift1Start,
        type: 'weekly_24',
        notes: 'Saīsinātā iknedēļas atpūta (26h) Rīgā.',
      },
      {
        id: 'rest_seed_1',
        startTime: tShift1End,
        endTime: tShift2Start,
        type: 'daily',
        notes: 'Pilnā 11h ikdienas atpūta.',
      },
      {
        id: 'rest_seed_2',
        startTime: tShift2End,
        endTime: tShift3Start,
        type: 'daily',
        notes: 'Saīsinātā 9h30m ikdienas atpūta MOP stāvvietā.',
      },
      {
        id: 'rest_seed_active',
        startTime: tShift3End,
        endTime: null,
        type: 'daily',
        notes: '',
      },
    ],
    gpsMarks: [
      {
        id: 'gps_seed_1',
        category: 'pause',
        lat: 55.7348,
        lng: 24.3575,
        createdAt: iso(-61),
        note: 'Panevēžas apvedceļa stāvvieta — klusa vieta 45 min pauzei un kafijai.',
        shiftId: 'shift_seed_1',
      },
      {
        id: 'gps_seed_2',
        category: 'route',
        lat: 54.1115,
        lng: 22.9308,
        createdAt: iso(-39),
        note: 'Suvalku S61 apvedceļš — ātra izbraukšana bez luksoforiem.',
        shiftId: 'shift_seed_2',
      },
      {
        id: 'gps_seed_3',
        category: 'exit',
        lat: 52.3186,
        lng: 17.5624,
        createdAt: iso(-12),
        note: 'A2 nobrauktuve Września — ērta iebraukšana stāvvietā no rietumu puses.',
        shiftId: 'shift_seed_3',
      },
    ],
    trailers: [
      {
        id: 'trl_seed_1',
        plate: 'T-4401',
        startDate: tShift1Start,
        endDate: tShift2Start,
        notes: 'Tentnieks Schmitz, nodots Kauņas terminālī.',
      },
      {
        id: 'trl_seed_2',
        plate: 'C-8912',
        startDate: tShift2Start,
        endDate: null,
        notes: 'Refrižerators Krone, spiediens riepās pārbaudīts.',
      },
    ],
    fuelLogs: [
      {
        id: 'fuel_seed_1',
        dateTime: iso(-66),
        truckPlate: 'NM-4821',
        odometer: 412365,
        liters: 420,
        totalCost: 659.4,
        adBlueLiters: 45,
        notes: 'Circle K Ķekava, pilna bāka.',
        shiftId: 'shift_seed_1',
      },
      {
        id: 'fuel_seed_2',
        dateTime: iso(-18),
        truckPlate: 'NM-4821',
        odometer: 413280,
        liters: 385,
        totalCost: 589.05,
        adBlueLiters: 35,
        notes: 'Orlen A2 MOP, uzpilde pirms Poznaņas.',
        shiftId: 'shift_seed_3',
      },
    ],
    settings: {
      defaultTruckPlate: 'NM-4821',
      defaultTrailerPlate: 'C-8912',
      mapStyle: 'osm',
      manualWeeklyRestTarget: 'auto',
      soundEnabled: true,
      fuelTrackingEnabled: false,
    },
  };
}

export function createEmptyState(): AppDataState {
  return {
    shifts: [],
    rests: [],
    gpsMarks: [],
    trailers: [],
    fuelLogs: [],
    settings: {
      defaultTruckPlate: '',
      defaultTrailerPlate: '',
      mapStyle: 'osm',
      manualWeeklyRestTarget: 'auto',
      soundEnabled: true,
      fuelTrackingEnabled: false,
    },
  };
}
