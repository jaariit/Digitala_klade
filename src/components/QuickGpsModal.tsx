import React, { useEffect, useRef, useState } from 'react';
import {
  Coffee,
  CornerUpRight,
  ExternalLink,
  LocateFixed,
  Navigation,
  X,
} from 'lucide-react';
import { Modal } from './Modal';
import type { GeoPoint, GpsMark, GpsMarkCategory } from '../types/models';
import { GPS_CATEGORY_LABELS } from '../types/models';
import {
  buildGoogleMapsUrl,
  formatCoords,
  formatDateTimeShort,
} from '../utils/dateTime';
import { captureCurrentPosition } from '../utils/gps';

/* =========================================================
   1. 1-Tap Quick GPS Modal (saves instantly & closes)
========================================================= */
interface QuickGpsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lastKnownCoords?: { lat: number; lng: number } | null;
  onInstantSave: (
    category: GpsMarkCategory,
    lat: number,
    lng: number,
    createdAt: string
  ) => GpsMark;
}

export const QuickGpsModal: React.FC<QuickGpsModalProps> = ({
  isOpen,
  onClose,
  lastKnownCoords,
  onInstantSave,
}) => {
  const [point, setPoint] = useState<GeoPoint | null>(null);
  const [source, setSource] = useState<'loading' | 'gps' | 'fallback'>('loading');
  const fallbackCoordsRef = useRef(lastKnownCoords);
  fallbackCoordsRef.current = lastKnownCoords;

  useEffect(() => {
    if (!isOpen) return;
    setSource('loading');
    setPoint(null);

    let cancelled = false;
    captureCurrentPosition(fallbackCoordsRef.current).then((res) => {
      if (cancelled) return;
      setPoint(res.point);
      setSource(res.source);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleCategoryTap = (category: GpsMarkCategory) => {
    const nowIso = new Date().toISOString();
    const coords = point ?? {
      lat: fallbackCoordsRef.current?.lat ?? 56.9496,
      lng: fallbackCoordsRef.current?.lng ?? 24.1052,
      capturedAt: nowIso,
    };
    onInstantSave(category, coords.lat, coords.lng, nowIso);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Ātrā GPS atzīme"
      subtitle="1 pieskāriens — uzreiz saglabā koordinātes, laiku un aizver logu"
    >
      {/* Compact Captured Coordinates Readout */}
      <div className="rounded-xl bg-[#242428] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <LocateFixed
            className={`w-4 h-4 shrink-0 ${
              source === 'gps' ? 'text-emerald-400' : 'text-amber-400'
            }`}
          />
          <span className="font-mono tabular-nums text-[#F4F4F6] truncate">
            {point ? formatCoords(point.lat, point.lng) : 'Nosaka GPS pozīciju...'}
          </span>
        </div>
        <span className="text-[#A1A1AA] whitespace-nowrap shrink-0">
          {source === 'gps'
            ? 'GPS precīzs'
            : source === 'fallback'
            ? 'Pēdējās koord.'
            : 'Fiksē...'}
        </span>
      </div>

      {/* Large 3-Button 1-Tap Grid */}
      <div className="grid grid-cols-1 gap-2.5">
        <button
          type="button"
          onClick={() => handleCategoryTap('pause')}
          className="w-full min-h-[64px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 hover:bg-[#2A2A30] active:scale-[0.99] text-left flex items-center gap-3.5 transition-colors"
        >
          <span className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
            <Coffee className="w-5 h-5" />
          </span>
          <div>
            <div className="text-base font-semibold text-[#F4F4F6]">Pauzes vieta</div>
            <div className="text-xs text-[#A1A1AA]">
              15 / 30 / 45 min pauzei vai nakšņošanai
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleCategoryTap('route')}
          className="w-full min-h-[64px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-sky-400 hover:bg-[#2A2A30] active:scale-[0.99] text-left flex items-center gap-3.5 transition-colors"
        >
          <span className="w-11 h-11 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
            <Navigation className="w-5 h-5" />
          </span>
          <div>
            <div className="text-base font-semibold text-[#F4F4F6]">Ceļš / Maršruts</div>
            <div className="text-xs text-[#A1A1AA]">
              Labs apvedceļš, piebrauktuve vai svarīgs posms
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleCategoryTap('exit')}
          className="w-full min-h-[64px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-emerald-400 hover:bg-[#2A2A30] active:scale-[0.99] text-left flex items-center gap-3.5 transition-colors"
        >
          <span className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
            <CornerUpRight className="w-5 h-5" />
          </span>
          <div>
            <div className="text-base font-semibold text-[#F4F4F6]">
              Nobrauktuve / Iebrauktuve
            </div>
            <div className="text-xs text-[#A1A1AA]">
              Precīza iebrauktuve stāvvietā vai šosejas nobrauktuve
            </div>
          </div>
        </button>
      </div>
    </Modal>
  );
};

/* =========================================================
   2. Optional Quick Note Editor Modal (triggered from Toast)
========================================================= */
interface GpsNoteModalProps {
  mark: GpsMark | null;
  onClose: () => void;
  onSaveNote: (markId: string, note: string) => void;
}

export const GpsNoteModal: React.FC<GpsNoteModalProps> = ({
  mark,
  onClose,
  onSaveNote,
}) => {
  const [note, setNote] = useState('');

  useEffect(() => {
    if (mark) setNote(mark.note || '');
  }, [mark]);

  if (!mark) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveNote(mark.id, note.trim());
    onClose();
  };

  return (
    <Modal
      isOpen={Boolean(mark)}
      onClose={onClose}
      title="Pievienot piezīmi GPS atzīmei"
      subtitle={`${GPS_CATEGORY_LABELS[mark.category]} · ${formatDateTimeShort(mark.createdAt)}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl bg-[#242428] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-mono tabular-nums text-[#A1A1AA]">
            {formatCoords(mark.lat, mark.lng)}
          </span>
          <a
            href={buildGoogleMapsUrl(mark.lat, mark.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-amber-400 hover:underline inline-flex items-center gap-1"
          >
            Google Maps
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div>
          <label htmlFor="toast-gps-note" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
            Piezīme
          </label>
          <input
            id="toast-gps-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="piem., Bezmaksas duša, klusa stāvvieta pa labi..."
            autoFocus
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl bg-[#242428] text-sm font-medium text-[#A1A1AA] hover:text-[#F4F4F6]"
          >
            Atcelt
          </button>
          <button
            type="submit"
            className="min-h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold"
          >
            Saglabāt piezīmi
          </button>
        </div>
      </form>
    </Modal>
  );
};

/* =========================================================
   3. End-of-Shift Automatic GPS Save Prompt Modal (4 Buttons)
========================================================= */
export interface EndShiftGpsPromptPayload {
  lat: number;
  lng: number;
  capturedAt: string;
  shiftId: string;
}

interface EndShiftGpsPromptModalProps {
  payload: EndShiftGpsPromptPayload | null;
  onClose: () => void;
  onSaveEndPoint: (
    category: GpsMarkCategory,
    lat: number,
    lng: number,
    createdAt: string,
    note: string,
    shiftId: string
  ) => void;
}

export const EndShiftGpsPromptModal: React.FC<EndShiftGpsPromptModalProps> = ({
  payload,
  onClose,
  onSaveEndPoint,
}) => {
  const [note, setNote] = useState('');

  useEffect(() => {
    if (payload) setNote('');
  }, [payload]);

  if (!payload) return null;

  const handleSelect = (category: GpsMarkCategory) => {
    onSaveEndPoint(
      category,
      payload.lat,
      payload.lng,
      payload.capturedAt,
      note.trim(),
      payload.shiftId
    );
    onClose();
  };

  return (
    <Modal
      isOpen={Boolean(payload)}
      onClose={onClose}
      title="Vai saglabāt šo beigu punktu kartē?"
      subtitle="Maiņas beigu koordinātes tiks pievienotas saglabātajām GPS lokācijām"
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-[#242428] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <LocateFixed className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-mono tabular-nums text-[#F4F4F6] truncate">
              {formatCoords(payload.lat, payload.lng)}
            </span>
          </div>
          <span className="font-mono tabular-nums text-[#A1A1AA] whitespace-nowrap shrink-0">
            {formatDateTimeShort(payload.capturedAt)}
          </span>
        </div>

        <div>
          <label
            htmlFor="end-shift-gps-note"
            className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
          >
            Piezīme (neobligāti — ieraksti pirms kategorijas izvēles)
          </label>
          <input
            id="end-shift-gps-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="piem., Nakts stāvvieta, klusa, bezmaksas duša..."
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          <button
            type="button"
            onClick={() => handleSelect('pause')}
            className="w-full min-h-[58px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 hover:bg-[#2A2A30] text-left flex items-center gap-3.5 transition-colors"
          >
            <span className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
              <Coffee className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-semibold text-[#F4F4F6]">Pauzes vieta</div>
              <div className="text-xs text-[#A1A1AA]">piem., nakts stāvvieta</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelect('route')}
            className="w-full min-h-[58px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-sky-400 hover:bg-[#2A2A30] text-left flex items-center gap-3.5 transition-colors"
          >
            <span className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
              <Navigation className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-semibold text-[#F4F4F6]">Ceļš / Maršruts</div>
              <div className="text-xs text-[#A1A1AA]">Svarīgs posms vai piebrauktuve</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleSelect('exit')}
            className="w-full min-h-[58px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-emerald-400 hover:bg-[#2A2A30] text-left flex items-center gap-3.5 transition-colors"
          >
            <span className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
              <CornerUpRight className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-semibold text-[#F4F4F6]">
                Nobrauktuve / Iebrauktuve
              </div>
              <div className="text-xs text-[#A1A1AA]">Precīza iebrauktuve stāvvietā</div>
            </div>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[52px] px-4 rounded-xl bg-[#151419] border border-[#2E2E34] hover:bg-[#242428] text-left flex items-center gap-3.5 transition-colors"
          >
            <span className="w-10 h-10 rounded-xl bg-[#242428] text-[#A1A1AA] flex items-center justify-center shrink-0">
              <X className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-semibold text-[#A1A1AA]">Izlaist</div>
              <div className="text-xs text-[#71717A]">Nesaglabāt atsevišķu atzīmi</div>
            </div>
          </button>
        </div>
      </div>
    </Modal>
  );
};
