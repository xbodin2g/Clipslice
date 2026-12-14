import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Film,
  Scissors,
  Sliders,
  UploadCloud,
  WifiOff,
} from 'lucide-react';
import {
  SliceConfig,
  SlicedClip,
  VideoSource,
  YouTubeChannel,
  YouTubePlaylist,
  YouTubePreset,
  YouTubePrivacy,
} from './types';
import {
  captureFrameFromBlob,
  computeSegments,
  probeVideoFile,
  resolveClipTitle,
  sliceVideoIntoClips,
} from './services/videoSlicer';
import {
  getAccessToken,
  initYouTubeAuth,
  signInWithYouTube,
  signOutYouTube,
} from './services/youtubeAuth';
import {
  createYouTubePlaylist,
  fetchMyChannel,
  fetchMyPlaylists,
  uploadClipAndAddToPlaylist,
  YouTubeAuthExpiredError,
} from './services/youtubeApi';
import { SliceWorkspace } from './components/SliceWorkspace';
import { ClipPreviewList } from './components/ClipPreviewList';
import { YouTubePresetPanel } from './components/YouTubePresetPanel';
import { PublishConfirmModal } from './components/PublishConfirmModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { AuthErrorBanner } from './components/AuthErrorBanner';

type MobileTab = 'slice' | 'preview' | 'preset' | 'publish';

const PRESET_STORAGE_KEY = 'clipslice_yt_preset_v1';
const CONFIG_STORAGE_KEY = 'clipslice_slice_config_v1';

const DEFAULT_PRESET: YouTubePreset = {
  titleTemplate: 'Extrait {index}/{total} — {filename}',
  description: '',
  tagsText: '',
  privacyStatus: 'public',
  madeForKids: false,
  categoryId: '22',
  playlistId: '',
  playlistTitle: '',
  thumbnailMode: 'last',
};

