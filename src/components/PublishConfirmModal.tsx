import React from 'react';
import { UploadCloud, X } from 'lucide-react';
import { SlicedClip, YouTubePreset } from '../types';

interface PublishConfirmModalProps {
  isOpen: boolean;
  clipsToPublish: SlicedClip[];
  preset: YouTubePreset;
  onCancel: () => void;
  onConfirm: () => void;
}

export const PublishConfirmModal: React.FC<PublishConfirmModalProps> = ({
  isOpen,
  clipsToPublish,
  preset,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen) return null;

  const privacyLabel =
    preset.privacyStatus === 'public'
      ? 'Publique'
      : preset.privacyStatus === 'unlisted'
      ? 'Non répertoriée'
      : 'Privée';

  const audienceLabel = preset.madeForKids
    ? 'Conçue pour les enfants'
    : 'Tout public (non conçue pour les enfants)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 sm:p-6 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600 shrink-0">
              <UploadCloud className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Confirmer la publication YouTube
              </h3>
              <p className="text-xs text-slate-500">
                {clipsToPublish.length} vidéo{clipsToPublish.length > 1 ? 's' : ''} prête{clipsToPublish.length > 1 ? 's' : ''} à être envoyée{clipsToPublish.length > 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fermer"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 text-sm">
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-slate-500">Playlist</span>
            <span className="font-semibold text-slate-900 truncate max-w-[65%] text-right">
              {preset.playlistTitle.trim()
                ? `${preset.playlistTitle.trim()}${
                    preset.playlistId ? '' : ' (créée si absente)'
                  }`
                : 'Aucune'}
            </span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-slate-500">Visibilité</span>
            <span className="font-semibold text-slate-900">{privacyLabel}</span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-slate-500">Audience</span>
            <span className="font-semibold text-slate-900 text-right max-w-[65%]">
              {audienceLabel}
            </span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <span className="text-slate-500">Vignette</span>
            <span className="font-semibold text-slate-900">
              {preset.thumbnailMode === 'last'
                ? 'Dernière image'
                : preset.thumbnailMode === 'first'
                ? 'Première image'
                : 'Auto YouTube'}
            </span>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>Titres publiés ({clipsToPublish.length})</span>
              {clipsToPublish.some((c) => c.muted) && (
                <span className="font-semibold text-amber-700">
                  {clipsToPublish.filter((c) => c.muted).length} sans son
                </span>
              )}
            </div>
            <ul className="mt-1.5 max-h-28 space-y-1 overflow-y-auto text-xs font-medium text-slate-800">
              {clipsToPublish.map((clip) => (
                <li key={clip.id} className="truncate font-mono text-[11px] tabular-nums">
                  {String(clip.index).padStart(2, '0')}. {clip.customTitle}
                  {clip.muted ? ' (sans son)' : ''}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[48px] rounded-xl bg-red-600 text-sm font-semibold text-white hover:bg-red-700 active:scale-[0.98]"
          >
            Publier ({clipsToPublish.length})
          </button>
        </div>
      </div>
    </div>
  );
};
