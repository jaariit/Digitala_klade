import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Fuel,
  Gauge,
  Play,
  Ship,
  Square,
} from 'lucide-react';
import type { RestPeriod, Shift } from '../types/models';
import {
  EXTENDED_10H_LIMIT_WARNING,
  FERRY_EU_RULE_HINT,
  REST_TYPE_LABELS,
} from '../types/models';
import {
  formatDateShort,
  formatDateTimeShort,
  formatDurationHMS,
  formatTimeHM,
} from '../utils/dateTime';
import {
  classifyRestTypeByDuration,
  type DailyWindowStatus,
} from '../utils/euRules';

interface ActiveTimerCardProps {
  activeShift: Shift | null;
  activeRest: RestPeriod | null;
  dailyStatus: DailyWindowStatus;
  lastFull45hRestEndIso: string | null;
  extended10hDaysUsed: number;
  nowMs: number;
  defaultTruck: string;
  defaultTrailer: string;
  fuelTrackingEnabled: boolean;
  onOpenStartShift: () => void;
  onOpenEndShift: () => void;
  onOpenEditActiveTime: () => void;
  onOpenAddFuel: () => void;
  onToggleFerryRest: (restId: string, isFerry: boolean) => void;
  onToggleExtended10h: (shiftId: string, isExtended10h: boolean) => boolean;
}