const DEFAULT_CONFIG: SliceConfig = {
  mode: 'interval',
  intervalSeconds: 10,
  partsCount: 10,
  includeRemainder: true,
  precision: 'accurate',
};

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export default function App() {
  const [mobileTab, setMobileTab] = useState<MobileTab>('slice');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Video slicing state
  const [source, setSource] = useState<VideoSource | null>(null);
  const [config, setConfig] = useState<SliceConfig>(() =>
    loadStoredJson(CONFIG_STORAGE_KEY, DEFAULT_CONFIG)
  );
  const [clips, setClips] = useState<SlicedClip[]>([]);
  const [editedClipIds, setEditedClipIds] = useState<Record<string, boolean>>({});
  const [isSlicing, setIsSlicing] = useState(false);
  const [sliceProgress, setSliceProgress] = useState<{
    current: number;
    total: number;
    message: string;
  } | null>(null);
  const [sliceError, setSliceError] = useState<string | null>(null);
  const sliceAbortRef = useRef<AbortController | null>(null);

  // YouTube Auth & API state
  const [preset, setPreset] = useState<YouTubePreset>(() =>
    loadStoredJson(PRESET_STORAGE_KEY, DEFAULT_PRESET)
  );
  const [isConnected, setIsConnected] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [channel, setChannel] = useState<YouTubeChannel | null>(null);
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([]);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(false);

  // Batch upload state
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isUploadingBatch, setIsUploadingBatch] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  // Desktop section refs for smooth scrolling
  const sliceSectionRef = useRef<HTMLDivElement | null>(null);
  const previewSectionRef = useRef<HTMLDivElement | null>(null);
  const presetSectionRef = useRef<HTMLDivElement | null>(null);
  const publishSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(preset));
    } catch {
      // ignore storage quota errors
    }
  }, [preset]);

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const loadYouTubeAccountData = useCallback(async (token: string) => {
    setIsLoadingPlaylists(true);
    setAuthError(null);
    try {
      const [ch, pls] = await Promise.all([
        fetchMyChannel(token),
        fetchMyPlaylists(token),
      ]);
      setChannel(ch);
      setPlaylists(pls);
      setIsConnected(true);
      setPreset((prev) => {
        const desired = prev.playlistTitle.trim().toLowerCase();
        if (!desired) return prev;
        const matched = pls.find((p) => p.title.trim().toLowerCase() === desired);
        if (matched && matched.id !== prev.playlistId) {
          return { ...prev, playlistId: matched.id, playlistTitle: matched.title };
        }
        if (!matched && prev.playlistId) {
          return { ...prev, playlistId: '' };
        }
        return prev;
      });
    } catch (err: any) {
      if (err instanceof YouTubeAuthExpiredError) {
        setIsConnected(false);
        setAuthError(err.message);
      } else {
        setAuthError(
          err?.message || 'Impossible de charger votre chaîne YouTube.'
        );
      }
    } finally {
      setIsLoadingPlaylists(false);
    }
  }, []);

  useEffect(() => {
    const unsub = initYouTubeAuth(
      (_user, token) => {
        setIsConnected(true);
        loadYouTubeAccountData(token);
      },
      () => {
        setIsConnected(false);
        setChannel(null);
      }
    );
    return () => unsub();
  }, [loadYouTubeAccountData]);

  // Keep latest source/clips in refs so object URLs are only revoked on unmount or explicit replacement
  const sourceRef = useRef<VideoSource | null>(null);
  const clipsRef = useRef<SlicedClip[]>([]);
  sourceRef.current = source;
  clipsRef.current = clips;

  useEffect(() => {
    return () => {
      if (sourceRef.current?.url) {
        URL.revokeObjectURL(sourceRef.current.url);
      }
      clipsRef.current.forEach((c) => URL.revokeObjectURL(c.url));
    };
  }, []);

  // Sync unedited clip titles & refresh thumbnails when template or thumbnailMode changes
  const handlePresetChange = async (next: YouTubePreset) => {
    setPreset(next);
    if (next.titleTemplate !== preset.titleTemplate && clips.length > 0 && source) {
      setClips((prev) =>
        prev.map((c) =>
          editedClipIds[c.id] || c.uploadStatus === 'done'
            ? c
            : {
                ...c,
                customTitle: resolveClipTitle(
                  next.titleTemplate,
                  c.index,
                  c.total,
                  source.name
                ),
              }
        )
      );
    }

    if (next.thumbnailMode !== preset.thumbnailMode && clipsRef.current.length > 0) {
      const currentClips = clipsRef.current;
      for (const clip of currentClips) {
        const captured = await captureFrameFromBlob(clip.blob, next.thumbnailMode);
        if (captured.ok) {
          setClips((prev) =>
            prev.map((c) =>
              c.id === clip.id
                ? {
                    ...c,
                    thumbnailUrl: captured.thumbnailUrl,
                    thumbnailBlob: captured.thumbnailBlob,
                  }
                : c
            )
          );
        }
      }
    }
  };

  const handleSelectFile = async (file: File) => {
    setSliceError(null);
    try {
      const probed = await probeVideoFile(file);
      if (source?.url) URL.revokeObjectURL(source.url);
      clips.forEach((c) => URL.revokeObjectURL(c.url));
      setClips([]);
      setEditedClipIds({});
      setSource(probed);

      // Auto-suggest accurate mode if user slices <= 2s intervals or 10 parts on <= 20s video
      if (probed.duration <= 20 && config.mode === 'parts' && config.partsCount >= 5) {
        setConfig((prev) => ({ ...prev, precision: 'accurate' }));
      }
    } catch (err: any) {
      setSliceError(err?.message || 'Impossible de charger cette vidéo.');
    }
  };

  const handleClearSource = () => {
    if (source?.url) URL.revokeObjectURL(source.url);
    clips.forEach((c) => URL.revokeObjectURL(c.url));
    setSource(null);
    setClips([]);
    setEditedClipIds({});
    setSliceError(null);
  };

  const handleStartSlice = async () => {
    if (!source) return;
    setSliceError(null);
    setBatchError(null);
    setIsSlicing(true);
    const controller = new AbortController();
    sliceAbortRef.current = controller;

    try {
      const generated = await sliceVideoIntoClips(
        source,
        config,
        preset.titleTemplate,
        preset.thumbnailMode,
        (info) => setSliceProgress(info),
        controller.signal
      );
      clips.forEach((c) => URL.revokeObjectURL(c.url));
      setClips(generated);
      setEditedClipIds({});
      setMobileTab('preview');
    } catch (err: any) {
      if (err?.message !== 'Découpage annulé.') {
        setSliceError(
          err?.message || 'Erreur lors de la découpe de la vidéo.'
        );
      }
    } finally {
      setIsSlicing(false);
      setSliceProgress(null);
      sliceAbortRef.current = null;
    }
  };

  const handleCancelSlice = () => {
    sliceAbortRef.current?.abort();
  };

  const handleToggleClip = (id: string) => {
    setClips((prev) =>
      prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c))
    );
  };

  const handleSelectAll = (selected: boolean) => {
    setClips((prev) =>
      prev.map((c) =>
        c.uploadStatus === 'done' ? c : { ...c, selected }
      )
    );
  };

  const handleToggleMute = (id: string) => {
    setClips((prev) =>
      prev.map((c) =>
        c.id === id && c.uploadStatus !== 'done'
          ? { ...c, muted: !c.muted }
          : c
      )
    );
  };

  const handleToggleMuteAll = (muted: boolean) => {
    setClips((prev) =>
      prev.map((c) =>
        c.uploadStatus === 'done' ? c : { ...c, muted }
      )
    );
  };

  const handleChangeClipTitle = (id: string, title: string) => {
    setEditedClipIds((prev) => ({ ...prev, [id]: true }));
    setClips((prev) =>
      prev.map((c) => (c.id === id ? { ...c, customTitle: title } : c))
    );
  };

  const handleResetClipTitle = (id: string) => {
    if (!source) return;
    setEditedClipIds((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setClips((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              customTitle: resolveClipTitle(
                preset.titleTemplate,
                c.index,
                c.total,
                source.name
              ),
            }
          : c
      )
    );
  };

  const handleApplyTemplateToAll = () => {
    if (!source) return;
    setEditedClipIds({});
    setClips((prev) =>
      prev.map((c) =>
        c.uploadStatus === 'done'
          ? c
          : {
              ...c,
              customTitle: resolveClipTitle(
                preset.titleTemplate,
                c.index,
                c.total,
                source.name
              ),
            }
      )
    );
  };

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const res = await signInWithYouTube();
      if (res?.accessToken) {
        await loadYouTubeAccountData(res.accessToken);
      }
    } catch (err: any) {
      setAuthError(
        err?.message || 'Connexion Google annulée ou impossible.'
      );
      setMobileTab((curr) => (curr === 'publish' ? 'publish' : 'preset'));
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutYouTube();
    setIsConnected(false);
    setChannel(null);
    setPlaylists([]);
  };

  const handleRefreshPlaylists = async () => {
    const token = getAccessToken();
    if (!token) {
      setIsConnected(false);
      return;
    }
    await loadYouTubeAccountData(token);
  };

  const handleCreatePlaylist = async (
    title: string,
    privacy: YouTubePrivacy
  ) => {
    const token = getAccessToken();
    if (!token) {
      throw new YouTubeAuthExpiredError();
    }
    const created = await createYouTubePlaylist(token, title, '', privacy);
    setPlaylists((prev) => [created, ...prev]);
    setPreset((prev) => ({
      ...prev,
      playlistId: created.id,
      playlistTitle: created.title,
    }));
  };

  const pendingClips = useMemo(
    () =>
      clips.filter((c) => c.selected && c.uploadStatus !== 'done'),
    [clips]
  );

  const publishedCount = useMemo(
    () => clips.filter((c) => c.uploadStatus === 'done').length,
    [clips]
  );

  const uploadSingleClip = async (
    clip: SlicedClip,
    token: string,
    effectivePreset: YouTubePreset
  ) => {
    setClips((prev) =>
      prev.map((c) =>
        c.id === clip.id
          ? { ...c, uploadStatus: 'uploading', uploadProgress: 0, uploadError: undefined }
          : c
      )
    );

    try {
      const res = await uploadClipAndAddToPlaylist(
        token,
        clip,
        effectivePreset,
        clip.customTitle || `Extrait ${clip.index}/${clip.total}`,
        (stage, progress) => {
          setClips((prev) =>
            prev.map((c) =>
              c.id === clip.id
                ? { ...c, uploadStatus: stage, uploadProgress: progress }
                : c
            )
          );
        }
      );

      setClips((prev) =>
        prev.map((c) =>
          c.id === clip.id
            ? {
                ...c,
                uploadStatus: 'done',
                uploadProgress: 100,
                youtubeVideoId: res.videoId,
                addedToPlaylist: res.addedToPlaylist,
                thumbnailApplied: res.thumbnailApplied,
                thumbnailWarning: res.thumbnailWarning,
              }
            : c
        )
      );
    } catch (err: any) {
      setClips((prev) =>
        prev.map((c) =>
          c.id === clip.id
            ? {
                ...c,
                uploadStatus: 'error',
                uploadError: err?.message || 'Erreur lors de la publication',
              }
            : c
        )
      );
      if (err instanceof YouTubeAuthExpiredError) {
        setIsConnected(false);
        setAuthError(err.message);
        throw err;
      }
    }
  };

  const resolvePlaylistBeforeUpload = async (
    token: string
  ): Promise<YouTubePreset> => {
    const desiredTitle = preset.playlistTitle.trim();
    if (!desiredTitle) {
      return { ...preset, playlistId: '' };
    }

    const existing = playlists.find(
      (p) =>
        (preset.playlistId && p.id === preset.playlistId) ||
        p.title.trim().toLowerCase() === desiredTitle.toLowerCase()
    );

    if (existing) {
      const synced = {
        ...preset,
        playlistId: existing.id,
        playlistTitle: existing.title,
      };
      setPreset(synced);
      return synced;
    }

    const created = await createYouTubePlaylist(
      token,
      desiredTitle,
      '',
      preset.privacyStatus
    );
    setPlaylists((prev) => [created, ...prev]);
    const updated = {
      ...preset,
      playlistId: created.id,
      playlistTitle: created.title,
    };
    setPreset(updated);
    return updated;
  };

  const handleConfirmBatchUpload = async () => {
    setShowConfirmModal(false);
    const token = getAccessToken();
    if (!token) {
      setIsConnected(false);
      setAuthError('Veuillez vous connecter à Google avant de publier.');
      return;
    }

    setBatchError(null);
    setIsUploadingBatch(true);

    try {
      const effectivePreset = await resolvePlaylistBeforeUpload(token);
      for (const clip of pendingClips) {
        await uploadSingleClip(clip, token, effectivePreset);
      }
    } catch (err: any) {
      if (err instanceof YouTubeAuthExpiredError) {
        setIsConnected(false);
        setAuthError(err.message);
      }
      setBatchError(
        err?.message || 'La publication en lot a été interrompue.'
      );
    } finally {
      setIsUploadingBatch(false);
    }
  };

  const handleRetrySingleUpload = async (clipId: string) => {
    const token = getAccessToken();
    if (!token) {
      setIsConnected(false);
      setAuthError('Reconnectez votre compte Google pour réessayer.');
      return;
    }
    const target = clips.find((c) => c.id === clipId);
    if (!target) return;
    setIsUploadingBatch(true);
    try {
      const effectivePreset = await resolvePlaylistBeforeUpload(token);
      await uploadSingleClip(target, token, effectivePreset);
    } catch {
      // handled per-clip
    } finally {
      setIsUploadingBatch(false);
    }
  };

  const plannedTotal = source
    ? computeSegments(source.duration, config).length
    : config.mode === 'parts'
    ? config.partsCount
    : 10;

  const scrollToSection = (ref: React.RefObject<HTMLDivElement | null>) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderPublishSummaryCard = () => (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Publication en lot sur YouTube
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Tous les extraits cochés seront envoyés avec vos paramètres par défaut.
          </p>
        </div>
        {publishedCount > 0 && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 tabular-nums shrink-0">
            <CheckCircle2 className="h-4 w-4" />
            {publishedCount}/{clips.length}
          </span>
        )}
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Hors connexion — la découpe reste disponible, mais l'envoi YouTube nécessite internet.
          </span>
        </div>
      )}

      {!isConnected ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium text-slate-700">
            Connectez votre compte Google pour choisir une playlist et publier vos extraits.
          </p>
          <AuthErrorBanner error={authError} onRetry={handleSignIn} />
          <GoogleSignInButton
            onClick={handleSignIn}
            disabled={isLoggingIn}
            label={
              isLoggingIn ? 'Connexion en cours…' : 'Se connecter avec Google'
            }
            fullWidth
          />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-slate-700 space-y-1 border border-slate-200/80">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Chaîne</span>
              <span className="font-semibold text-slate-900 truncate">
                {channel?.title || 'Connectée'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Playlist</span>
              <span className="font-semibold text-slate-900 truncate">
                {preset.playlistTitle.trim()
                  ? `${preset.playlistTitle.trim()}${
                      preset.playlistId ? '' : ' (sera créée)'
                    }`
                  : 'Aucune'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Paramètres</span>
              <span className="font-semibold text-slate-900">
                {preset.privacyStatus === 'public'
                  ? 'Publique'
                  : preset.privacyStatus === 'unlisted'
                  ? 'Non répertoriée'
                  : 'Privée'}{' '}
                · {preset.madeForKids ? 'Enfants' : 'Tout public'} ·{' '}
                {preset.thumbnailMode === 'last'
                  ? 'Dernière image'
                  : preset.thumbnailMode === 'first'
                  ? '1ère image'
                  : 'Auto'}
              </span>
            </div>
          </div>

          {pendingClips.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
              <p className="text-[11px] font-semibold text-slate-500">
                Titres qui seront publiés ({pendingClips.length})
              </p>
              <ul className="mt-1.5 max-h-28 space-y-1 overflow-y-auto text-xs text-slate-800">
                {pendingClips.map((c) => (
                  <li key={c.id} className="truncate font-mono text-[11px] tabular-nums">
                    {String(c.index).padStart(2, '0')}. {c.customTitle || `Extrait ${c.index}/${c.total}`}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {batchError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {batchError}
            </div>
          )}

          <button
            type="button"
            disabled={
              !isOnline ||
              isUploadingBatch ||
              pendingClips.length === 0
            }
            onClick={() => setShowConfirmModal(true)}
            className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            <UploadCloud className="h-4 w-4" />
            <span>
              {isUploadingBatch
                ? 'Publication en cours…'
                : pendingClips.length > 0
                ? `Publier sur YouTube (${pendingClips.length} vidéo${
                    pendingClips.length > 1 ? 's' : ''
                  })`
                : clips.length > 0 && publishedCount === clips.length
                ? 'Toutes les vidéos sont publiées'
                : 'Aucun extrait sélectionné'}
            </span>
          </button>
        </div>
      )}
    </section>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 pb-24 lg:pb-12">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            ClipSlice
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => scrollToSection(sliceSectionRef)}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Découpe
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(previewSectionRef)}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Aperçus
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(presetSectionRef)}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Modèle YouTube
            </button>
            <button
              type="button"
              onClick={() => scrollToSection(publishSectionRef)}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Publication
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            {!isConnected ? (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={isLoggingIn}
                className="min-h-[40px] rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {isLoggingIn ? 'Connexion…' : 'Connexion YouTube'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileTab('preset');
                  scrollToSection(presetSectionRef);
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate">
                  {channel?.title || 'YouTube OK'}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-8">
        {/* Hero strip */}
        <div className="mb-6 flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Découpe rapide &amp; playlist YouTube
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Découpez une vidéo par intervalles réguliers, vérifiez chaque extrait et publiez en un lot depuis votre téléphone.
            </p>
          </div>
          {clips.length > 0 && (
            <p className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {clips.length} extraits prêts · {publishedCount} publiés
            </p>
          )}
        </div>

        {/* Desktop 2-Column Studio */}
        <div className="hidden lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
          <div className="lg:col-span-5 space-y-6">
            <div ref={sliceSectionRef}>
              <SliceWorkspace
                source={source}
                config={config}
                isSlicing={isSlicing}
                sliceProgress={sliceProgress}
                sliceError={sliceError}
                onSelectFile={handleSelectFile}
                onClearSource={handleClearSource}
                onChangeConfig={setConfig}
                onStartSlice={handleStartSlice}
                onCancelSlice={handleCancelSlice}
              />
            </div>

            <div ref={presetSectionRef}>
              <YouTubePresetPanel
                preset={preset}
                onChangePreset={handlePresetChange}
                isConnected={isConnected}
                isLoggingIn={isLoggingIn}
                channel={channel}
                playlists={playlists}
                isLoadingPlaylists={isLoadingPlaylists}
                authError={authError}
                sourceFileName={source?.name || ''}
                plannedTotal={plannedTotal}
                firstClipCustomTitle={clips[0]?.customTitle}
                hasCustomTitles={Object.keys(editedClipIds).length > 0}
                onApplyTemplateToAll={handleApplyTemplateToAll}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onRefreshPlaylists={handleRefreshPlaylists}
                onCreatePlaylist={handleCreatePlaylist}
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div ref={publishSectionRef}>{renderPublishSummaryCard()}</div>
            <div ref={previewSectionRef}>
              <ClipPreviewList
                clips={clips}
                editedClipIds={editedClipIds}
                isUploadingBatch={isUploadingBatch}
                onToggleClip={handleToggleClip}
                onSelectAll={handleSelectAll}
                onToggleMute={handleToggleMute}
                onToggleMuteAll={handleToggleMuteAll}
                onChangeTitle={handleChangeClipTitle}
                onResetClipTitle={handleResetClipTitle}
                onRetrySingleUpload={handleRetrySingleUpload}
              />
            </div>
          </div>
        </div>

        {/* Mobile Tabbed View */}
        <div className="lg:hidden space-y-5">
          {mobileTab === 'slice' && (
            <SliceWorkspace
              source={source}
              config={config}
              isSlicing={isSlicing}
              sliceProgress={sliceProgress}
              sliceError={sliceError}
              onSelectFile={handleSelectFile}
              onClearSource={handleClearSource}
              onChangeConfig={setConfig}
              onStartSlice={handleStartSlice}
              onCancelSlice={handleCancelSlice}
            />
          )}

          {mobileTab === 'preview' && (
            <ClipPreviewList
              clips={clips}
              editedClipIds={editedClipIds}
              isUploadingBatch={isUploadingBatch}
              onToggleClip={handleToggleClip}
              onSelectAll={handleSelectAll}
              onToggleMute={handleToggleMute}
              onToggleMuteAll={handleToggleMuteAll}
              onChangeTitle={handleChangeClipTitle}
              onResetClipTitle={handleResetClipTitle}
              onRetrySingleUpload={handleRetrySingleUpload}
              onGoToSlice={() => setMobileTab('slice')}
            />
          )}

          {mobileTab === 'preset' && (
            <YouTubePresetPanel
              preset={preset}
              onChangePreset={handlePresetChange}
              isConnected={isConnected}
              isLoggingIn={isLoggingIn}
              channel={channel}
              playlists={playlists}
              isLoadingPlaylists={isLoadingPlaylists}
              authError={authError}
              sourceFileName={source?.name || ''}
              plannedTotal={plannedTotal}
              firstClipCustomTitle={clips[0]?.customTitle}
              hasCustomTitles={Object.keys(editedClipIds).length > 0}
              onApplyTemplateToAll={handleApplyTemplateToAll}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onRefreshPlaylists={handleRefreshPlaylists}
              onCreatePlaylist={handleCreatePlaylist}
            />
          )}

          {mobileTab === 'publish' && (
            <div className="space-y-5">
              {renderPublishSummaryCard()}
              {clips.length > 0 && (
                <ClipPreviewList
                  clips={clips}
                  editedClipIds={editedClipIds}
                  isUploadingBatch={isUploadingBatch}
                  onToggleClip={handleToggleClip}
                  onSelectAll={handleSelectAll}
                  onToggleMute={handleToggleMute}
                  onToggleMuteAll={handleToggleMuteAll}
                  onChangeTitle={handleChangeClipTitle}
                  onResetClipTitle={handleResetClipTitle}
                  onRetrySingleUpload={handleRetrySingleUpload}
                  onGoToSlice={() => setMobileTab('slice')}
                />
              )}
            </div>
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation */}
      <nav
        aria-label="Navigation principale"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden pb-safe"
      >
        <div className="grid h-16 grid-cols-4 items-center">
          <button
            type="button"
            onClick={() => setMobileTab('slice')}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              mobileTab === 'slice' ? 'text-red-600' : 'text-slate-500'
            }`}
          >
            <Scissors className="h-5 w-5" />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
              Découpe
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('preview')}
            className={`relative flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              mobileTab === 'preview' ? 'text-red-600' : 'text-slate-500'
            }`}
          >
            <Film className="h-5 w-5" />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
              Aperçus{clips.length > 0 ? ` (${clips.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('preset')}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              mobileTab === 'preset' ? 'text-red-600' : 'text-slate-500'
            }`}
          >
            <Sliders className="h-5 w-5" />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
              Modèle
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('publish')}
            className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
              mobileTab === 'publish' ? 'text-red-600' : 'text-slate-500'
            }`}
          >
            <UploadCloud className="h-5 w-5" />
            <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
              Publier{pendingClips.length > 0 ? ` (${pendingClips.length})` : ''}
            </span>
          </button>
        </div>
      </nav>

      {/* Mandatory Confirmation Modal before YouTube Upload */}
      <PublishConfirmModal
        isOpen={showConfirmModal}
        clipsToPublish={pendingClips}
        preset={preset}
        onCancel={() => setShowConfirmModal(false)}
        onConfirm={handleConfirmBatchUpload}
      />
    </div>
  );
}
