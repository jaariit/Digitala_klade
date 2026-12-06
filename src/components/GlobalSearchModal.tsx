import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronRight,
  Clock,
  MapPin,
  Moon,
  Search,
  Truck,
  X,
} from 'lucide-react';
import type { AppDataState, GpsMark } from '../types/models';
import { GPS_CATEGORY_LABELS, REST_TYPE_LABELS } from '../types/models';
import {
  formatCoords,
  formatDateShort,
  formatDateTimeShort,
  formatDurationHM,
  formatTimeHM,
  toLocalDateKey,
} from '../utils/dateTime';
import { runGlobalSearch } from '../utils/globalSearch';
import { Modal } from './Modal';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: AppDataState;
  nowMs: number;
  onJumpToCalendarDate: (dateKey: string) => void;
  onJumpToGpsMark: (mark: GpsMark) => void;
  onJumpToTrailers: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  data,
  nowMs,
  onJumpToCalendarDate,
  onJumpToGpsMark,
  onJumpToTrailers,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  const results = useMemo(
    () => runGlobalSearch(data, query, nowMs),
    [data, query, nowMs]
  );

  const activeTrailerPlate = useMemo(() => {
    return (
      data.trailers.find((t) => t.endDate === null)?.plate ||
      data.trailers[0]?.plate ||
      data.settings.defaultTrailerPlate ||
      ''
    );
  }, [data.trailers, data.settings.defaultTrailerPlate]);

  const quickExamples = useMemo(() => {
    const items: Array<{ label: string; value: string }> = [];
    if (activeTrailerPlate) {
      items.push({ label: activeTrailerPlate, value: activeTrailerPlate });
    }
    items.push(
      { label: '>400', value: '>400' },
      { label: '24h', value: '24h' },
      { label: 'pauze', value: 'pauze' }
    );
    return items;
  }, [activeTrailerPlate]);

  const hasQuery = query.trim().length > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Meklēt visu"
      subtitle="Maiņas, GPS atzīmes, puspiekabes un atpūtas — arī bez garumzīmēm"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Search Input */}
        <div className="relative">
          <Search
            className="w-4 h-4 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Datums (05.12), piekabe, >700, odometrs, pauze, 45h..."
            aria-label="Meklēt visā lietotnē"
            className="w-full min-h-[48px] pl-10 pr-11 rounded-xl bg-[#242428] border border-[#2E2E34] text-sm text-[#F4F4F6] placeholder-[#71717A] focus:outline-none focus:border-amber-500"
          />
          {hasQuery && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Notīrīt meklēšanu"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-[#2E2E34]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Initial Guidance & Quick Example Triggers */}
        {!hasQuery && (
          <div className="space-y-3 py-2">
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Meklē reāllaikā pēc datuma (<span className="font-mono text-[#F4F4F6]">05.12</span>,{' '}
              <span className="text-[#F4F4F6]">decembris</span>), vilcēja vai piekabes numura,
              nobraukuma (<span className="font-mono text-[#F4F4F6]">&gt;400</span>), odometra,
              GPS piezīmes vai atpūtas veida (<span className="font-mono text-[#F4F4F6]">24h</span>,{' '}
              <span className="font-mono text-[#F4F4F6]">45h</span>).
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#71717A]">Piemēri:</span>
              {quickExamples.map((ex) => (
                <button
                  key={ex.value}
                  type="button"
                  onClick={() => setQuery(ex.value)}
                  className="min-h-[36px] px-3 rounded-lg bg-[#242428] border border-[#2E2E34] hover:border-amber-500 text-xs font-mono text-[#F4F4F6] transition-colors"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Results Summary Bar */}
        {hasQuery && (
          <div
            data-testid="global-search-summary"
            className="rounded-xl bg-[#242428] border border-[#2E2E34] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <span className="text-[#A1A1AA]">
              Atrasti:{' '}
              <strong className="text-[#F4F4F6] font-mono tabular-nums">
                {results.totalCount}
              </strong>{' '}
              ieraksti
            </span>
            {results.shifts.length > 0 && (
              <span className="font-mono tabular-nums text-emerald-400 font-semibold">
                {results.shifts.length} maiņas · Kopā{' '}
                {results.totalShiftKm.toLocaleString('lv-LV')} km
              </span>
            )}
          </div>
        )}

        {/* Empty Results State */}
        {hasQuery && results.totalCount === 0 && (
          <div className="py-8 text-center space-y-1.5">
            <p className="text-sm font-medium text-[#F4F4F6]">
              Nekas netika atrasts vaicājumam &ldquo;{query.trim()}&rdquo;
            </p>
            <p className="text-xs text-[#A1A1AA]">
              Pamēģini meklēt pēc piekabes numura, datuma, nobraukuma (&gt;400) vai GPS piezīmes.
            </p>
          </div>
        )}

        {/* Grouped Results */}
        {hasQuery && results.totalCount > 0 && (
          <div className="space-y-5">
            {/* 1. Maiņas */}
            {results.shifts.length > 0 && (
              <section aria-label="Atrastās maiņas" className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#A1A1AA] px-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    Maiņas ({results.shifts.length})
                  </span>
                  <span className="font-mono tabular-nums text-emerald-400">
                    {results.totalShiftKm.toLocaleString('lv-LV')} km
                  </span>
                </div>
                <div className="space-y-1.5">
                  {results.shifts.map((shift) => {
                    const durMs =
                      (shift.endTime ? new Date(shift.endTime).getTime() : nowMs) -
                      new Date(shift.startTime).getTime();
                    const dateKey = toLocalDateKey(shift.startTime);
                    return (
                      <button
                        key={shift.id}
                        type="button"
                        onClick={() => {
                          onJumpToCalendarDate(dateKey);
                          onClose();
                        }}
                        className="w-full text-left rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 text-sm font-medium text-[#F4F4F6] font-mono tabular-nums truncate">
                            <span className="truncate">
                              {formatDateShort(shift.startTime)} ({formatTimeHM(shift.startTime)}
                              {shift.endTime ? `–${formatTimeHM(shift.endTime)}` : '–aktīva'}) ·{' '}
                              <span className="text-[#A1A1AA] font-normal">
                                {formatDurationHM(durMs)}
                              </span>
                            </span>
                            {shift.isExtended10h && (
                              <span className="px-1.5 py-0.5 rounded-md bg-orange-500/15 border border-orange-500/40 text-orange-400 text-[10px] font-mono font-semibold leading-none shrink-0">
                                10h
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#A1A1AA] font-mono tabular-nums truncate">
                            {shift.truckPlate} / {shift.trailerPlate || 'bez piekabes'} · Odo{' '}
                            {shift.startOdometer.toLocaleString('lv-LV')}
                            {shift.endOdometer !== null
                              ? `→${shift.endOdometer.toLocaleString('lv-LV')}`
                              : ''}
                          </div>
                          {shift.notes && (
                            <div className="text-xs text-[#A1A1AA] truncate">{shift.notes}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-bold font-mono tabular-nums text-emerald-400 whitespace-nowrap">
                            {shift.distanceDriven !== null
                              ? `${shift.distanceDriven} km`
                              : 'Aktīva'}
                          </span>
                          <ChevronRight className="w-4 h-4 text-[#71717A]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 2. GPS atzīmes */}
            {results.gpsMarks.length > 0 && (
              <section aria-label="Atrastās GPS atzīmes" className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A1A1AA] px-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  GPS atzīmes ({results.gpsMarks.length})
                </div>
                <div className="space-y-1.5">
                  {results.gpsMarks.map((mark) => (
                    <button
                      key={mark.id}
                      type="button"
                      onClick={() => {
                        onJumpToGpsMark(mark);
                        onClose();
                      }}
                      className="w-full text-left rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-semibold text-amber-400 truncate">
                          {GPS_CATEGORY_LABELS[mark.category]}{' '}
                          <span className="text-[#A1A1AA] font-mono font-normal">
                            · {formatDateTimeShort(mark.createdAt)}
                          </span>
                        </div>
                        {mark.note && (
                          <div className="text-sm text-[#F4F4F6] truncate">{mark.note}</div>
                        )}
                        <div className="text-xs font-mono tabular-nums text-[#71717A]">
                          {formatCoords(mark.lat, mark.lng)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 text-xs text-[#A1A1AA]">
                        <span>Kartē</span>
                        <ChevronRight className="w-4 h-4 text-[#71717A]" />
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* 3. Puspiekabes */}
            {results.trailers.length > 0 && (
              <section aria-label="Atrastās piekabes" className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A1A1AA] px-1">
                  <Truck className="w-3.5 h-3.5 text-amber-400" />
                  Piekabes ({results.trailers.length})
                </div>
                <div className="space-y-1.5">
                  {results.trailers.map((trailer) => (
                    <button
                      key={trailer.id}
                      type="button"
                      onClick={() => {
                        onJumpToTrailers();
                        onClose();
                      }}
                      className="w-full text-left rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 text-sm font-bold font-mono text-[#F4F4F6]">
                          <span>{trailer.plate}</span>
                          <span
                            className={`text-xs font-sans font-medium ${
                              trailer.endDate === null ? 'text-emerald-400' : 'text-[#71717A]'
                            }`}
                          >
                            · {trailer.endDate === null ? 'Aktīvā' : 'Atkabināta'}
                          </span>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                          {formatDateTimeShort(trailer.startDate)}
                          {trailer.endDate ? ` — ${formatDateTimeShort(trailer.endDate)}` : ''}
                        </div>
                        {trailer.notes && (
                          <div className="text-xs text-[#A1A1AA] truncate">{trailer.notes}</div>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#71717A] shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* 4. Atpūtas */}
            {results.rests.length > 0 && (
              <section aria-label="Atrastās atpūtas" className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A1A1AA] px-1">
                  <Moon className="w-3.5 h-3.5 text-sky-400" />
                  Atpūtas ({results.rests.length})
                </div>
                <div className="space-y-1.5">
                  {results.rests.map((rest) => {
                    const durMs =
                      (rest.endTime ? new Date(rest.endTime).getTime() : nowMs) -
                      new Date(rest.startTime).getTime();
                    const dateKey = toLocalDateKey(rest.startTime);
                    return (
                      <button
                        key={rest.id}
                        type="button"
                        onClick={() => {
                          onJumpToCalendarDate(dateKey);
                          onClose();
                        }}
                        className="w-full text-left rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold text-sky-400 flex flex-wrap items-center gap-x-2">
                            <span>{REST_TYPE_LABELS[rest.type]}</span>
                            {rest.isFerry && (
                              <span className="text-amber-300 font-medium">
                                · Prāmis / vilciens
                              </span>
                            )}
                          </div>
                          <div className="text-sm font-mono tabular-nums text-[#F4F4F6]">
                            {formatDateShort(rest.startTime)} ({formatTimeHM(rest.startTime)}
                            {rest.endTime ? `–${formatTimeHM(rest.endTime)}` : '–aktīva'}) ·{' '}
                            <span className="text-[#A1A1AA]">{formatDurationHM(durMs)}</span>
                          </div>
                          {rest.notes && (
                            <div className="text-xs text-[#A1A1AA] truncate">{rest.notes}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 text-xs text-[#A1A1AA]">
                          <Calendar className="w-3.5 h-3.5" />
                          <ChevronRight className="w-4 h-4 text-[#71717A]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
