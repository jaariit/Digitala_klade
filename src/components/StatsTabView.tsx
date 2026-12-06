import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { FuelLog, Shift, StatsPeriod } from '../types/models';
import { computeDriverStatistics } from '../utils/stats';
import { formatDateTimeShort, formatDurationHM } from '../utils/dateTime';

interface StatsTabViewProps {
  shifts: Shift[];
  fuelLogs: FuelLog[];
  fuelTrackingEnabled: boolean;
  nowMs: number;
}

const PERIOD_OPTIONS: Array<{ id: StatsPeriod; label: string }> = [
  { id: 'week', label: 'Šonedēļ' },
  { id: 'month', label: 'Šomēnes' },
  { id: 'year', label: 'Šogad' },
  { id: 'all', label: 'Viss laiks' },
];

export const StatsTabView: React.FC<StatsTabViewProps> = ({
  shifts,
  fuelLogs,
  fuelTrackingEnabled,
  nowMs,
}) => {
  const [period, setPeriod] = useState<StatsPeriod>('month');
  const [searchQuery, setSearchQuery] = useState('');

  const stats = useMemo(
    () =>
      computeDriverStatistics(shifts, fuelLogs, period, searchQuery, new Date(nowMs)),
    [shifts, fuelLogs, period, searchQuery, nowMs]
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#F4F4F6]">Statistika un meklēšana</h1>
        <p className="text-xs text-[#A1A1AA] mt-0.5">
          {fuelTrackingEnabled
            ? 'Nobraukums, darba stundas, degvielas patēriņš un ierakstu meklēšana'
            : 'Nobraukums, darba stundas un ierakstu meklēšana'}
        </p>
      </div>

      {/* Period Filter + Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          className="inline-flex rounded-xl bg-[#1C1C1C] p-1 border border-[#2E2E34] overflow-x-auto"
          role="group"
          aria-label="Laika perioda filtrs"
        >
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              aria-pressed={period === opt.id}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                period === opt.id
                  ? 'bg-amber-500 text-[#151419] font-semibold'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F6]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Meklēt pēc vilcēja, piekabes vai piezīmēm..."
            aria-label="Meklēt pēc vilcēja, piekabes vai piezīmēm"
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#1C1C1C] border border-[#2E2E34] text-sm text-[#F4F4F6] placeholder-[#71717A] focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div
        className={`grid gap-3.5 ${
          fuelTrackingEnabled ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'
        }`}
      >
        <div className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 space-y-1">
          <div className="text-xs text-[#A1A1AA]">Kopējais nobraukums</div>
          <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#F4F4F6]">
            {stats.totalKm.toLocaleString('lv-LV')}
            <span className="text-sm font-normal text-[#A1A1AA] ml-1">km</span>
          </div>
          <div className="text-xs text-[#A1A1AA] font-mono tabular-nums">
            {stats.shiftCount} maiņas
          </div>
        </div>

        <div className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 space-y-1">
          <div className="text-xs text-[#A1A1AA]">Darba stundas</div>
          <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#F4F4F6]">
            {stats.totalWorkHours.toFixed(1)}
            <span className="text-sm font-normal text-[#A1A1AA] ml-1">h</span>
          </div>
          <div className="text-xs text-[#A1A1AA]">Kopējais maiņu laiks</div>
        </div>

        <div className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 space-y-1">
          <div className="text-xs text-[#A1A1AA]">Vidēji maiņā</div>
          <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-400">
            {stats.averageKmPerShift.toLocaleString('lv-LV')}
            <span className="text-sm font-normal text-[#A1A1AA] ml-1">km</span>
          </div>
          <div className="text-xs text-[#A1A1AA]">Pabeigtajās maiņās</div>
        </div>

        {fuelTrackingEnabled && (
          <div className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 space-y-1">
            <div className="text-xs text-[#A1A1AA]">Degviela</div>
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#F4F4F6]">
              {stats.totalFuelLiters.toLocaleString('lv-LV')}
              <span className="text-sm font-normal text-[#A1A1AA] ml-1">L</span>
            </div>
            <div className="text-xs text-[#A1A1AA] font-mono tabular-nums">
              {stats.averageFuelPer100Km !== null
                ? `~${stats.averageFuelPer100Km} L/100km`
                : stats.totalFuelCost > 0
                ? `${stats.totalFuelCost.toFixed(2)} €`
                : 'Nav patēriņa datu'}
            </div>
          </div>
        )}
      </div>

      {/* Filtered Shifts List */}
      <section className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 sm:p-5 space-y-3">
        <h2 className="text-base font-semibold text-[#F4F4F6]">
          Maiņu ieraksti ({stats.filteredShifts.length})
        </h2>

        {stats.filteredShifts.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#A1A1AA]">
            Izvēlētajā periodā vai meklēšanā nav atrastu maiņu.
          </p>
        ) : (
          <div className="divide-y divide-[#2E2E34]">
            {stats.filteredShifts.map((shift) => {
              const durMs =
                (shift.endTime ? new Date(shift.endTime).getTime() : nowMs) -
                new Date(shift.startTime).getTime();
              return (
                <div
                  key={shift.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-medium text-[#F4F4F6] font-mono tabular-nums">
                      {formatDateTimeShort(shift.startTime)} · {formatDurationHM(durMs)}
                    </div>
                    <div className="text-xs text-[#A1A1AA] font-mono">
                      Vilcējs {shift.truckPlate} · Piekabe {shift.trailerPlate || '—'}
                    </div>
                    {shift.notes && (
                      <p className="text-xs text-[#A1A1AA] truncate">{shift.notes}</p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-base font-bold font-mono tabular-nums text-emerald-400">
                      {shift.distanceDriven !== null
                        ? `${shift.distanceDriven.toLocaleString('lv-LV')} km`
                        : 'Aktīva'}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#71717A]">
                      {shift.startOdometer.toLocaleString('lv-LV')} →{' '}
                      {shift.endOdometer !== null
                        ? shift.endOdometer.toLocaleString('lv-LV')
                        : '—'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Filtered Fuel Logs (only when fuel tracking is enabled) */}
      {fuelTrackingEnabled && stats.filteredFuelLogs.length > 0 && (
        <section className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-4 sm:p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#F4F4F6]">
            Degvielas uzpildes ({stats.filteredFuelLogs.length})
          </h2>
          <div className="divide-y divide-[#2E2E34]">
            {stats.filteredFuelLogs.map((fuel) => (
              <div
                key={fuel.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-medium text-[#F4F4F6] font-mono tabular-nums">
                    {formatDateTimeShort(fuel.dateTime)} · {fuel.truckPlate}
                  </div>
                  <div className="text-xs text-[#A1A1AA]">
                    Odometrs {fuel.odometer.toLocaleString('lv-LV')} km
                    {fuel.notes ? ` · ${fuel.notes}` : ''}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-sm font-bold text-amber-400">{fuel.liters} L</div>
                  {fuel.totalCost !== null && (
                    <div className="text-xs text-[#A1A1AA]">{fuel.totalCost.toFixed(2)} €</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
