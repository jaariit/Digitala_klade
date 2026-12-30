import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import {
  computeRestThresholds,
  type DailyWindowStatus,
  type ReducedDailyRestEvent,
  type WeeklyRestStatus,
} from '../utils/euRules';
import {
  formatDateShort,
  formatDateTimeWithWeekday,
  formatDurationHM,
  formatTimeHM,
  getWorkWeekWeekdayLabels,
} from '../utils/dateTime';

interface EuRegulationCardsProps {
  daily: DailyWindowStatus;
  weekly: WeeklyRestStatus;
  activeRestStartIso: string | null;
  nowMs: number;
  manualWeeklyTarget: 'auto' | '24' | '45';
  onChangeWeeklyTarget: (target: 'auto' | '24' | '45') => void;
  onJumpToCalendarDate?: (dateKey: string) => void;
}

const Reduced9hBreakdownList: React.FC<{
  events: ReducedDailyRestEvent[];
  onSelectDate?: (dateKey: string) => void;
  testId?: string;
}> = ({ events, onSelectDate, testId = 'reduced-9h-breakdown' }) => (
  <div
    data-testid={testId}
    className="rounded-xl bg-[#242428] border border-violet-500/30 px-3.5 py-2.5 space-y-1.5"
  >
    <div className="text-[11px] font-medium text-violet-300">
      Saīsinātās 9h atpūtas šajā darba nedēļā (ES 561/2006):
    </div>
    {events.length === 0 ? (
      <div className="text-xs text-[#A1A1AA]">
        Šajā darba nedēļā vēl nav izmantota neviena 9h atpūta vai &gt;13h maiņa.
      </div>
    ) : (
      <ul className="space-y-1">
        {events.map((ev) => (
          <li key={ev.id} className="text-xs flex items-center justify-between gap-2">
            {onSelectDate ? (
              <button
                type="button"
                onClick={() => onSelectDate(ev.dateKey)}
                className="w-full text-left flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-[#2E2E34]/70 transition-colors"
              >
                <span className="font-mono tabular-nums text-[#F4F4F6]">
                  {ev.summaryText}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[10px] font-mono font-semibold leading-none shrink-0">
                  {ev.isShiftOver13h ? '15h / 9h' : '9h'}
                </span>
              </button>
            ) : (
              <div className="w-full flex items-center justify-between gap-2 py-0.5">
                <span className="font-mono tabular-nums text-[#F4F4F6]">
                  {ev.summaryText}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[10px] font-mono font-semibold leading-none shrink-0">
                  {ev.isShiftOver13h ? '15h / 9h' : '9h'}
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
    )}
  </div>
);

export const EuRegulationCards: React.FC<EuRegulationCardsProps> = ({
  daily,
  weekly,
  activeRestStartIso,
  nowMs,
  manualWeeklyTarget,
  onChangeWeeklyTarget,
  onJumpToCalendarDate,
}) => {
  const [show9hDetails, setShow9hDetails] = useState(false);
  const [showWeekly9hDetails, setShowWeekly9hDetails] = useState(false);

  const workDayClamped = Math.min(6, Math.max(1, weekly.currentWorkDay));
  const workDayProgressPct = Math.min(100, Math.round((workDayClamped / 6) * 100));
  const workWeekWeekdays = getWorkWeekWeekdayLabels(weekly.workWeekStartIso);

  const restThresholds =
    daily.mode === 'resting' && activeRestStartIso
      ? computeRestThresholds(activeRestStartIso, nowMs)
      : [];

  const is9hExhausted = daily.reducedDailyRestsUsed >= 3;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* 1. Shift Daily Window OR Interactive Rest Thresholds Window */}
      {daily.mode === 'resting' && activeRestStartIso ? (
        <section
          aria-label="Atpūtas paužu sliekšņi"
          data-testid="rest-thresholds-card"
          className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <h2 className="text-base font-semibold text-[#F4F4F6]">
                Atpūtas paužu beigu laiki
              </h2>
              <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                <button
                  type="button"
                  data-testid="reduced-9h-trigger"
                  onClick={() => setShow9hDetails((v) => !v)}
                  aria-expanded={show9hDetails}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 border transition-colors whitespace-nowrap ${
                    show9hDetails
                      ? 'bg-violet-500/15 border-violet-500/40 text-violet-300'
                      : is9hExhausted
                      ? 'bg-orange-500/10 border-orange-500/40 text-orange-400 font-semibold'
                      : daily.reducedDailyRestsUsed > 0
                      ? 'bg-[#242428] border-[#2E2E34] hover:border-violet-500/50 text-violet-300'
                      : 'bg-[#242428] border-[#2E2E34] hover:border-[#3A3A42] text-[#A1A1AA]'
                  }`}
                >
                  <span>9h atpūtas: {daily.reducedDailyRestsUsed}/3</span>
                  {show9hDetails ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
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
            {show9hDetails && (
              <Reduced9hBreakdownList
                events={daily.reducedDailyRestEvents}
                onSelectDate={onJumpToCalendarDate}
              />
            )}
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
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <h2 className="text-base font-semibold text-[#F4F4F6]">
                Ikdienas darba logs
              </h2>
              <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                <button
                  type="button"
                  data-testid="reduced-9h-trigger"
                  onClick={() => setShow9hDetails((v) => !v)}
                  aria-expanded={show9hDetails}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 border transition-colors whitespace-nowrap ${
                    show9hDetails
                      ? 'bg-violet-500/15 border-violet-500/40 text-violet-300'
                      : is9hExhausted
                      ? 'bg-orange-500/10 border-orange-500/40 text-orange-400 font-semibold'
                      : daily.reducedDailyRestsUsed > 0
                      ? 'bg-[#242428] border-[#2E2E34] hover:border-violet-500/50 text-violet-300'
                      : 'bg-[#242428] border-[#2E2E34] hover:border-[#3A3A42] text-[#A1A1AA]'
                  }`}
                >
                  <span>9h atpūtas: {daily.reducedDailyRestsUsed}/3</span>
                  {show9hDetails ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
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
            {show9hDetails && (
              <Reduced9hBreakdownList
                events={daily.reducedDailyRestEvents}
                onSelectDate={onJumpToCalendarDate}
              />
            )}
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
        <div className="space-y-2.5">
          <div
            data-testid="work-week-progress"
            className="grid grid-cols-6 gap-1.5"
          >
            {[1, 2, 3, 4, 5, 6].map((day) => {
              const filled = day <= weekly.currentWorkDay;
              const isCurrent = day === workDayClamped;
              const weekdayLabel = workWeekWeekdays ? workWeekWeekdays[day - 1] : null;
              return (
                <div key={day} className="flex flex-col items-center gap-1.5">
                  <div
                    aria-hidden="true"
                    className={`h-2 w-full rounded-sm ${
                      weekly.isOverdue
                        ? 'bg-red-500'
                        : isCurrent
                        ? 'bg-amber-500'
                        : filled
                        ? 'bg-[#A1A1AA]'
                        : 'bg-[#2E2E34]'
                    }`}
                  />
                  {weekdayLabel && (
                    <span
                      data-testid={`work-week-day-label-${day}`}
                      data-state={
                        weekly.isOverdue
                          ? 'overdue'
                          : isCurrent
                          ? 'current'
                          : filled
                          ? 'completed'
                          : 'upcoming'
                      }
                      className={`text-[11px] sm:text-xs leading-none tracking-tight select-none ${
                        weekly.isOverdue
                          ? 'text-red-400 font-semibold'
                          : isCurrent
                          ? 'text-amber-500 font-semibold'
                          : filled
                          ? 'text-[#E4E4E8] font-medium'
                          : 'text-[#6E6E78] font-normal'
                      }`}
                    >
                      {weekdayLabel}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#A1A1AA]">
            <span className="min-w-0">
              Termiņš:{' '}
              <strong
                data-testid="weekly-deadline-value"
                className="font-mono tabular-nums text-[#F4F4F6]"
              >
                {weekly.weeklyRestDeadlineIso
                  ? formatDateTimeWithWeekday(weekly.weeklyRestDeadlineIso)
                  : '—'}
              </strong>
            </span>
            <span className="font-mono tabular-nums shrink-0 whitespace-nowrap">
              {workDayProgressPct}%
            </span>
          </div>

          {/* Weekly EU limits summary: 9h reduced rests & 10h extended driving days */}
          <div
            data-testid="weekly-limits-row"
            className="grid grid-cols-2 gap-2 pt-1.5"
          >
            <button
              type="button"
              data-testid="weekly-9h-capsule"
              onClick={() => setShowWeekly9hDetails((v) => !v)}
              aria-expanded={showWeekly9hDetails}
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                showWeekly9hDetails
                  ? 'bg-violet-500/15 border-violet-500/40'
                  : is9hExhausted
                  ? 'bg-orange-500/10 border-orange-500/40'
                  : 'bg-[#242428] border-[#2E2E34] hover:border-violet-500/50'
              }`}
            >
              <span
                className={`truncate ${
                  showWeekly9hDetails
                    ? 'text-violet-300'
                    : is9hExhausted
                    ? 'text-orange-300'
                    : 'text-[#A1A1AA]'
                }`}
              >
                9h atpūtas
              </span>
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    is9hExhausted
                      ? 'text-orange-400'
                      : daily.reducedDailyRestsUsed > 0
                      ? 'text-violet-300'
                      : 'text-[#F4F4F6]'
                  }`}
                >
                  {daily.reducedDailyRestsUsed}/3
                </span>
                {showWeekly9hDetails ? (
                  <ChevronUp className="w-3.5 h-3.5 text-violet-300" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[#71717A]" />
                )}
              </span>
            </button>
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

          {showWeekly9hDetails && (
            <Reduced9hBreakdownList
              events={daily.reducedDailyRestEvents}
              onSelectDate={onJumpToCalendarDate}
              testId="weekly-9h-breakdown"
            />
          )}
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
