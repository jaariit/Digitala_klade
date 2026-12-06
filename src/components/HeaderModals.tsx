import React, { useRef, useState } from 'react';
import {
  Download,
  History,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Modal } from './Modal';
import type { AppSettings, UndoSnapshot } from '../types/models';
import { formatDateTimeShort, formatDurationHMS } from '../utils/dateTime';
import { playTachoAlertSound } from '../utils/sound';
import { usePWAInstall } from '../hooks/usePWA';

/* =========================================================
   1. Taho Countdown Timer Modal (4:30 / 0:45 / 0:30 / 0:15)
========================================================= */
export interface TachoTimerState {
  presetMinutes: number;
  remainingMs: number;
  running: boolean;
  finished: boolean;
}

interface TachoModalProps {
  isOpen: boolean;
  onClose: () => void;
  timer: TachoTimerState;
  soundEnabled: boolean;
  onSelectPreset: (minutes: number) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onToggleSound: () => void;
}

export const TachoModal: React.FC<TachoModalProps> = ({
  isOpen,
  onClose,
  timer,
  soundEnabled,
  onSelectPreset,
  onToggleRun,
  onReset,
  onToggleSound,
}) => {
  const presets = [
    { minutes: 270, label: '4:30 Braukšana' },
    { minutes: 45, label: '0:45 Pauze' },
    { minutes: 30, label: '0:30 Pauze' },
    { minutes: 15, label: '0:15 Pauze' },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Taho atskaites taimeris"
      subtitle="4:30 braukšanas un 0:45 pauzes taimeris ar skaņas signālu"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2">
          {presets.map((p) => {
            const active = timer.presetMinutes === p.minutes;
            return (
              <button
                key={p.minutes}
                type="button"
                onClick={() => onSelectPreset(p.minutes)}
                aria-pressed={active}
                className={`min-h-[44px] px-3 rounded-xl text-sm font-medium border transition-colors ${
                  active
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-[#242428] border-[#2E2E34] text-[#A1A1AA] hover:text-[#F4F4F6]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl bg-[#242428] p-6 text-center space-y-2">
          <div
            data-testid="tacho-countdown"
            className={`text-5xl font-bold font-mono tabular-nums ${
              timer.finished
                ? 'text-red-400'
                : timer.remainingMs <= 15 * 60_000 && timer.presetMinutes === 270
                ? 'text-amber-400'
                : 'text-[#F4F4F6]'
            }`}
          >
            {formatDurationHMS(timer.remainingMs)}
          </div>
          <p className="text-xs text-[#A1A1AA]">
            {timer.finished
              ? 'Laiks beidzies! Nepieciešama pauze vai darba atsākšana.'
              : timer.running
              ? 'Taimeris darbojas fonā'
              : 'Apturēts — nospied Sākt'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleRun}
            className="flex-1 min-h-[50px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            {timer.running ? (
              <>
                <Pause className="w-4 h-4 fill-current" />
                Pauzēt
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                Sākt
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label="Atiestatīt taho taimeri"
            className="min-h-[50px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:bg-[#2E2E34] text-[#F4F4F6] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Atiestatīt
          </button>
        </div>

        <div className="pt-3 border-t border-[#2E2E34] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#242428] text-xs font-medium text-[#F4F4F6] inline-flex items-center gap-2 hover:bg-[#2E2E34]"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-emerald-400" />
                Skaņas signāls ieslēgts
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-[#71717A]" />
                Skaņas signāls izslēgts
              </>
            )}
          </button>

          <button
            type="button"
            onClick={playTachoAlertSound}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#242428] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-[#2E2E34]"
          >
            Pārbaudīt skaņu
          </button>
        </div>
      </div>
    </Modal>
  );
};

/* =========================================================
   2. Undo History Modal (localStorage snapshots)
========================================================= */
interface UndoHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  history: UndoSnapshot[];
  onRestore: (snapshotId: string) => void;
}

export const UndoHistoryModal: React.FC<UndoHistoryModalProps> = ({
  isOpen,
  onClose,
  history,
  onRestore,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Darbību vēsture (Undo)"
      subtitle="Atgriezies pie jebkura iepriekšējā stāvokļa — arī atjaunošana ir atsaucama"
    >
      {history.length === 0 ? (
        <div className="py-8 text-center space-y-2">
          <History className="w-8 h-8 text-[#71717A] mx-auto" />
          <p className="text-sm text-[#A1A1AA]">
            Vēl nav saglabātu darbību momentuzņēmumu.
          </p>
          <p className="text-xs text-[#71717A]">
            Katra maiņas, laika korekcijas, piekabes vai GPS izmaiņa automātiski saglabājas šeit.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#2E2E34]">
          {history.map((snap) => (
            <div
              key={snap.id}
              className="py-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-[#F4F4F6] truncate">
                  {snap.actionLabel}
                </div>
                <div className="text-xs text-[#A1A1AA] font-mono tabular-nums mt-0.5">
                  {formatDateTimeShort(snap.timestamp)} · {snap.state.shifts.length} maiņas ·{' '}
                  {snap.state.gpsMarks.length} GPS
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onRestore(snap.id);
                  onClose();
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] hover:border-amber-500 text-xs font-semibold text-amber-400 whitespace-nowrap shrink-0 transition-colors"
              >
                Atjaunot
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
};

/* =========================================================
   3. Settings & JSON Backup Modal (with PWA Install)
========================================================= */
interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => { ok: boolean; message: string };
  onResetDemoData: () => void;
  onClearAllData: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onExportJson,
  onImportJson,
  onResetDemoData,
  onClearAllData,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportJson(String(reader.result ?? ''));
      setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setConfirmClear(false);
        setFeedback(null);
        onClose();
      }}
      title="Iestatījumi un datu drošība"
      subtitle="Visi dati glabājas lokāli šajā ierīcē (IndexedDB bez interneta)"
    >
      <div className="space-y-5">
        {/* PWA Installation */}
        {!isInstalled && (
          <div className="rounded-xl bg-[#242428] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#F4F4F6]">
                  Instalēt kā lietotni (PWA)
                </div>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Strādā bez interneta kā pilnekrāna aplikācija telefonā.
                </p>
              </div>
              {isInstallable ? (
                <button
                  type="button"
                  onClick={() => install()}
                  className="min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Smartphone className="w-4 h-4" />
                  Instalēt
                </button>
              ) : isIOS ? (
                <button
                  type="button"
                  onClick={() => setShowIOSGuide((v) => !v)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#1C1C1C] border border-[#2E2E34] text-xs font-medium text-[#F4F4F6] whitespace-nowrap shrink-0"
                >
                  Kā instalēt iOS
                </button>
              ) : (
                <span className="text-xs text-[#A1A1AA] whitespace-nowrap">
                  Pārlūka izvēlnē
                </span>
              )}
            </div>
            {showIOSGuide && (
              <p className="text-xs text-[#A1A1AA] pt-2 border-t border-[#2E2E34]">
                Safari apakšējā joslā spied <strong>Dalīties (Share)</strong> un izvēlies{' '}
                <strong>Pievienot sākuma ekrānam (Add to Home Screen)</strong>.
              </p>
            )}
          </div>
        )}

        {/* Default plates & Map style */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="settings-truck" className="block text-xs text-[#A1A1AA] mb-1.5">
              Noklusējuma vilcējs
            </label>
            <input
              id="settings-truck"
              type="text"
              value={settings.defaultTruckPlate}
              onChange={(e) =>
                onUpdateSettings({ defaultTruckPlate: e.target.value.toUpperCase() })
              }
              placeholder="NM-4821"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono uppercase text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label htmlFor="settings-trailer" className="block text-xs text-[#A1A1AA] mb-1.5">
              Noklusējuma piekabe
            </label>
            <input
              id="settings-trailer"
              type="text"
              value={settings.defaultTrailerPlate}
              onChange={(e) =>
                onUpdateSettings({ defaultTrailerPlate: e.target.value.toUpperCase() })
              }
              placeholder="C-8912"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#242428] border border-[#2E2E34] text-[#F4F4F6] font-mono uppercase text-sm focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Optional Fuel Tracking Toggle (default OFF) */}
        <div className="rounded-xl bg-[#242428] p-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#F4F4F6]">
              Degvielas reģistrācija
            </div>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Rādīt degvielas uzpildes pogu galvenajā logā, kalendārā un statistikā
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.fuelTrackingEnabled}
            aria-label="Degvielas reģistrācija"
            onClick={() =>
              onUpdateSettings({
                fuelTrackingEnabled: !settings.fuelTrackingEnabled,
              })
            }
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              settings.fuelTrackingEnabled
                ? 'bg-amber-500 border-amber-400'
                : 'bg-[#151419] border-[#2E2E34]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-[#F4F4F6] transition-transform ${
                settings.fuelTrackingEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* JSON Export & Import Backup */}
        <div className="pt-4 border-t border-[#2E2E34] space-y-3">
          <div className="text-sm font-semibold text-[#F4F4F6]">
            Rezerves kopijas (JSON)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onExportJson();
                setFeedback({
                  type: 'ok',
                  text: 'Rezerves kopija eksportēta JSON failā.',
                });
              }}
              className="min-h-[48px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#151419] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              Eksportēt visus datus (JSON)
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[48px] px-4 rounded-xl bg-[#242428] border border-[#2E2E34] hover:bg-[#2E2E34] text-[#F4F4F6] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Upload className="w-4 h-4" />
              Importēt datus (JSON)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Importēt JSON failu"
            />
          </div>

          {feedback && (
            <p
              className={`text-xs ${
                feedback.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>

        {/* Demo reset & Clear */}
        <div className="pt-4 border-t border-[#2E2E34] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onResetDemoData();
              setFeedback({ type: 'ok', text: 'Ielādēti parauga dati.' });
            }}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#242428] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F6] hover:bg-[#2E2E34]"
          >
            Atjaunot parauga datus
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#242428] text-xs font-medium text-red-400 hover:bg-red-500/15"
            >
              Notīrīt visus datus
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] px-3 rounded-lg bg-[#242428] text-xs text-[#A1A1AA]"
              >
                Atcelt
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAllData();
                  setConfirmClear(false);
                  setFeedback({
                    type: 'ok',
                    text: 'Visi dati notīrīti (var atsaukt Darbību vēsturē).',
                  });
                }}
                className="min-h-[40px] px-3 rounded-lg bg-red-600 text-xs font-semibold text-white"
              >
                Apstiprināt dzēšanu
              </button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
