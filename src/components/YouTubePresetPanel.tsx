import React, { useState } from 'react';
import {
  ExternalLink,
  ListPlus,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import {
  YouTubeChannel,
  YouTubePlaylist,
  YouTubePreset,
  YouTubePrivacy,
} from '../types';
import { GoogleSignInButton } from './GoogleSignInButton';
import { resolveClipTitle } from '../services/videoSlicer';

interface YouTubePresetPanelProps {
  preset: YouTubePreset;
  onChangePreset: (next: YouTubePreset) => void;
  isConnected: boolean;
  isLoggingIn: boolean;
  channel: YouTubeChannel | null;
  playlists: YouTubePlaylist[];
  isLoadingPlaylists: boolean;
  authError: string | null;
  sourceFileName: string;
  plannedTotal: number;
  firstClipCustomTitle?: string;
  hasCustomTitles?: boolean;
  onApplyTemplateToAll?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshPlaylists: () => void;
  onCreatePlaylist: (title: string, privacy: YouTubePrivacy) => Promise<void>;
}

const YOUTUBE_CATEGORIES = [
  { id: '22', label: 'Personnes et blogs' },
  { id: '24', label: 'Divertissement' },
  { id: '17', label: 'Sport' },
  { id: '20', label: 'Jeux vidéo' },
  { id: '10', label: 'Musique' },
  { id: '27', label: 'Éducation' },
  { id: '28', label: 'Science et technologie' },
  { id: '1', label: 'Cinéma et animation' },
  { id: '2', label: 'Autos et véhicules' },
  { id: '26', label: 'Vie pratique et style' },
];

export const YouTubePresetPanel: React.FC<YouTubePresetPanelProps> = ({
  preset,
  onChangePreset,
  isConnected,
  isLoggingIn,
  channel,
  playlists,
  isLoadingPlaylists,
  authError,
  sourceFileName,
  plannedTotal,
  firstClipCustomTitle,
  hasCustomTitles = false,
  onApplyTemplateToAll,
  onSignIn,
  onSignOut,
  onRefreshPlaylists,
  onCreatePlaylist,
}) => {
  const [showNewPlaylist, setShowNewPlaylist] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [newPlaylistPrivacy, setNewPlaylistPrivacy] =
    useState<YouTubePrivacy>('public');
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [playlistCreateError, setPlaylistCreateError] = useState<string | null>(
    null
  );

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistTitle.trim()) return;
    setIsCreatingPlaylist(true);
    setPlaylistCreateError(null);
    try {
      await onCreatePlaylist(newPlaylistTitle.trim(), newPlaylistPrivacy);
      setNewPlaylistTitle('');
      setShowNewPlaylist(false);
    } catch (err: any) {
      setPlaylistCreateError(
        err?.message || 'Impossible de créer la playlist.'
      );
    } finally {
      setIsCreatingPlaylist(false);
    }
  };

  const insertToken = (token: string) => {
    onChangePreset({
      ...preset,
      titleTemplate: `${preset.titleTemplate}${
        preset.titleTemplate && !preset.titleTemplate.endsWith(' ') ? ' ' : ''
      }${token}`,
    });
  };

  const sampleTitle = resolveClipTitle(
    preset.titleTemplate,
    1,
    Math.max(1, plannedTotal || 10),
    sourceFileName || 'video.mp4'
  );

  const apiDisabledMatch = authError?.match(
    /https:\/\/console\.developers\.google\.com\/apis\/api\/youtube\.googleapis\.com[^\s]*/
  );
  const isApiDisabledError =
    !!authError &&
    (authError.includes('youtube.googleapis.com') ||
      authError.toLowerCase().includes('has not been used in project') ||
      authError.toLowerCase().includes('is disabled'));

  const activationUrl =
    apiDisabledMatch?.[0] ||
    'https://console.developers.google.com/apis/api/youtube.googleapis.com/overview?project=928801217419';

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-base font-bold text-slate-900">Compte YouTube</h2>
        <p className="mt-1 text-xs text-slate-500">
          Connectez votre chaîne une seule fois pour envoyer vos extraits dans une playlist.
        </p>

        {authError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800 space-y-2.5">
            {isApiDisabledError ? (
              <>
                <p className="font-semibold">
                  YouTube Data API v3 n'est pas encore activée sur ce projet Google Cloud.
                </p>
                <p className="text-red-700 leading-relaxed">
                  Ouvrez le lien ci-dessous, cliquez sur <strong>Activer</strong>, attendez 1 à 2 minutes puis réessayez.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <a
                    href={activationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    <span>Activer YouTube Data API v3</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={onRefreshPlaylists}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100/50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Réessayer</span>
                  </button>
                </div>
              </>
            ) : (
              <p className="font-medium">{authError}</p>
            )}
          </div>
        )}

        {!isConnected ? (
          <div className="mt-4">
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={isLoggingIn}
              label={
                isLoggingIn
                  ? 'Connexion en cours…'
                  : 'Se connecter avec Google'
              }
              fullWidth
            />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 border border-slate-200/80">
              <div className="flex items-center gap-3 min-w-0">
                {channel?.thumbnailUrl ? (
                  <img
                    src={channel.thumbnailUrl}
                    alt={channel.title}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-sm font-bold text-white shrink-0">
                    {(channel?.title || 'Y')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {channel?.title || 'Chaîne connectée'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Prêt pour l'envoi YouTube
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Déconnecter</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="playlist-select"
                  className="text-sm font-semibold text-slate-800"
                >
                  Playlist cible
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRefreshPlaylists}
                    disabled={isLoadingPlaylists}
                    aria-label="Actualiser les playlists"
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${isLoadingPlaylists ? 'animate-spin' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewPlaylist((v) => !v)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ListPlus className="h-4 w-4 text-red-600" />
                    <span>Nouvelle</span>
                  </button>
                </div>
              </div>

              <select
                id="playlist-select"
                value={preset.playlistId}
                onChange={(e) => {
                  const id = e.target.value;
                  const found = playlists.find((p) => p.id === id);
                  onChangePreset({
                    ...preset,
                    playlistId: id,
                    playlistTitle: found?.title || '',
                  });
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
              >
                <option value="">
                  {preset.playlistTitle.trim()
                    ? `Créer / utiliser « ${preset.playlistTitle.trim()} »`
                    : 'Aucune playlist (publier uniquement)'}
                </option>
                {playlists.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.title} ({pl.itemCount} vidéos ·{' '}
                    {pl.privacyStatus === 'public'
                      ? 'Publique'
                      : pl.privacyStatus === 'unlisted'
                      ? 'Non répertoriée'
                      : 'Privée'}
                    )
                  </option>
                ))}
              </select>

              {showNewPlaylist && (
                <form
                  onSubmit={handleCreatePlaylist}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                >
                  <p className="text-xs font-semibold text-slate-800">
                    Créer une nouvelle playlist YouTube
                  </p>
                  <input
                    type="text"
                    required
                    value={newPlaylistTitle}
                    onChange={(e) => setNewPlaylistTitle(e.target.value)}
                    placeholder="Nom de la playlist"
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={newPlaylistPrivacy}
                      onChange={(e) =>
                        setNewPlaylistPrivacy(e.target.value as YouTubePrivacy)
                      }
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
                    >
                      <option value="public">Publique</option>
                      <option value="unlisted">Non répertoriée</option>
                      <option value="private">Privée</option>
                    </select>
                    <button
                      type="submit"
                      disabled={isCreatingPlaylist || !newPlaylistTitle.trim()}
                      className="min-h-[40px] rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {isCreatingPlaylist ? 'Création…' : 'Créer'}
                    </button>
                  </div>
                  {playlistCreateError && (
                    <p className="text-xs text-red-600">{playlistCreateError}</p>
                  )}
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Modèle de publication rapide
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Ces paramètres sont mémorisés sur votre appareil et appliqués automatiquement à chaque extrait.
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="preset-playlist-name"
              className="block text-sm font-semibold text-slate-800"
            >
              Nom de la playlist YouTube
            </label>
            {preset.playlistTitle && (
              <button
                type="button"
                onClick={() =>
                  onChangePreset({ ...preset, playlistId: '', playlistTitle: '' })
                }
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Effacer
              </button>
            )}
          </div>
          <input
            id="preset-playlist-name"
            type="text"
            value={preset.playlistTitle}
            onChange={(e) => {
              const title = e.target.value;
              const match = playlists.find(
                (p) => p.title.trim().toLowerCase() === title.trim().toLowerCase()
              );
              onChangePreset({
                ...preset,
                playlistTitle: title,
                playlistId: match ? match.id : '',
              });
            }}
            placeholder="Ex : Mes extraits 10s (créée si inexistante)"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
          />
          {(() => {
            const trimmed = preset.playlistTitle.trim();
            if (!trimmed) {
              return (
                <p className="text-[11px] text-slate-500">
                  Laissez vide pour publier sans ajouter les vidéos à une playlist.
                </p>
              );
            }
            const match = playlists.find(
              (p) => p.title.trim().toLowerCase() === trimmed.toLowerCase()
            );
            if (match) {
              return (
                <p className="text-[11px] font-medium text-emerald-700">
                  Playlist existante trouvée (« {match.title} » · {match.itemCount} vidéos).
                </p>
              );
            }
            return (
              <p className="text-[11px] text-slate-600">
                {isConnected
                  ? `« ${trimmed} » n'existe pas encore sur votre chaîne : elle sera créée automatiquement à la publication.`
                  : `« ${trimmed} » sera sélectionnée si elle existe sur votre chaîne, ou créée automatiquement à la publication.`}
              </p>
            );
          })()}
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-slate-800">
            Visibilité par défaut
          </span>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
            {(
              [
                { value: 'public', label: 'Publique' },
                { value: 'unlisted', label: 'Non répertoriée' },
                { value: 'private', label: 'Privée' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onChangePreset({ ...preset, privacyStatus: opt.value })
                }
                className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                  preset.privacyStatus === opt.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-slate-800">
            Vignette YouTube (miniature)
          </span>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
            {(
              [
                { value: 'first', label: '1ère image' },
                { value: 'last', label: 'Dernière image' },
                { value: 'auto', label: 'Auto YouTube' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onChangePreset({ ...preset, thumbnailMode: opt.value })
                }
                className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  preset.thumbnailMode === opt.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            {preset.thumbnailMode === 'last'
              ? 'La dernière image de chaque extrait sera extraite et définie comme miniature YouTube.'
              : preset.thumbnailMode === 'first'
              ? 'La première image de chaque extrait sera extraite et définie comme miniature YouTube.'
              : 'YouTube choisira automatiquement une image de la vidéo.'}
          </p>
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-semibold text-slate-800">
            Audience (tout âge / enfants)
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onChangePreset({ ...preset, madeForKids: false })}
              className={`min-h-[48px] rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                !preset.madeForKids
                  ? 'border-red-600 bg-red-50/60 text-slate-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="text-xs font-bold">
                Tout public (standard)
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Non conçue pour les enfants — commentaires et playlists actifs.
              </div>
            </button>
            <button
              type="button"
              onClick={() => onChangePreset({ ...preset, madeForKids: true })}
              className={`min-h-[48px] rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                preset.madeForKids
                  ? 'border-red-600 bg-red-50/60 text-slate-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="text-xs font-bold">
                Conçue pour les enfants
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                Contenu destiné aux mineurs (COPPA).
              </div>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="title-template"
            className="block text-sm font-semibold text-slate-800"
          >
            Modèle de titre automatique
          </label>
          <input
            id="title-template"
            type="text"
            value={preset.titleTemplate}
            onChange={(e) =>
              onChangePreset({ ...preset, titleTemplate: e.target.value })
            }
            placeholder="Extrait {index}/{total} — {filename}"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {['{index}', '{total}', '{filename}', '{date}'].map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => insertToken(tok)}
                className="min-h-[32px] rounded-md border border-slate-200 bg-slate-50 px-2 font-mono text-xs text-slate-700 hover:bg-slate-100"
              >
                +{tok}
              </button>
            ))}
          </div>
          <div className="space-y-1 text-xs text-slate-500">
            <p>
              Aperçu du modèle (extrait 1) :{' '}
              <span className="font-medium text-slate-800">{sampleTitle}</span>
            </p>
            {firstClipCustomTitle && firstClipCustomTitle !== sampleTitle && (
              <p className="text-slate-700">
                Titre personnalisé actuel sur l'extrait 1 :{' '}
                <span className="font-semibold text-slate-900">
                  {firstClipCustomTitle}
                </span>
              </p>
            )}
            {hasCustomTitles && onApplyTemplateToAll && (
              <button
                type="button"
                onClick={onApplyTemplateToAll}
                className="pt-1 font-semibold text-red-600 hover:underline"
              >
                Appliquer ce modèle à tous les extraits (écraser les titres modifiés)
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="yt-description"
            className="block text-sm font-semibold text-slate-800"
          >
            Description commune
          </label>
          <textarea
            id="yt-description"
            rows={2}
            value={preset.description}
            onChange={(e) =>
              onChangePreset({ ...preset, description: e.target.value })
            }
            placeholder="Description ajoutée à chaque vidéo publiée..."
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="yt-tags"
              className="block text-xs font-semibold text-slate-700"
            >
              Tags (séparés par virgule)
            </label>
            <input
              id="yt-tags"
              type="text"
              value={preset.tagsText}
              onChange={(e) =>
                onChangePreset({ ...preset, tagsText: e.target.value })
              }
              placeholder="sport, extrait, rush"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="yt-category"
              className="block text-xs font-semibold text-slate-700"
            >
              Catégorie YouTube
            </label>
            <select
              id="yt-category"
              value={preset.categoryId}
              onChange={(e) =>
                onChangePreset({ ...preset, categoryId: e.target.value })
              }
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
            >
              {YOUTUBE_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </section>
  );
};
