import type { FuelLog, Shift, StatsPeriod } from '../types/models';
import { getStartOfISOWeek } from './dateTime';

export interface DriverStatistics {
  shiftCount: number;
  totalKm: number;
  totalWorkHours: number;
  averageKmPerShift: number;
  totalFuelLiters: number;
  totalFuelCost: number;
  averageFuelPer100Km: number | null;
  filteredShifts: Shift[];
  filteredFuelLogs: FuelLog[];
}

export function isDateInPeriod(iso: string, period: StatsPeriod, now: Date): boolean {
  if (period === 'all') return true;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;

  if (period === 'week') {
    const startOfWeek = getStartOfISOWeek(now);
    return d.getTime() >= startOfWeek.getTime();
  }
  if (period === 'month') {
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  if (period === 'year') {
    return d.getFullYear() === now.getFullYear();
  }
  return true;
}

export function computeDriverStatistics(
  shifts: Shift[],
  fuelLogs: FuelLog[],
  period: StatsPeriod,
  searchQuery: string,
  now: Date
): DriverStatistics {
  const q = searchQuery.trim().toLowerCase();

  const filteredShifts = shifts
    .filter((s) => isDateInPeriod(s.startTime, period, now))
    .filter((s) => {
      if (!q) return true;
      return (
        s.truckPlate.toLowerCase().includes(q) ||
        s.trailerPlate.toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());

  const filteredFuelLogs = fuelLogs
    .filter((f) => isDateInPeriod(f.dateTime, period, now))
    .filter((f) => {
      if (!q) return true;
      return (
        f.truckPlate.toLowerCase().includes(q) ||
        f.notes.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime());

  let totalKm = 0;
  let totalWorkMs = 0;
  let completedWithKmCount = 0;

  for (const s of filteredShifts) {
    const km =
      s.distanceDriven ??
      (s.endOdometer !== null ? Math.max(0, s.endOdometer - s.startOdometer) : 0);
    if (km > 0) {
      totalKm += km;
      completedWithKmCount += 1;
    }
    const startMs = new Date(s.startTime).getTime();
    const endMs = s.endTime ? new Date(s.endTime).getTime() : now.getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs) {
      totalWorkMs += endMs - startMs;
    }
  }

  const totalFuelLiters = filteredFuelLogs.reduce((acc, f) => acc + f.liters, 0);
  const totalFuelCost = filteredFuelLogs.reduce((acc, f) => acc + (f.totalCost ?? 0), 0);
  const averageKmPerShift =
    completedWithKmCount > 0 ? Math.round(totalKm / completedWithKmCount) : 0;
  const averageFuelPer100Km =
    totalKm > 50 && totalFuelLiters > 0
      ? Number(((totalFuelLiters / totalKm) * 100).toFixed(1))
      : null;

  return {
    shiftCount: filteredShifts.length,
    totalKm,
    totalWorkHours: Number((totalWorkMs / 3600_000).toFixed(1)),
    averageKmPerShift,
    totalFuelLiters: Number(totalFuelLiters.toFixed(1)),
    totalFuelCost: Number(totalFuelCost.toFixed(2)),
    averageFuelPer100Km,
    filteredShifts,
    filteredFuelLogs,
  };
}