export const ActiveTimerCard: React.FC<ActiveTimerCardProps> = ({
  activeShift,
  activeRest,
  dailyStatus,
  lastFull45hRestEndIso,
  extended10hDaysUsed,
  nowMs,
  defaultTruck,
  defaultTrailer,
  fuelTrackingEnabled,
  onOpenStartShift,
  onOpenEndShift,
  onOpenEditActiveTime,
  onOpenAddFuel,
  onToggleFerryRest,
  onToggleExtended10h,
}) => {
  const [preferExtended15h, setPreferExtended15h] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [limitWarningVisible, setLimitWarningVisible] = useState(false);

  const isWorking = Boolean(activeShift);
  const startIso = activeShift?.startTime ?? activeRest?.startTime ?? null;
  const elapsedMs = startIso ? Math.max(0, nowMs - new Date(startIso).getTime()) : 0;

  // Automatically classify active rest by its elapsed duration (<24h daily, 24-44h59m weekly_24, 45h+ weekly_45)
  const autoRestType = activeRest ? classifyRestTypeByDuration(elapsedMs) : 'daily';

  const statusTitle = isWorking
    ? 'Darbā / Maiņa'
    : activeRest
    ? REST_TYPE_LABELS[autoRestType]
    : 'Nav aktīvas maiņas';

  // Shift countdown bar calculations (13h standard or 15h extended if available)
  const use15h =
    dailyStatus.canUse15hWindow && (preferExtended15h || dailyStatus.isPast13h);
  const targetWindowHours = use15h ? 15 : 13;
  const targetWindowMs = targetWindowHours * 3600_000;
  const remainingShiftMs = targetWindowMs - elapsedMs;
  const shiftProgressPct = Math.min(100, Math.max(0, (elapsedMs / targetWindowMs) * 100));

  const shiftBarColor =
    remainingShiftMs <= 30 * 60_000
      ? 'bg-red-500'
      : remainingShiftMs <= 2 * 3600_000
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const shiftTextColor =
    remainingShiftMs <= 30 * 60_000
      ? 'text-red-400'
      : remainingShiftMs <= 2 * 3600_000
      ? 'text-amber-400'
      : 'text-[#A1A1AA]';

  const canToggleFerry = !isWorking && Boolean(activeRest);
  const canToggle10h = isWorking && Boolean(activeShift);
  const isActiveShift10h = Boolean(activeShift?.isExtended10h);

  return (
    <section
      aria-label="Aktīvais taimeris"
      className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-5 sm:p-6 pb-3.5 sm:pb-4 space-y-5"
    >
      {/* Top section: Big clickable timer on top + clean status/info block underneath */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2.5 min-w-0">
          {startIso ? (
            <button
              type="button"
              onClick={onOpenEditActiveTime}
              aria-label={
                isWorking
                  ? 'Rediģēt aktīvo maiņu'
                  : 'Rediģēt aktīvo atpūtu'
              }
              title={
                isWorking
                  ? 'Uzspied, lai rediģētu aktīvo maiņu'
                  : 'Uzspied, lai rediģētu aktīvo atpūtu'
              }
              className="block text-left rounded-xl -mx-1.5 px-1.5 py-0.5 hover:bg-[#242428] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70 transition-colors cursor-pointer"
            >
              <span
                data-testid="active-timer-clock"
                className="block text-5xl sm:text-6xl font-bold font-mono tabular-nums tracking-tight text-[#F4F4F6]"
              >
                {formatDurationHMS(elapsedMs)}
              </span>
            </button>
          ) : (
            <div
              data-testid="active-timer-clock"
              className="text-5xl sm:text-6xl font-bold font-mono tabular-nums tracking-tight text-[#F4F4F6]"
            >
              {formatDurationHMS(0)}
            </div>
          )}

          {/* Status & Start Time (orange HH:MM, neutral date) + Vehicle info */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
              <span
                className={`font-semibold ${
                  isWorking ? 'text-emerald-400' : 'text-sky-400'
                }`}
              >
                {statusTitle}
              </span>
              {startIso && (
                <>
                  <span className="text-[#71717A]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#A1A1AA] font-normal">
                    Sākums {formatDateShort(startIso)}{' '}
                    <span
                      data-testid="active-start-time"
                      className="text-orange-400 font-normal font-mono tabular-nums"
                    >
                      {formatTimeHM(startIso)}
                    </span>
                  </span>
                </>
              )}
            </div>

            <div className="text-xs text-[#A1A1AA] flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                Vilcējs:{' '}
                <strong className="text-[#F4F4F6] font-mono">
                  {activeShift?.truckPlate || defaultTruck || '—'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Piekabe:{' '}
                <strong className="text-[#F4F4F6] font-mono">
                  {activeShift?.trailerPlate || defaultTrailer || '—'}
                </strong>
              </span>
              {activeShift && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Odometrs:{' '}
                    <strong className="text-[#F4F4F6] font-mono tabular-nums">
                      {activeShift.startOdometer.toLocaleString('lv-LV')} km
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Primary CTA */}
        <div className="w-full sm:w-auto shrink-0 flex flex-col gap-2">
          {isWorking ? (
            <button
              type="button"
              onClick={onOpenEndShift}
              className="w-full sm:w-auto min-h-[54px] px-7 rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.99] text-white font-semibold text-base inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap"
            >
              <Square className="w-5 h-5 fill-current" />
              Beigt maiņu
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenStartShift}
              className="w-full sm:w-auto min-h-[54px] px-7 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-[#151419] font-semibold text-base inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap"
            >
              <Play className="w-5 h-5 fill-current" />
              Sākt maiņu
            </button>
          )}
        </div>
      </div>

      {/* Compact Shift Countdown Progress Bar (only when shift is active) */}
      {isWorking && (
        <div
          data-testid="shift-countdown-bar"
          className="pt-3.5 border-t border-[#2E2E34] space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`font-mono tabular-nums ${shiftTextColor}`}>
              {remainingShiftMs >= 0
                ? `Atlicis ${formatDurationHMS(remainingShiftMs)} līdz ${targetWindowHours}h loga beigām`
                : `Pārsniegts ${targetWindowHours}h logs par ${formatDurationHMS(
                    Math.abs(remainingShiftMs)
                  )}`}
            </span>

            {dailyStatus.canUse15hWindow && (
              <div
                className="inline-flex items-center rounded-lg bg-[#242428] p-0.5 border border-[#2E2E34]"
                role="group"
                aria-label="Maiņas loga ilgums"
              >
                <button
                  type="button"
                  onClick={() => setPreferExtended15h(false)}
                  aria-pressed={!use15h}
                  className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-mono font-medium transition-colors ${
                    !use15h
                      ? 'bg-[#2E2E34] text-[#F4F4F6]'
                      : 'text-[#71717A] hover:text-[#A1A1AA]'
                  }`}
                >
                  13h
                </button>
                <button
                  type="button"
                  onClick={() => setPreferExtended15h(true)}
                  aria-pressed={use15h}
                  className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-mono font-medium transition-colors ${
                    use15h
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'text-[#71717A] hover:text-[#A1A1AA]'
                  }`}
                >
                  15h
                </button>
              </div>
            )}
          </div>

          <div className="h-1.5 w-full rounded-full bg-[#242428] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${shiftBarColor}`}
              style={{ width: `${shiftProgressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Optional Fuel Button (strictly hidden unless enabled in Settings) */}
      {fuelTrackingEnabled && (
        <div className="pt-3.5 border-t border-[#2E2E34]">
          <button
            type="button"
            onClick={onOpenAddFuel}
            className="w-full sm:w-auto min-h-[46px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:bg-[#2A2A30] text-sm font-medium text-[#F4F4F6] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Fuel className="w-4 h-4 text-[#A1A1AA] shrink-0" />
            Reģistrēt degvielu
          </button>
        </div>
      )}

      {!startIso && (
        <p className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          Nospied &ldquo;Sākt maiņu&rdquo;, lai sāktu darba laika un GPS uzskaiti.
        </p>
      )}

      {/* Expanded Compact Panel (collapsed by default) */}
      {detailsOpen && (
        <div
          id="timer-extra-panel"
          data-testid="timer-extra-panel"
          className="pt-3.5 border-t border-[#2E2E34] space-y-3"
        >
          {/* 1. Ferry / Train Rest Mode */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <Ship
                  className={`w-4 h-4 shrink-0 ${
                    canToggleFerry && activeRest?.isFerry
                      ? 'text-sky-400'
                      : 'text-[#A1A1AA]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4F4F6]">
                    Atpūta uz prāmja / vilciena
                  </div>
                  {!canToggleFerry && (
                    <div className="text-[11px] text-[#71717A]">
                      Pieejams atpūtas laikā
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                disabled={!canToggleFerry}
                aria-checked={Boolean(canToggleFerry && activeRest?.isFerry)}
                aria-label="Atpūta uz prāmja / vilciena"
                onClick={() => {
                  if (activeRest) {
                    onToggleFerryRest(activeRest.id, !activeRest.isFerry);
                  }
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  !canToggleFerry
                    ? 'opacity-40 cursor-not-allowed bg-[#151419] border-[#2E2E34]'
                    : activeRest?.isFerry
                    ? 'bg-sky-500 border-sky-400'
                    : 'bg-[#151419] border-[#2E2E34]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-[#F4F4F6] transition-transform ${
                    canToggleFerry && activeRest?.isFerry
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            {canToggleFerry && activeRest?.isFerry && (
              <p
                data-testid="ferry-eu-rule-hint"
                className="text-xs text-sky-300 leading-relaxed rounded-xl bg-sky-500/10 border border-sky-500/25 px-3.5 py-2.5"
              >
                {FERRY_EU_RULE_HINT}
              </p>
            )}
          </div>

          {/* 2. 10h Extended Driving Day Toggle */}
          <div className="pt-3 border-t border-[#2E2E34] space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <Gauge
                  className={`w-4 h-4 shrink-0 ${
                    canToggle10h && isActiveShift10h
                      ? 'text-orange-400'
                      : 'text-[#A1A1AA]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[#F4F4F6]">
                      10h braukšanas diena
                    </span>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        extended10hDaysUsed >= 2
                          ? 'text-orange-400 font-semibold'
                          : 'text-[#71717A]'
                      }`}
                    >
                      ({extended10hDaysUsed}/2)
                    </span>
                  </div>
                  <div className="text-[11px] text-[#71717A]">
                    {canToggle10h
                      ? 'Pagarinātā diena — atļauta līdz 2x nedēļā'
                      : 'Pagarinātā diena — atļauta līdz 2x nedēļā (aktīvās maiņas laikā)'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                data-testid="extended-10h-toggle"
                disabled={!canToggle10h}
                aria-checked={Boolean(canToggle10h && isActiveShift10h)}
                aria-label="10h braukšanas diena"
                onClick={() => {
                  if (!activeShift) return;
                  const nextVal = !isActiveShift10h;
                  const applied = onToggleExtended10h(activeShift.id, nextVal);
                  setLimitWarningVisible(!applied && nextVal);
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  !canToggle10h
                    ? 'opacity-40 cursor-not-allowed bg-[#151419] border-[#2E2E34]'
                    : isActiveShift10h
                    ? 'bg-orange-500 border-orange-400'
                    : 'bg-[#151419] border-[#2E2E34]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-[#F4F4F6] transition-transform ${
                    canToggle10h && isActiveShift10h
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {limitWarningVisible && canToggle10h && !isActiveShift10h && (
              <div
                role="alert"
                data-testid="extended-10h-limit-warning"
                className="flex items-start gap-2 text-xs text-orange-300 leading-relaxed rounded-xl bg-orange-500/10 border border-orange-500/30 px-3.5 py-2.5"
              >
                <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                <span>{EXTENDED_10H_LIMIT_WARNING}</span>
              </div>
            )}
          </div>

          {/* 3. Last Full 45h Weekly Rest */}
          <div
            data-testid="last-full-45h-row"
            className="rounded-xl bg-[#242428] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
          >
            <span className="text-[#A1A1AA]">Pēdējā pilnā 45h atpūta</span>
            <span className="font-mono tabular-nums text-[#F4F4F6] font-medium whitespace-nowrap">
              {lastFull45hRestEndIso
                ? formatDateTimeShort(lastFull45hRestEndIso)
                : 'Nav reģistrēta'}
            </span>
          </div>
        </div>
      )}

      {/* Minimalist Collapsible "Brick" Trigger (icon-only wide pill, zero text) */}
      <div className="pt-0.5 flex justify-center">
        <button
          type="button"
          onClick={() => setDetailsOpen((open) => !open)}
          aria-expanded={detailsOpen}
          aria-controls="timer-extra-panel"
          aria-label={
            detailsOpen
              ? 'Sakļaut papildu informāciju'
              : 'Izvērst papildu informāciju'
          }
          data-testid="timer-collapse-brick"
          className="w-24 h-7 rounded-full bg-[#242428] border border-[#2E2E34] hover:bg-[#2A2A30] hover:border-[#3A3A42] text-[#A1A1AA] hover:text-[#F4F4F6] inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
        >
          {detailsOpen ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </section>
  );
};
