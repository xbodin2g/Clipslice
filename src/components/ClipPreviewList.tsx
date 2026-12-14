import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Download,
  ExternalLink,
  Play,
  RotateCw,
  Scissors,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SlicedClip } from '../types';
import { formatBytes, formatTime, stripAudioFromBlob } from '../services/videoSlicer';

interface ClipPreviewListProps {
  clips: SlicedClip[];
  editedClipIds: Record<string, boolean>;
  isUploadingBatch: boolean;
  onToggleClip: (id: string) => void;
  onSelectAll: (selected: boolean) => void;
  onToggleMute: (id: string) => void;
  onToggleMuteAll: (muted: boolean) => void;
  onChangeTitle: (id: string, title: string) => void;
  onResetClipTitle?: (id: string) => void;
  onRetrySingleUpload?: (id: string) => void;
  onGoToSlice?: () => void;
}

export const ClipPreviewList: React.FC<ClipPreviewListProps> = ({
  clips,
  editedClipIds,
  isUploadingBatch,
  onToggleClip,
  onSelectAll,
  onToggleMute,
  onToggleMuteAll,
  onChangeTitle,
  onResetClipTitle,
  onRetrySingleUpload,
  onGoToSlice,
}) => {
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [videoErrorIds, setVideoErrorIds] = useState<Record<string, boolean>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const selectedCount = clips.filter((c) => c.selected).length;
  const allSelected = clips.length > 0 && selectedCount === clips.length;
  const mutedCount = clips.filter((c) => c.muted).length;
  const allMuted = clips.length > 0 && mutedCount === clips.length;

  const handleDownloadClip = async (clip: SlicedClip) => {
    if (!clip.muted) {
      const a = document.createElement('a');
      a.href = clip.url;
      a.download = clip.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    setDownloadingId(clip.id);
    try {
      const silentBlob = await stripAudioFromBlob(clip.blob, clip.fileName);
      const silentUrl = URL.createObjectURL(silentBlob);
      const a = document.createElement('a');
      a.href = silentUrl;
      a.download = clip.fileName.replace(/(\.[^.]+)$/, '_sans_son$1');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(silentUrl), 5000);
    } finally {
      setDownloadingId(null);
    }
  };

  if (clips.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
          <Scissors className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-base font-bold text-slate-900">
          Aucun extrait prêt pour l'aperçu
        </h3>
        <p className="mt-1.5 max-w-sm text-sm text-slate-500">
          Importez une vidéo et lancez la découpe pour visionner chaque partie avant la publication YouTube.
        </p>
        {onGoToSlice && (
          <button
            type="button"
            onClick={onGoToSlice}
            className="mt-5 min-h-[44px] rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white lg:hidden"
          >
            Importer une vidéo
          </button>
        )}
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <div className="text-sm font-semibold text-slate-900 tabular-nums">
          {clips.length} extrait{clips.length > 1 ? 's' : ''}
          <span className="mx-2 text-slate-300">·</span>
          <span className="text-slate-600 font-normal">
            {selectedCount} sélectionné{selectedCount > 1 ? 's' : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isUploadingBatch}
            onClick={() => onToggleMuteAll(!allMuted)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
              allMuted
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100/70'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {allMuted ? (
              <>
                <Volume2 className="h-4 w-4" />
                <span>Activer tout le son</span>
              </>
            ) : (
              <>
                <VolumeX className="h-4 w-4" />
                <span>Couper tout le son</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isUploadingBatch}
            onClick={() => onSelectAll(!allSelected)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {allSelected ? (
              <>
                <CheckSquare className="h-4 w-4 text-red-600" />
                <span>Tout décocher</span>
              </>
            ) : (
              <>
                <Square className="h-4 w-4 text-slate-400" />
                <span>Tout cocher</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {clips.map((clip) => {
          const isDone = clip.uploadStatus === 'done';
          const isError = clip.uploadStatus === 'error';
          const isActiveUpload =
            clip.uploadStatus === 'uploading' ||
            clip.uploadStatus === 'setting_thumbnail' ||
            clip.uploadStatus === 'adding_to_playlist';
          const isPlaying = activeClipId === clip.id;
          const hasPlayError = !!videoErrorIds[clip.id];

          return (
            <article
              key={clip.id}
              className={`flex flex-col overflow-hidden rounded-2xl border bg-white transition-colors ${
                clip.selected ? 'border-slate-300' : 'border-slate-200 opacity-75'
              }`}
            >
              <div className="relative aspect-video w-full bg-slate-950 overflow-hidden">
                {isPlaying && !hasPlayError ? (
                  <video
                    key={clip.id}
                    src={clip.url}
                    controls
                    autoPlay
                    muted={clip.muted}
                    playsInline
                    preload="auto"
                    onError={() =>
                      setVideoErrorIds((prev) => ({ ...prev, [clip.id]: true }))
                    }
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setVideoErrorIds((prev) => ({ ...prev, [clip.id]: false }));
                      setActiveClipId(clip.id);
                    }}
                    className="group relative flex h-full w-full items-center justify-center bg-slate-950 focus-visible:outline-none"
                    aria-label={`Lire l'extrait ${clip.index}`}
                  >
                    {clip.thumbnailUrl ? (
                      <img
                        src={clip.thumbnailUrl}
                        alt={`Aperçu partie ${clip.index}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-slate-900 text-xs font-mono text-slate-400">
                        Partie {String(clip.index).padStart(2, '0')}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                    <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-slate-900 shadow-lg transition-transform group-hover:scale-105 group-active:scale-95">
                      <Play className="h-5 w-5 fill-slate-900 translate-x-0.5" />
                    </span>
                    <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums">
                      {clip.durationSec.toFixed(1)} s
                    </span>
                    {hasPlayError && (
                      <span className="absolute top-2.5 left-2.5 rounded-md bg-red-600/90 px-2 py-1 text-[11px] font-medium text-white">
                        Lecture interrompue · Appuyez pour relancer
                      </span>
                    )}
                  </button>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isUploadingBatch || isDone}
                      onClick={() => onToggleClip(clip.id)}
                      className="flex min-h-[40px] items-center gap-2 text-left text-xs font-semibold text-slate-700 disabled:cursor-default"
                    >
                      {clip.selected ? (
                        <CheckSquare className="h-5 w-5 text-red-600 shrink-0" />
                      ) : (
                        <Square className="h-5 w-5 text-slate-400 shrink-0" />
                      )}
                      <span className="font-mono tabular-nums">
                        Partie {String(clip.index).padStart(2, '0')}/{clip.total}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isUploadingBatch || isDone}
                        onClick={() => onToggleMute(clip.id)}
                        aria-pressed={clip.muted}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                          clip.muted
                            ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100/70'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                        title={
                          clip.muted
                            ? 'Son coupé pour cette vidéo — appuyez pour réactiver'
                            : 'Son activé — appuyez pour supprimer le son'
                        }
                      >
                        {clip.muted ? (
                          <>
                            <VolumeX className="h-4 w-4 text-amber-700 shrink-0" />
                            <span>Sans son</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-4 w-4 text-slate-600 shrink-0" />
                            <span>Son</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={downloadingId === clip.id}
                        onClick={() => handleDownloadClip(clip)}
                        aria-label={`Télécharger ${clip.fileName}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                        title="Télécharger l'extrait"
                      >
                        <Download
                          className={`h-4 w-4 ${
                            downloadingId === clip.id ? 'animate-pulse' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                    {formatTime(clip.startSec)} → {formatTime(clip.endSec)} ·{' '}
                    {clip.durationSec.toFixed(1)} s · {formatBytes(clip.blob.size)}
                    {clip.muted ? ' · Son coupé' : ''}
                  </p>

                  <div className="mt-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={editedClipIds[clip.id] ? 'font-semibold text-slate-800' : 'text-slate-500'}>
                        {editedClipIds[clip.id]
                          ? 'Titre personnalisé (sera publié tel quel)'
                          : 'Titre issu du modèle'}
                      </span>
                      {editedClipIds[clip.id] && onResetClipTitle && !isDone && !isUploadingBatch && (
                        <button
                          type="button"
                          onClick={() => onResetClipTitle(clip.id)}
                          className="font-semibold text-red-600 hover:underline"
                        >
                          Utiliser le modèle
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={clip.customTitle}
                      disabled={isUploadingBatch || isDone}
                      maxLength={100}
                      onChange={(e) => onChangeTitle(clip.id, e.target.value)}
                      placeholder="Titre de la vidéo YouTube"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none disabled:opacity-70"
                    />
                  </div>
                </div>

                {isActiveUpload && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                      <span>
                        {clip.uploadStatus === 'adding_to_playlist'
                          ? 'Ajout à la playlist…'
                          : clip.uploadStatus === 'setting_thumbnail'
                          ? 'Application de la vignette…'
                          : 'Envoi vers YouTube…'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {clip.uploadProgress}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-red-600 transition-all duration-150"
                        style={{ width: `${clip.uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {isDone && clip.youtubeVideoId && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                      <span className="flex items-center gap-1.5">
                        <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>
                          Publiée
                          {clip.thumbnailApplied ? ' · Vignette OK' : ''}
                          {clip.addedToPlaylist ? ' · Playlist OK' : ''}
                        </span>
                      </span>
                      <a
                        href={`https://youtu.be/${clip.youtubeVideoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline shrink-0"
                      >
                        <span>Ouvrir</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    {clip.thumbnailWarning && (
                      <p className="text-[11px] leading-snug text-amber-700 px-1">
                        {clip.thumbnailWarning}
                      </p>
                    )}
                  </div>
                )}

                {isError && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span className="truncate">{clip.uploadError || 'Échec de l’envoi'}</span>
                    </span>
                    {onRetrySingleUpload && !isUploadingBatch && (
                      <button
                        type="button"
                        onClick={() => onRetrySingleUpload(clip.id)}
                        className="inline-flex items-center gap-1 font-semibold underline shrink-0"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        <span>Réessayer</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
