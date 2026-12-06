import React from 'react';
import { Check } from 'lucide-react';
import {
  computeRestThresholds,
  type DailyWindowStatus,
  type WeeklyRestStatus,
} from '../utils/euRules';
import {
  formatDateShort,
  formatDateTimeShort,
  formatDurationHM,
  formatTimeHM,
} from '../utils/dateTime';

interface EuRegulationCardsProps {
  daily: DailyWindowStatus;
  weekly: WeeklyRestStatus;
  activeRestStartIso: string | null;
  nowMs: number;
  manualWeeklyTarget: 'auto' | '24' | '45';
  onChangeWeeklyTarget: (target: 'auto' | '24' | '45') => void;
}

export const EuRegulationCards: React.FC<EuRegulationCardsProps> = ({
  daily,
  weekly,
  activeRestStartIso,
  nowMs,
  manualWeeklyTarget,
  onChangeWeeklyTarget,
}) => {
  const workDayClamped = Math.min(6, Math.max(1, weekly.currentWorkDay));
  const workDayProgressPct = Math.min(100, Math.round((workDayClamped / 6) * 100));

  const restThresholds =
    daily.mode === 'resting' && activeRestStartIso
      ? computeRestThresholds(activeRestStartIso, nowMs)
      : [];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* 1. Shift Daily Window OR Interactive Rest Thresholds Window */}
      {daily.mode === 'resting' && activeRestStartIso ? (
        <section
          aria-label="Atpūtas paužu sliekšņi"
          data-testid="rest-thresholds-card"
          className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 className="text-base font-semibold text-[#F4F4F6]">
                Atpūtas paužu beigu laiki
              </h2>
              <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums">
                <span className="text-[#A1A1AA] whitespace-nowrap">
                  9h atpūtas: {daily.reducedDailyRestsUsed}/3
                </span>
                <span className="text-[#3A3A42]" aria-hidden="true">
                  ·
                </span>
                <span
                  data-testid="extended-10h-counter"
                  className={`whitespace-nowrap ${
                    weekly.extended10hDaysUsed >= 2
                      ? 'text-orange-400 font-semibold'
                      : 'text-[#A1A1AA]'
                  }`}
                >
                  10h dienas: {weekly.extended10hDaysUsed}/2
                </span>
              </div>
            </div>
            <p className="text-xs text-[#A1A1AA]">
              Precīzi 9h, 11h, 24h un 45h atpūtas sliekšņi no sākuma laika
            </p>
          </div>

          <div className="space-y-3">
            {restThresholds.map((item) => {
              const barColor = item.reached
                ? 'bg-emerald-500'
                : item.hours >= 24
                ? 'bg-sky-400'
                : 'bg-amber-500';

              return (
                <div
                  key={item.hours}
                  className="rounded-xl bg-[#242428] px-3.5 py-3 space-y-2"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0 flex items-baseline gap-2">
                      <span className="text-sm font-bold font-mono tabular-nums text-[#F4F4F6] whitespace-nowrap shrink-0">
                        {item.hours} h
                      </span>
                      <span className="text-xs text-[#A1A1AA] truncate">
                        {item.label}
                      </span>
                    </div>

                    {item.reached ? (
                      <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                        Sasniegts
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    ) : (
                      <span className="text-xs font-mono tabular-nums text-[#A1A1AA] whitespace-nowrap shrink-0">
                        Atlicis {formatDurationHM(item.remainingMs)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-[#A1A1AA] font-mono tabular-nums">
                    <span>
                      Beigas{' '}
                      <span className="text-[#F4F4F6]">
                        {formatTimeHM(item.endTimeIso)}
                      </span>{' '}
                      · {formatDateShort(item.endTimeIso)}
                    </span>
                    <span>{item.progressPct}%</span>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[#1C1C1C] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${item.progressPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <section
          aria-label="Ikdienas darba logs"
          className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 className="text-base font-semibold text-[#F4F4F6]">
                Ikdienas darba logs
              </h2>
              <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums">
                <span className="text-[#A1A1AA] whitespace-nowrap">
                  9h atpūtas: {daily.reducedDailyRestsUsed}/3
                </span>
                <span className="text-[#3A3A42]" aria-hidden="true">
                  ·
                </span>
                <span
                  data-testid="extended-10h-counter"
                  className={`whitespace-nowrap ${
                    weekly.extended10hDaysUsed >= 2
                      ? 'text-orange-400 font-semibold'
                      : 'text-[#A1A1AA]'
                  }`}
                >
                  10h dienas: {weekly.extended10hDaysUsed}/2
                </span>
              </div>
            </div>
            <p className="text-xs text-[#A1A1AA]">
              ES 561/2006 dienas darba laika un atpūtas orientieris
            </p>
          </div>

          {daily.mode === 'working' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl bg-[#242428] p-3.5">
                  <div className="text-xs text-[#A1A1AA]">13h standarta logs</div>
                  <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#F4F4F6]">
                    līdz {daily.standardEnd13h ? formatTimeHM(daily.standardEnd13h) : '--:--'}
                  </div>
                  <div
                    className={`mt-1 text-xs font-mono tabular-nums ${
                      daily.isPast13h ? 'text-amber-400' : 'text-[#A1A1AA]'
                    }`}
                  >
                    {daily.remainingTo13hMs !== null
                      ? daily.remainingTo13hMs >= 0
                        ? `Vēl ${formatDurationHM(daily.remainingTo13hMs)}`
                        : `Pārsniegts par ${formatDurationHM(Math.abs(daily.remainingTo13hMs))}`
                      : '—'}
                  </div>
                </div>

                <div className="rounded-xl bg-[#242428] p-3.5">
                  <div className="text-xs text-[#A1A1AA]">15h pagarinātā diena</div>
                  <div
                    className={`mt-1 text-xl font-bold font-mono tabular-nums ${
                      daily.canUse15hWindow ? 'text-[#F4F4F6]' : 'text-[#71717A] line-through'
                    }`}
                  >
                    līdz {daily.extendedEnd15h ? formatTimeHM(daily.extendedEnd15h) : '--:--'}
                  </div>
                  <div
                    className={`mt-1 text-xs font-mono tabular-nums ${
                      daily.isPast15h
                        ? 'text-red-400'
                        : daily.canUse15hWindow
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {daily.canUse15hWindow
                      ? daily.remainingTo15hMs !== null
                        ? daily.remainingTo15hMs >= 0
                          ? `Pieejama (${daily.reducedDailyRestsRemaining} palikušas)`
                          : 'Pārsniegts 15h logs'
                        : 'Pieejama'
                      : 'Nav pieejama (3/3 izmantotas)'}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#2E2E34] flex items-center justify-between gap-2 text-sm">
                <span className="text-[#A1A1AA]">Nākamā ikdienas atpūta</span>
                <span className="font-semibold text-[#F4F4F6] font-mono tabular-nums">
                  {daily.canUse15hWindow
                    ? daily.isPast13h
                      ? '9h (saīsinātā, obligāti)'
                      : '11h (vai 9h saīsinātā)'
                    : '11h (pilnā obligāti)'}
                </span>
              </div>
            </div>
          ) : (
            <div className="py-4 text-sm text-[#A1A1AA]">
              Sāc maiņu, lai redzētu 13h / 15h darba logu un nākamās atpūtas laiku.
            </div>
          )}
        </section>
      )}

      {/* 2. Darba nedēļa un Iknedēļas atpūta */}
      <section
        aria-label="Darba nedēļa un iknedēļas atpūta"
        className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-5 flex flex-col justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F4F4F6]">
              Darba nedēļa un iknedēļas atpūta
            </h2>
            <span
              className={`text-xs font-mono font-semibold tabular-nums ${
                weekly.isOverdue ? 'text-red-400' : 'text-amber-400'
              }`}
            >
              {weekly.currentWorkDay}. diena / 6
            </span>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            {weekly.remainingUntilWeeklyRestMs !== null
              ? weekly.isOverdue
                ? `6×24h limits pārsniegts par ${formatDurationHM(
                    Math.abs(weekly.remainingUntilWeeklyRestMs)
                  )}`
                : `Līdz iknedēļas atpūtai atlicis: ${formatDurationHM(
                    weekly.remainingUntilWeeklyRestMs
                  )}`
              : 'Nav uzsākts darba nedēļas cikls'}
          </p>
        </div>

        {/* 6-day visual step bar */}
        <div className="space-y-2">
          <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4, 5, 6].map((day) => {
              const filled = day <= weekly.currentWorkDay;
              const isCurrent = day === workDayClamped;
              return (
                <div
                  key={day}
                  className={`h-2 rounded-sm ${
                    weekly.isOverdue
                      ? 'bg-red-500'
                      : isCurrent
                      ? 'bg-amber-500'
                      : filled
                      ? 'bg-[#A1A1AA]'
                      : 'bg-[#2E2E34]'
                  }`}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>
              Termiņš:{' '}
              <strong className="font-mono tabular-nums text-[#F4F4F6]">
                {weekly.weeklyRestDeadlineIso
                  ? formatDateTimeShort(weekly.weeklyRestDeadlineIso)
                  : '—'}
              </strong>
            </span>
            <span className="font-mono tabular-nums">{workDayProgressPct}%</span>
          </div>

          {/* Weekly EU limits summary: 9h reduced rests & 10h extended driving days */}
          <div
            data-testid="weekly-limits-row"
            className="grid grid-cols-2 gap-2 pt-1.5"
          >
            <div className="rounded-xl bg-[#242428] border border-[#2E2E34] px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="text-[#A1A1AA] truncate">9h atpūtas</span>
              <span
                className={`font-mono tabular-nums font-semibold whitespace-nowrap ${
                  daily.reducedDailyRestsUsed >= 3
                    ? 'text-orange-400'
                    : 'text-[#F4F4F6]'
                }`}
              >
                {daily.reducedDailyRestsUsed}/3
              </span>
            </div>
            <div
              data-testid="weekly-10h-capsule"
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                weekly.extended10hDaysUsed >= 2
                  ? 'bg-orange-500/10 border-orange-500/40'
                  : 'bg-[#242428] border-[#2E2E34]'
              }`}
            >
              <span
                className={`truncate ${
                  weekly.extended10hDaysUsed >= 2
                    ? 'text-orange-300'
                    : 'text-[#A1A1AA]'
                }`}
              >
                10h dienas
              </span>
              <span
                className={`font-mono tabular-nums font-semibold whitespace-nowrap ${
                  weekly.extended10hDaysUsed >= 2
                    ? 'text-orange-400'
                    : 'text-[#F4F4F6]'
                }`}
              >
                {weekly.extended10hDaysUsed}/2
              </span>
            </div>
          </div>
        </div>

        {/* Target weekly rest switcher (24h / 45h) */}
        <div className="pt-3 border-t border-[#2E2E34] space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm text-[#A1A1AA]">
              Nākamā atpūta:{' '}
              <strong className="text-[#F4F4F6] font-mono tabular-nums">
                {weekly.effectiveTargetHours}h
              </strong>
              {weekly.isMandatory45h && (
                <span className="ml-1.5 text-xs text-amber-400">
                  (ieteicama 45h)
                </span>
              )}
            </div>

            <div
              className="inline-flex items-center rounded-xl bg-[#242428] p-1 border border-[#2E2E34]"
              role="group"
              aria-label="Iknedēļas atpūtas izvēle"
            >
              <button
                type="button"
                onClick={() =>
                  onChangeWeeklyTarget(manualWeeklyTarget === '24' ? 'auto' : '24')
                }
                aria-pressed={weekly.effectiveTargetHours === 24}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold font-mono tabular-nums transition-colors whitespace-nowrap ${
                  weekly.effectiveTargetHours === 24
                    ? 'bg-amber-500 text-[#151419]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F6]'
                }`}
              >
                24h
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeWeeklyTarget(manualWeeklyTarget === '45' ? 'auto' : '45')
                }
                aria-pressed={weekly.effectiveTargetHours === 45}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold font-mono tabular-nums transition-colors whitespace-nowrap ${
                  weekly.effectiveTargetHours === 45
                    ? 'bg-amber-500 text-[#151419]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F6]'
                }`}
              >
                45h
              </button>
            </div>
          </div>

          <p
            className={`text-xs leading-relaxed ${
              weekly.hasWarningOverride ? 'text-amber-400 font-medium' : 'text-[#A1A1AA]'
            }`}
          >
            {weekly.recommendationNote}
          </p>
        </div>
      </section>
    </div>
  );
};
