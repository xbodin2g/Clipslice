import React, { useMemo, useRef } from 'react';
import {
  Film,
  Minus,
  Plus,
  Scissors,
  Upload,
  X,
} from 'lucide-react';
import { SliceConfig, VideoSource } from '../types';
import {
  computeSegments,
  formatBytes,
  formatTime,
} from '../services/videoSlicer';

interface SliceWorkspaceProps {
  source: VideoSource | null;
  config: SliceConfig;
  isSlicing: boolean;
  sliceProgress: { current: number; total: number; message: string } | null;
  sliceError: string | null;
  onSelectFile: (file: File) => void;
  onClearSource: () => void;
  onChangeConfig: (next: SliceConfig) => void;
  onStartSlice: () => void;
  onCancelSlice: () => void;
}

const INTERVAL_PRESETS = [1, 2, 5, 10, 15, 30];
const PARTS_PRESETS = [2, 5, 10, 12];

export const SliceWorkspace: React.FC<SliceWorkspaceProps> = ({
  source,
  config,
  isSlicing,
  sliceProgress,
  sliceError,
  onSelectFile,
  onClearSource,
  onChangeConfig,
  onStartSlice,
  onCancelSlice,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const plannedSegments = useMemo(() => {
    if (!source) return [];
    return computeSegments(source.duration, config);
  }, [source, config]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectFile(file);
    }
    e.target.value = '';
  };

  const stepInterval = (delta: number) => {
    const next = Math.max(0.5, Math.min(600, Number((config.intervalSeconds + delta).toFixed(1))));
    onChangeConfig({ ...config, intervalSeconds: next });
  };

  const stepParts = (delta: number) => {
    const next = Math.max(1, Math.min(100, config.partsCount + delta));
    onChangeConfig({ ...config, partsCount: next });
  };

  return (
    <section className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {!source ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="group flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white px-6 py-12 text-center transition-colors hover:border-red-400 hover:bg-red-50/30 active:scale-[0.99]"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 transition-transform group-hover:scale-105">
            <Upload className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            Choisir une vidéo sur votre téléphone
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-slate-600">
            Sélectionnez une vidéo MP4, MOV ou WebM depuis votre galerie pour la découper par intervalles réguliers.
          </p>
          <span className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">
            Ouvrir la galerie
          </span>
        </button>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Film className="h-4 w-4 text-slate-400 shrink-0" />
                <span className="truncate">{source.name}</span>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                {formatTime(source.duration)} · {source.width}×{source.height} · {formatBytes(source.sizeBytes)}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isSlicing}
                className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Changer
              </button>
              <button
                type="button"
                onClick={onClearSource}
                disabled={isSlicing}
                aria-label="Retirer la vidéo"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3 overflow-hidden rounded-xl bg-slate-950">
            <video
              src={source.url}
              controls
              playsInline
              preload="metadata"
              className="aspect-video w-full max-h-[260px] object-contain"
            />
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Réglages de découpe
            </h2>
            <p className="text-xs text-slate-500">
              Définissez un intervalle régulier ou un nombre exact de parties.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, mode: 'interval' })}
              className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                config.mode === 'interval'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Intervalle (s)
            </button>
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, mode: 'parts' })}
              className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                config.mode === 'parts'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              En N parties
            </button>
          </div>
        </div>

        {config.mode === 'interval' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-700">
                Durée par extrait
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepInterval(-1)}
                  aria-label="Diminuer l'intervalle"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 h-11">
                  <input
                    type="number"
                    min={0.5}
                    max={600}
                    step={0.5}
                    value={config.intervalSeconds}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!Number.isNaN(val)) {
                        onChangeConfig({
                          ...config,
                          intervalSeconds: Math.max(0.5, Math.min(600, val)),
                        });
                      }
                    }}
                    className="w-14 bg-transparent text-center font-mono text-sm font-semibold text-slate-900 tabular-nums focus:outline-none"
                  />
                  <span className="text-xs font-medium text-slate-500">s</span>
                </div>
                <button
                  type="button"
                  onClick={() => stepInterval(1)}
                  aria-label="Augmenter l'intervalle"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {INTERVAL_PRESETS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, intervalSeconds: sec })}
                  className={`min-h-[40px] rounded-lg border text-xs font-mono font-semibold tabular-nums transition-colors ${
                    config.intervalSeconds === sec
                      ? 'border-red-600 bg-red-50 text-red-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 pt-1 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={config.includeRemainder}
                onChange={(e) =>
                  onChangeConfig({ ...config, includeRemainder: e.target.checked })
                }
                className="h-5 w-5 rounded border-slate-300 text-red-600 focus:ring-red-500"
              />
              <span>Conserver le dernier extrait s'il est plus court</span>
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-700">
                Nombre de parties égales
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepParts(-1)}
                  aria-label="Diminuer le nombre de parties"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 h-11">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={config.partsCount}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) {
                        onChangeConfig({
                          ...config,
                          partsCount: Math.max(1, Math.min(100, val)),
                        });
                      }
                    }}
                    className="w-12 bg-transparent text-center font-mono text-sm font-semibold text-slate-900 tabular-nums focus:outline-none"
                  />
                  <span className="text-xs font-medium text-slate-500">parts</span>
                </div>
                <button
                  type="button"
                  onClick={() => stepParts(1)}
                  aria-label="Augmenter le nombre de parties"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {PARTS_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, partsCount: n })}
                  className={`min-h-[40px] rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                    config.partsCount === n
                      ? 'border-red-600 bg-red-50 text-red-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {n} parties
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Méthode de découpe
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onChangeConfig({ ...config, precision: 'fast' })}
                className={`min-h-[36px] rounded-md px-2.5 text-xs font-medium transition-colors ${
                  config.precision === 'fast'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Rapide
              </button>
              <button
                type="button"
                onClick={() => onChangeConfig({ ...config, precision: 'accurate' })}
                className={`min-h-[36px] rounded-md px-2.5 text-xs font-medium transition-colors ${
                  config.precision === 'accurate'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Précis
              </button>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            {config.precision === 'fast'
              ? 'Copie directe quasi instantanée sans perte de qualité (alignée sur les images clés).'
              : 'Ré-encodage rapide exact à l’image près, idéal pour des coupes courtes (ex. 1 s).'}
          </p>
        </div>

        {source && plannedSegments.length > 0 && (
          <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200/80">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 tabular-nums">
              <span>Résultat estimé</span>
              <span className="font-mono font-semibold text-slate-900">
                {plannedSegments.length} extrait{plannedSegments.length > 1 ? 's' : ''} · ~
                {plannedSegments[0].durationSec.toFixed(1)} s
              </span>
            </div>
            <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 gap-px">
              {plannedSegments.slice(0, 30).map((seg) => (
                <div
                  key={seg.index}
                  style={{ flexGrow: seg.durationSec }}
                  className="bg-red-500/85 first:rounded-l-full last:rounded-r-full"
                  title={`Partie ${seg.index} (${seg.durationSec.toFixed(1)}s)`}
                />
              ))}
            </div>
          </div>
        )}

        {sliceError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {sliceError}
          </div>
        )}

        {isSlicing && sliceProgress ? (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
              <span>{sliceProgress.message}</span>
              <span className="font-mono tabular-nums">
                {sliceProgress.current}/{sliceProgress.total}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-red-600 transition-all duration-200"
                style={{
                  width: `${
                    sliceProgress.total > 0
                      ? Math.max(8, Math.round((sliceProgress.current / sliceProgress.total) * 100))
                      : 15
                  }%`,
                }}
              />
            </div>
            <button
              type="button"
              onClick={onCancelSlice}
              className="mt-1 w-full min-h-[40px] rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Annuler la découpe
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!source || plannedSegments.length === 0}
            onClick={onStartSlice}
            className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Scissors className="h-4 w-4" />
            <span>
              {source
                ? `Découper en ${plannedSegments.length} extrait${plannedSegments.length > 1 ? 's' : ''}`
                : 'Sélectionnez d’abord une vidéo'}
            </span>
          </button>
        )}
      </div>
    </section>
  );
};
