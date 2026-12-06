import React, { useEffect, useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { Modal } from './Modal';
import type { GeoPoint, RestPeriod, RestType, Shift } from '../types/models';
import {
  formatCoords,
  formatDateShort,
  formatTimeHM,
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from '../utils/dateTime';
import { computeStartTimeFromDuration } from '../utils/euRules';
import { captureCurrentPosition } from '../utils/gps';

/* =========================================================
   1. Start Shift Modal
========================================================= */
interface StartShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultOdometer: number;
  defaultTruckPlate: string;
  defaultTrailerPlate: string;
  lastKnownCoords?: { lat: number; lng: number } | null;
  onConfirm: (data: {
    startTime: string;
    startOdometer: number;
    truckPlate: string;
    trailerPlate: string;
    startLocation: GeoPoint | null;
    notes: string;
  }) => void;
}

export const StartShiftModal: React.FC<StartShiftModalProps> = ({
  isOpen,
  onClose,
  defaultOdometer,
  defaultTruckPlate,
  defaultTrailerPlate,
  lastKnownCoords,
  onConfirm,
}) => {
  const [startTimeLocal, setStartTimeLocal] = useState('');
  const [odometer, setOdometer] = useState('');
  const [truckPlate, setTruckPlate] = useState('');
  const [trailerPlate, setTrailerPlate] = useState('');
  const [notes, setNotes] = useState('');
  const [gpsPoint, setGpsPoint] = useState<GeoPoint | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'loading' | 'gps' | 'fallback'>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setStartTimeLocal(toDateTimeLocalValue(new Date().toISOString()));
    setOdometer(defaultOdometer > 0 ? String(defaultOdometer) : '');
    setTruckPlate(defaultTruckPlate);
    setTrailerPlate(defaultTrailerPlate);
    setNotes('');
    setError('');
    setGpsStatus('loading');
    setGpsPoint(null);

    let cancelled = false;
    captureCurrentPosition(lastKnownCoords).then((res) => {
      if (cancelled) return;
      setGpsPoint(res.point);
      setGpsStatus(res.source);
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, defaultOdometer, defaultTruckPlate, defaultTrailerPlate, lastKnownCoords]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTime = fromDateTimeLocalValue(startTimeLocal);
    if (!parsedTime) {
      setError('Norādi derīgu maiņas sākuma laiku.');
      return;
    }
    const odoNum = Number(odometer);
    if (!odometer.trim() || Number.isNaN(odoNum) || odoNum < 0) {
      setError('Ievadi derīgu sākuma odometra rādījumu.');
      return;
    }
    if (!truckPlate.trim()) {
      setError('Ievadi vilcēja numuru.');
      return;
    }

    onConfirm({
      startTime: parsedTime,
      startOdometer: odoNum,
      truckPlate: truckPlate.trim().toUpperCase(),
      trailerPlate: trailerPlate.trim().toUpperCase(),
      startLocation: gpsPoint,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Sākt maiņu"
      subtitle="Automātiski aizpildīts no iepriekšējās maiņas un fiksēts GPS"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="start-shift-odo" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Sākuma odometrs (km)
            </label>
            <input
              id="start-shift-odo"
              type="number"
              inputMode="numeric"
              min={0}
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
              placeholder="piem., 413616"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono tabular-nums focus:outline-none focus:border-amber-500"
              required
            />
          </div>

          <div>
            <label htmlFor="start-shift-time" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Sākuma laiks
            </label>
            <input
              id="start-shift-time"
              type="datetime-local"
              value={startTimeLocal}
              onChange={(e) => setStartTimeLocal(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm focus:outline-none focus:border-amber-500"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="start-shift-truck" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Vilcēja numurs
            </label>
            <input
              id="start-shift-truck"
              type="text"
              value={truckPlate}
              onChange={(e) => setTruckPlate(e.target.value.toUpperCase())}
              placeholder="NM-4821"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono uppercase focus:outline-none focus:border-amber-500"
              required
            />
          </div>

          <div>
            <label htmlFor="start-shift-trailer" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Puspiekabes numurs
            </label>
            <input
              id="start-shift-trailer"
              type="text"
              value={trailerPlate}
              onChange={(e) => setTrailerPlate(e.target.value.toUpperCase())}
              placeholder="C-8912"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono uppercase focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="start-shift-notes" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
            Piezīme (neobligāti)
          </label>
          <input
            id="start-shift-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="piem., Virziens uz Berlīni"
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        {/* Background GPS status */}
        <div className="rounded-xl bg-[#242428] px-3.5 py-3 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <LocateFixed
              className={`w-4 h-4 shrink-0 ${
                gpsStatus === 'gps' ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            <span className="text-[#A1A1AA] truncate">
              {gpsStatus === 'loading'
                ? 'Nosaka sākuma GPS koordinātes...'
                : gpsPoint
                ? `GPS: ${formatCoords(gpsPoint.lat, gpsPoint.lng)}${
                    gpsStatus === 'fallback' ? ' (pēdējās)' : ''
                  }`
                : 'GPS nav pieejams'}
            </span>
          </div>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl bg-[#242428] text-[#F4F4F6] text-sm font-medium hover:bg-[#2E2E34] transition-colors"
          >
            Atcelt
          </button>
          <button
            type="submit"
            className="min-h-[48px] px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold transition-colors"
          >
            Apstiprināt un sākt
          </button>
        </div>
      </form>
    </Modal>
  );
};

/* =========================================================
   2. End Shift Modal
========================================================= */
interface EndShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeShift: Shift | null;
  recommendedWeeklyHours: 24 | 45;
  onConfirm: (data: {
    endTime: string;
    endOdometer: number;
    endLocation: GeoPoint | null;
    notes: string;
    restType: RestType;
  }) => void;
}

export const EndShiftModal: React.FC<EndShiftModalProps> = ({
  isOpen,
  onClose,
  activeShift,
  recommendedWeeklyHours,
  onConfirm,
}) => {
  const [endTimeLocal, setEndTimeLocal] = useState('');
  const [endOdometer, setEndOdometer] = useState('');
  const [notes, setNotes] = useState('');
  const [restType, setRestType] = useState<RestType>('daily');
  const [gpsPoint, setGpsPoint] = useState<GeoPoint | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'loading' | 'gps' | 'fallback'>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !activeShift) return;
    setEndTimeLocal(toDateTimeLocalValue(new Date().toISOString()));
    setEndOdometer('');
    setNotes(activeShift.notes || '');
    setRestType('daily');
    setError('');
    setGpsStatus('loading');
    setGpsPoint(null);

    let cancelled = false;
    captureCurrentPosition(activeShift.startLocation).then((res) => {
      if (cancelled) return;
      setGpsPoint(res.point);
      setGpsStatus(res.source);
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeShift]);

  if (!activeShift) return null;

  const parsedEndOdo = Number(endOdometer);
  const computedDistance =
    endOdometer.trim() && !Number.isNaN(parsedEndOdo)
      ? parsedEndOdo - activeShift.startOdometer
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTime = fromDateTimeLocalValue(endTimeLocal);
    if (!parsedTime) {
      setError('Norādi derīgu beigu laiku.');
      return;
    }
    if (new Date(parsedTime).getTime() <= new Date(activeShift.startTime).getTime()) {
      setError('Beigu laikam jābūt pēc maiņas sākuma laika.');
      return;
    }
    if (!endOdometer.trim() || Number.isNaN(parsedEndOdo)) {
      setError('Ievadi beigu odometra rādījumu.');
      return;
    }
    if (parsedEndOdo < activeShift.startOdometer) {
      setError(
        `Beigu odometrs nevar būt mazāks par sākuma odometru (${activeShift.startOdometer} km).`
      );
      return;
    }

    const resolvedLocation: GeoPoint = gpsPoint ?? {
      lat: activeShift.startLocation?.lat ?? 56.9496,
      lng: activeShift.startLocation?.lng ?? 24.1052,
      capturedAt: parsedTime,
    };

    onConfirm({
      endTime: parsedTime,
      endOdometer: parsedEndOdo,
      endLocation: resolvedLocation,
      notes: notes.trim(),
      restType,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Beigt maiņu"
      subtitle={`Sākuma odometrs: ${activeShift.startOdometer.toLocaleString('lv-LV')} km · ${activeShift.truckPlate}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="end-shift-odo" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Beigu odometrs (km)
            </label>
            <input
              id="end-shift-odo"
              type="number"
              inputMode="numeric"
              min={activeShift.startOdometer}
              value={endOdometer}
              onChange={(e) => setEndOdometer(e.target.value)}
              placeholder={String(activeShift.startOdometer + 450)}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono tabular-nums focus:outline-none focus:border-amber-500"
              required
            />
          </div>

          <div>
            <label htmlFor="end-shift-time" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Beigu laiks
            </label>
            <input
              id="end-shift-time"
              type="datetime-local"
              value={endTimeLocal}
              onChange={(e) => setEndTimeLocal(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm focus:outline-none focus:border-amber-500"
              required
            />
          </div>
        </div>

        {/* Auto-calculated distance readout */}
        <div className="rounded-xl bg-[#242428] p-3.5 flex items-center justify-between">
          <span className="text-xs text-[#A1A1AA]">Nobrauktais attālums</span>
          <span
            className={`text-lg font-bold font-mono tabular-nums ${
              computedDistance !== null && computedDistance >= 0
                ? 'text-emerald-400'
                : 'text-[#71717A]'
            }`}
          >
            {computedDistance !== null && computedDistance >= 0
              ? `${computedDistance.toLocaleString('lv-LV')} km`
              : '— km'}
          </span>
        </div>

        <p className="text-xs text-[#A1A1AA]">
          Pēc maiņas beigšanas automātiski sāksies atpūtas uzskaite (ikdienas / 24h / 45h tiek noteikta pēc ilguma; iknedēļas ieteikums: {recommendedWeeklyHours}h).
        </p>

        <div>
          <label htmlFor="end-shift-notes" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
            Piezīmes par maiņu
          </label>
          <textarea
            id="end-shift-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Maršruts, satiksme, stāvvietas nosaukums..."
            className="w-full p-3 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="rounded-xl bg-[#242428] px-3.5 py-3 flex items-center gap-2 text-xs text-[#A1A1AA]">
          <MapPin
            className={`w-4 h-4 shrink-0 ${
              gpsStatus === 'gps' ? 'text-emerald-400' : 'text-amber-400'
            }`}
          />
          <span className="truncate">
            {gpsStatus === 'loading'
              ? 'Nosaka beigu GPS koordinātes...'
              : gpsPoint
              ? `Beigu GPS: ${formatCoords(gpsPoint.lat, gpsPoint.lng)}`
              : 'GPS nav pieejams'}
          </span>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl bg-[#242428] text-[#F4F4F6] text-sm font-medium hover:bg-[#2E2E34] transition-colors"
          >
            Atcelt
          </button>
          <button
            type="submit"
            className="min-h-[48px] px-6 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition-colors"
          >
            Beigt maiņu un sākt atpūtu
          </button>
        </div>
      </form>
    </Modal>
  );
};

/* =========================================================
   3. Smart Edit Active Shift / Rest Modal (Pēc ilguma / Pēc laika)
========================================================= */
interface EditActiveTimeModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeShift: Shift | null;
  activeRest: RestPeriod | null;
  onSaveShiftStart: (shiftId: string, newStartIso: string) => string | null;
  onSaveRestStart: (restId: string, newStartIso: string) => string | null;
}

export const EditActiveTimeModal: React.FC<EditActiveTimeModalProps> = ({
  isOpen,
  onClose,
  activeShift,
  activeRest,
  onSaveShiftStart,
  onSaveRestStart,
}) => {
  const [mode, setMode] = useState<'duration' | 'time'>('duration');
  const [hoursInput, setHoursInput] = useState('0');
  const [minutesInput, setMinutesInput] = useState('0');
  const [timeLocal, setTimeLocal] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const iso = activeShift?.startTime ?? activeRest?.startTime ?? '';
    setMode('duration');
    setTimeLocal(iso ? toDateTimeLocalValue(iso) : '');
    if (iso) {
      const elapsedMinutes = Math.max(
        0,
        Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
      );
      setHoursInput(String(Math.floor(elapsedMinutes / 60)));
      setMinutesInput(String(elapsedMinutes % 60));
    } else {
      setHoursInput('0');
      setMinutesInput('0');
    }
    setError('');
  }, [isOpen, activeShift, activeRest]);

  const parsedHours = Number(hoursInput);
  const parsedMinutes = Number(minutesInput);
  const previewStartIso =
    !Number.isNaN(parsedHours) &&
    !Number.isNaN(parsedMinutes) &&
    parsedHours >= 0 &&
    parsedMinutes >= 0
      ? computeStartTimeFromDuration(Date.now(), parsedHours, parsedMinutes)
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let targetIso: string | null = null;

    if (mode === 'duration') {
      if (
        hoursInput.trim() === '' ||
        minutesInput.trim() === '' ||
        Number.isNaN(parsedHours) ||
        Number.isNaN(parsedMinutes) ||
        parsedHours < 0 ||
        parsedMinutes < 0 ||
        parsedMinutes > 59
      ) {
        setError('Ievadi derīgas stundas un minūtes (0–59).');
        return;
      }
      targetIso = computeStartTimeFromDuration(Date.now(), parsedHours, parsedMinutes);
    } else {
      targetIso = fromDateTimeLocalValue(timeLocal);
      if (!targetIso) {
        setError('Norādi derīgu datumu un laiku.');
        return;
      }
    }

    const err = activeShift
      ? onSaveShiftStart(activeShift.id, targetIso)
      : activeRest
      ? onSaveRestStart(activeRest.id, targetIso)
      : 'Nav aktīva ieraksta.';

    if (err) {
      setError(err);
      return;
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={activeShift ? 'Rediģēt aktīvo maiņu' : 'Rediģēt aktīvo atpūtu'}
      subtitle="Automātiski koriģē iepriekšējās aktivitātes beigas un saglabā Undo vēsturē"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Two-Tab Switcher: Pēc ilguma | Pēc laika */}
        <div
          className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#242428] p-1 border border-[#2E2E34]"
          role="tablist"
          aria-label="Rediģēšanas režīms"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'duration'}
            onClick={() => {
              setMode('duration');
              setError('');
            }}
            className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors ${
              mode === 'duration'
                ? 'bg-amber-500 text-[#151419] font-semibold'
                : 'text-[#A1A1AA] hover:text-[#F4F4F6]'
            }`}
          >
            Pēc ilguma
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'time'}
            onClick={() => {
              setMode('time');
              setError('');
            }}
            className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors ${
              mode === 'time'
                ? 'bg-amber-500 text-[#151419] font-semibold'
                : 'text-[#A1A1AA] hover:text-[#F4F4F6]'
            }`}
          >
            Pēc laika
          </button>
        </div>

        {mode === 'duration' ? (
          <div className="space-y-3">
            <p className="text-xs text-[#A1A1AA]">
              Ievadi, cik ilgi aktivitāte jau ilgst pēc tahogrāfa — sākuma laiks tiks pārrēķināts automātiski.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="edit-dur-hours"
                  className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
                >
                  Stundas
                </label>
                <input
                  id="edit-dur-hours"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={240}
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-lg tabular-nums focus:outline-none focus:border-amber-500"
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="edit-dur-minutes"
                  className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
                >
                  Minūtes
                </label>
                <input
                  id="edit-dur-minutes"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={59}
                  value={minutesInput}
                  onChange={(e) => setMinutesInput(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-lg tabular-nums focus:outline-none focus:border-amber-500"
                  required
                />
              </div>
            </div>

            {previewStartIso && (
              <div className="rounded-xl bg-[#242428] px-3.5 py-2.5 text-xs text-[#A1A1AA] flex items-center justify-between">
                <span>Aprēķinātais sākums:</span>
                <span className="font-mono tabular-nums text-[#F4F4F6]">
                  {formatDateShort(previewStartIso)}{' '}
                  <span className="text-orange-400">{formatTimeHM(previewStartIso)}</span>
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="smart-time-input"
                className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
              >
                Precīzs sākuma datums un laiks
              </label>
              <input
                id="smart-time-input"
                type="datetime-local"
                value={timeLocal}
                onChange={(e) => setTimeLocal(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm focus:outline-none focus:border-amber-500"
                required
              />
            </div>
          </div>
        )}

        <p className="text-xs text-[#A1A1AA] leading-relaxed">
          {activeShift
            ? 'Saglabājot iepriekšējās atpūtas beigu laiks tiks automātiski izlīdzināts bez pārrāvumiem.'
            : 'Saglabājot iepriekšējās maiņas beigu laiks tiks automātiski izlīdzināts bez pārrāvumiem.'}
        </p>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl bg-[#242428] text-[#F4F4F6] text-sm font-medium hover:bg-[#2E2E34] transition-colors"
          >
            Atcelt
          </button>
          <button
            type="submit"
            className="min-h-[48px] px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold transition-colors"
          >
            Saglabāt korekciju
          </button>
        </div>
      </form>
    </Modal>
  );
};

/* =========================================================
   4. Add Fuel Log Modal
========================================================= */
interface AddFuelModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTruckPlate: string;
  defaultOdometer: number;
  onConfirm: (data: {
    dateTime: string;
    truckPlate: string;
    odometer: number;
    liters: number;
    totalCost: number | null;
    adBlueLiters: number | null;
    notes: string;
  }) => void;
}

export const AddFuelModal: React.FC<AddFuelModalProps> = ({
  isOpen,
  onClose,
  defaultTruckPlate,
  defaultOdometer,
  onConfirm,
}) => {
  const [dateTimeLocal, setDateTimeLocal] = useState('');
  const [truckPlate, setTruckPlate] = useState('');
  const [odometer, setOdometer] = useState('');
  const [liters, setLiters] = useState('');
  const [totalCost, setTotalCost] = useState('');
  const [adBlue, setAdBlue] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setDateTimeLocal(toDateTimeLocalValue(new Date().toISOString()));
    setTruckPlate(defaultTruckPlate);
    setOdometer(defaultOdometer > 0 ? String(defaultOdometer) : '');
    setLiters('');
    setTotalCost('');
    setAdBlue('');
    setNotes('');
    setError('');
  }, [isOpen, defaultTruckPlate, defaultOdometer]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const dt = fromDateTimeLocalValue(dateTimeLocal);
    const lNum = Number(liters);
    const odoNum = Number(odometer);
    if (!dt) {
      setError('Norādi derīgu laiku.');
      return;
    }
    if (!liters.trim() || Number.isNaN(lNum) || lNum <= 0) {
      setError('Ievadi derīgu degvielas daudzumu litros.');
      return;
    }
    if (!odometer.trim() || Number.isNaN(odoNum) || odoNum < 0) {
      setError('Ievadi derīgu odometra rādījumu.');
      return;
    }

    onConfirm({
      dateTime: dt,
      truckPlate: truckPlate.trim().toUpperCase(),
      odometer: Math.round(odoNum),
      liters: Number(lNum.toFixed(1)),
      totalCost: totalCost.trim() ? Number(Number(totalCost).toFixed(2)) : null,
      adBlueLiters: adBlue.trim() ? Number(Number(adBlue).toFixed(1)) : null,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Reģistrēt degvielas uzpildi">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="fuel-liters" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Dīzelis (litri)
            </label>
            <input
              id="fuel-liters"
              type="number"
              step="0.1"
              inputMode="decimal"
              value={liters}
              onChange={(e) => setLiters(e.target.value)}
              placeholder="420"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono tabular-nums focus:outline-none focus:border-amber-500"
              required
            />
          </div>

          <div>
            <label htmlFor="fuel-odo" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Odometrs (km)
            </label>
            <input
              id="fuel-odo"
              type="number"
              inputMode="numeric"
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
              placeholder="413800"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono tabular-nums focus:outline-none focus:border-amber-500"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="fuel-cost" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Summa EUR (neobligāti)
            </label>
            <input
              id="fuel-cost"
              type="number"
              step="0.01"
              inputMode="decimal"
              value={totalCost}
              onChange={(e) => setTotalCost(e.target.value)}
              placeholder="650.00"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono tabular-nums focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label htmlFor="fuel-adblue" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              AdBlue litri (neobligāti)
            </label>
            <input
              id="fuel-adblue"
              type="number"
              step="0.1"
              inputMode="decimal"
              value={adBlue}
              onChange={(e) => setAdBlue(e.target.value)}
              placeholder="40"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono tabular-nums focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="fuel-truck" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Vilcējs
            </label>
            <input
              id="fuel-truck"
              type="text"
              value={truckPlate}
              onChange={(e) => setTruckPlate(e.target.value.toUpperCase())}
              placeholder="NM-4821"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono uppercase focus:outline-none focus:border-amber-500"
              required
            />
          </div>

          <div>
            <label htmlFor="fuel-time" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Laiks
            </label>
            <input
              id="fuel-time"
              type="datetime-local"
              value={dateTimeLocal}
              onChange={(e) => setDateTimeLocal(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm focus:outline-none focus:border-amber-500"
              required
            />
          </div>
        </div>

        <div>
          <label htmlFor="fuel-notes" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
            DUS / Piezīme
          </label>
          <input
            id="fuel-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Circle K, Orlen, pilna bāka..."
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl bg-[#242428] text-[#F4F4F6] text-sm font-medium hover:bg-[#2E2E34] transition-colors"
          >
            Atcelt
          </button>
          <button
            type="submit"
            className="min-h-[48px] px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold transition-colors"
          >
            Saglabāt uzpildi
          </button>
        </div>
      </form>
    </Modal>
  );
};
