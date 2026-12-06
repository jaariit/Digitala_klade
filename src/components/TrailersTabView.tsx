import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Truck } from 'lucide-react';
import type { TrailerRecord } from '../types/models';
import {
  formatDateTimeShort,
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from '../utils/dateTime';
import { Modal } from './Modal';

/* =========================================================
   Swap / Add Trailer Modal
========================================================= */
interface SwapTrailerModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTrailer?: TrailerRecord | null;
  onSwapTrailer: (plate: string, startDateIso: string, notes: string) => void;
  onUpdateTrailer?: (
    id: string,
    updates: { plate: string; startDate: string; endDate: string | null; notes: string }
  ) => void;
}

export const SwapTrailerModal: React.FC<SwapTrailerModalProps> = ({
  isOpen,
  onClose,
  editingTrailer,
  onSwapTrailer,
  onUpdateTrailer,
}) => {
  const [plate, setPlate] = useState('');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingTrailer) {
      setPlate(editingTrailer.plate);
      setStartLocal(toDateTimeLocalValue(editingTrailer.startDate));
      setEndLocal(editingTrailer.endDate ? toDateTimeLocalValue(editingTrailer.endDate) : '');
      setNotes(editingTrailer.notes || '');
    } else {
      setPlate('');
      setStartLocal(toDateTimeLocalValue(new Date().toISOString()));
      setEndLocal('');
      setNotes('');
    }
    setError('');
  }, [isOpen, editingTrailer]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPlate = plate.trim().toUpperCase();
    if (!cleanPlate) {
      setError('Ievadi puspiekabes numuru.');
      return;
    }
    const startIso = fromDateTimeLocalValue(startLocal);
    if (!startIso) {
      setError('Norādi derīgu sākuma datumu un laiku.');
      return;
    }

    if (editingTrailer && onUpdateTrailer) {
      const endIso = endLocal.trim() ? fromDateTimeLocalValue(endLocal) : null;
      if (endIso && new Date(endIso).getTime() <= new Date(startIso).getTime()) {
        setError('Beigu datumam jābūt pēc sākuma datuma.');
        return;
      }
      onUpdateTrailer(editingTrailer.id, {
        plate: cleanPlate,
        startDate: startIso,
        endDate: endIso,
        notes: notes.trim(),
      });
    } else {
      onSwapTrailer(cleanPlate, startIso, notes.trim());
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingTrailer ? 'Rediģēt puspiekabi' : 'Mainīt / Piekabināt puspiekabi'}
      subtitle={
        editingTrailer
          ? 'Labo sākuma/beigu datumu vai piezīmes'
          : 'Iepriekšējā aktīvā piekabe tiks automātiski atkabināta šajā laikā'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="trailer-plate" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
            Puspiekabes numurs
          </label>
          <input
            id="trailer-plate"
            type="text"
            value={plate}
            onChange={(e) => setPlate(e.target.value.toUpperCase())}
            placeholder="piem., C-9045"
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono uppercase focus:outline-none focus:border-amber-500"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="trailer-start" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Piekabināšanas datums / laiks
            </label>
            <input
              id="trailer-start"
              type="datetime-local"
              value={startLocal}
              onChange={(e) => setStartLocal(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm focus:outline-none focus:border-amber-500"
              required
            />
          </div>

          {editingTrailer && (
            <div>
              <label htmlFor="trailer-end" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Atkabināšanas datums (tukšs = aktīva)
              </label>
              <input
                id="trailer-end"
                type="datetime-local"
                value={endLocal}
                onChange={(e) => setEndLocal(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono text-sm focus:outline-none focus:border-amber-500"
              />
            </div>
          )}
        </div>

        <div>
          <label htmlFor="trailer-notes" className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
            Piezīmes (neobligāti)
          </label>
          <input
            id="trailer-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="piem., Refrižerators Krone, plombas numurs..."
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl bg-[#242428] text-sm font-medium text-[#F4F4F6] hover:bg-[#2E2E34]"
          >
            Atcelt
          </button>
          <button
            type="submit"
            className="min-h-[48px] px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold"
          >
            {editingTrailer ? 'Saglabāt izmaiņas' : 'Piekabināt piekabi'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

/* =========================================================
   Trailers Tab View
========================================================= */
interface TrailersTabViewProps {
  trailers: TrailerRecord[];
  onSwapTrailer: (plate: string, startDateIso: string, notes: string) => void;
  onUpdateTrailer: (
    id: string,
    updates: { plate: string; startDate: string; endDate: string | null; notes: string }
  ) => void;
  onDetachActiveTrailer: (id: string) => void;
  onDeleteTrailer: (id: string) => void;
}

export const TrailersTabView: React.FC<TrailersTabViewProps> = ({
  trailers,
  onSwapTrailer,
  onUpdateTrailer,
  onDetachActiveTrailer,
  onDeleteTrailer,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrailer, setEditingTrailer] = useState<TrailerRecord | null>(null);

  const sorted = [...trailers].sort(
    (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
  );
  const activeTrailer = sorted.find((t) => t.endDate === null) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#F4F4F6]">Puspiekabju uzskaite</h1>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Aktīvā piekabe un piekabināšanas / atkabināšanas vēsture
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingTrailer(null);
            setModalOpen(true);
          }}
          className="min-h-[48px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Mainīt / Pievienot piekabi
        </button>
      </div>

      {/* Currently Coupled Trailer */}
      <section className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-emerald-400">
              Pašreiz piekabināta puspiekabe
            </div>
            {activeTrailer ? (
              <>
                <div className="text-3xl font-bold font-mono text-[#F4F4F6]">
                  {activeTrailer.plate}
                </div>
                <div className="text-xs text-[#A1A1AA] font-mono tabular-nums">
                  No {formatDateTimeShort(activeTrailer.startDate)}
                  {activeTrailer.notes ? ` · ${activeTrailer.notes}` : ''}
                </div>
              </>
            ) : (
              <div className="text-base text-[#A1A1AA] pt-1">
                Pašlaik nav piekabinātas puspiekabes (vilcējs bez piekabes).
              </div>
            )}
          </div>

          {activeTrailer && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingTrailer(activeTrailer);
                  setModalOpen(true);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                Rediģēt
              </button>
              <button
                type="button"
                onClick={() => onDetachActiveTrailer(activeTrailer.id)}
                className="min-h-[44px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-red-500/60 text-xs font-medium text-red-400"
              >
                Atkabināt
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Trailer History */}
      <section className="rounded-2xl bg-[#1C1C1C] border border-[#2E2E34] p-5 space-y-3">
        <h2 className="text-base font-semibold text-[#F4F4F6]">
          Puspiekabju vēsture ({sorted.length})
        </h2>

        {sorted.length === 0 ? (
          <div className="py-8 text-center space-y-2 text-sm text-[#A1A1AA]">
            <Truck className="w-8 h-8 text-[#71717A] mx-auto" />
            <p>Nav reģistrētu puspiekabju ierakstu.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#2E2E34]">
            {sorted.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold font-mono text-[#F4F4F6]">
                      {item.plate}
                    </span>
                    <span className="text-xs text-[#71717A]" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        item.endDate === null ? 'text-emerald-400' : 'text-[#A1A1AA]'
                      }`}
                    >
                      {item.endDate === null ? 'Aktīva' : 'Atkabināta'}
                    </span>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                    {formatDateTimeShort(item.startDate)} —{' '}
                    {item.endDate ? formatDateTimeShort(item.endDate) : 'šobrīd'}
                  </div>
                  {item.notes && (
                    <p className="text-xs text-[#A1A1AA] break-words">{item.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTrailer(item);
                      setModalOpen(true);
                    }}
                    aria-label={`Rediģēt piekabi ${item.plate}`}
                    className="min-h-[42px] px-3 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Rediģēt
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTrailer(item.id)}
                    aria-label={`Dzēst piekabi ${item.plate}`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#242428] border border-[#2E2E34] text-[#A1A1AA] hover:text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <SwapTrailerModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        editingTrailer={editingTrailer}
        onSwapTrailer={onSwapTrailer}
        onUpdateTrailer={onUpdateTrailer}
      />
    </div>
  );
};
