import {
  SlicedClip,
  YouTubeChannel,
  YouTubePlaylist,
  YouTubePreset,
  YouTubePrivacy,
} from '../types';
import { captureFrameFromBlob, stripAudioFromBlob } from './videoSlicer';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';
const YT_UPLOAD_BASE = 'https://www.googleapis.com/upload/youtube/v3';

export class YouTubeAuthExpiredError extends Error {
  constructor(message = 'Session Google expirée. Veuillez vous reconnecter.') {
    super(message);
    this.name = 'YouTubeAuthExpiredError';
  }
}

async function parseYouTubeError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    const msg = data?.error?.message;
    if (res.status === 401) {
      return 'Session Google expirée. Veuillez vous reconnecter.';
    }
    if (res.status === 403 && msg?.toLowerCase().includes('quota')) {
      return 'Quota API YouTube dépassé pour aujourd’hui.';
    }
    return msg || `Erreur YouTube (${res.status})`;
  } catch {
    return `Erreur réseau YouTube (${res.status})`;
  }
}

export async function fetchMyChannel(token: string): Promise<YouTubeChannel | null> {
  const res = await fetch(`${YT_API_BASE}/channels?part=snippet&mine=true`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    throw new YouTubeAuthExpiredError();
  }
  if (!res.ok) {
    throw new Error(await parseYouTubeError(res));
  }
  const data = await res.json();
  const item = data?.items?.[0];
  if (!item) return null;
  return {
    id: item.id,
    title: item.snippet?.title ?? 'Chaîne YouTube',
    thumbnailUrl: item.snippet?.thumbnails?.default?.url,
  };
}

export async function fetchMyPlaylists(token: string): Promise<YouTubePlaylist[]> {
  const res = await fetch(
    `${YT_API_BASE}/playlists?part=snippet,status,contentDetails&mine=true&maxResults=50`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (res.status === 401) {
    throw new YouTubeAuthExpiredError();
  }
  if (!res.ok) {
    throw new Error(await parseYouTubeError(res));
  }
  const data = await res.json();
  const items = Array.isArray(data?.items) ? data.items : [];
  return items.map((item: any) => ({
    id: item.id,
    title: item.snippet?.title ?? 'Playlist sans titre',
    itemCount: item.contentDetails?.itemCount ?? 0,
    privacyStatus: item.status?.privacyStatus ?? 'public',
    thumbnailUrl: item.snippet?.thumbnails?.default?.url,
  }));
}

export async function createYouTubePlaylist(
  token: string,
  title: string,
  description: string,
  privacyStatus: YouTubePrivacy
): Promise<YouTubePlaylist> {
  const res = await fetch(`${YT_API_BASE}/playlists?part=snippet,status`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      snippet: {
        title: title.trim(),
        description: description.trim(),
      },
      status: {
        privacyStatus,
      },
    }),
  });
  if (res.status === 401) {
    throw new YouTubeAuthExpiredError();
  }
  if (!res.ok) {
    throw new Error(await parseYouTubeError(res));
  }
  const item = await res.json();
  return {
    id: item.id,
    title: item.snippet?.title ?? title,
    itemCount: 0,
    privacyStatus: item.status?.privacyStatus ?? privacyStatus,
  };
}

function uploadBlobWithProgress(
  uploadUrl: string,
  blob: Blob,
  onProgress: (percent: number) => void
): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', blob.type || 'video/mp4');

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) {
        onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (!parsed?.id) {
            reject(new Error("YouTube n'a pas renvoyé d'identifiant vidéo."));
            return;
          }
          onProgress(100);
          resolve({ id: parsed.id });
        } catch {
          reject(new Error('Réponse YouTube invalide après envoi.'));
        }
      } else if (xhr.status === 401) {
        reject(new YouTubeAuthExpiredError());
      } else {
        let msg = `Échec envoi vidéo (${xhr.status})`;
        try {
          const errJson = JSON.parse(xhr.responseText);
          if (errJson?.error?.message) msg = errJson.error.message;
        } catch {
          // ignore
        }
        reject(new Error(msg));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Erreur réseau pendant le transfert vers YouTube.'));
    };

    xhr.send(blob);
  });
}

export async function addVideoToPlaylist(
  token: string,
  playlistId: string,
  videoId: string
): Promise<void> {
  const res = await fetch(`${YT_API_BASE}/playlistItems?part=snippet`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      snippet: {
        playlistId,
        resourceId: {
          kind: 'youtube#video',
          videoId,
        },
      },
    }),
  });
  if (res.status === 401) {
    throw new YouTubeAuthExpiredError();
  }
  if (!res.ok) {
    throw new Error(await parseYouTubeError(res));
  }
}

export async function setYouTubeVideoThumbnail(
  token: string,
  videoId: string,
  imageBlob: Blob
): Promise<void> {
  const res = await fetch(
    `${YT_UPLOAD_BASE}/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': imageBlob.type || 'image/jpeg',
      },
      body: imageBlob,
    }
  );
  if (res.status === 401) {
    throw new YouTubeAuthExpiredError();
  }
  if (!res.ok) {
    throw new Error(await parseYouTubeError(res));
  }
}

export async function uploadClipAndAddToPlaylist(
  token: string,
  clip: SlicedClip,
  preset: YouTubePreset,
  resolvedTitle: string,
  onStageChange: (
    stage: 'uploading' | 'setting_thumbnail' | 'adding_to_playlist',
    progress: number
  ) => void
): Promise<{
  videoId: string;
  addedToPlaylist: boolean;
  thumbnailApplied: boolean;
  thumbnailWarning?: string;
}> {
  const tags = preset.tagsText
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 30);

  const metadata = {
    snippet: {
      title: resolvedTitle.slice(0, 100),
      description: preset.description,
      tags: tags.length > 0 ? tags : undefined,
      categoryId: preset.categoryId || '22',
    },
    status: {
      privacyStatus: preset.privacyStatus,
      selfDeclaredMadeForKids: preset.madeForKids,
      embeddable: true,
    },
  };

  onStageChange('uploading', 0);

  const uploadBlob = clip.muted
    ? await stripAudioFromBlob(clip.blob, clip.fileName)
    : clip.blob;

  const initRes = await fetch(
    `${YT_UPLOAD_BASE}/videos?uploadType=resumable&part=snippet,status`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(uploadBlob.size),
        'X-Upload-Content-Type': uploadBlob.type || 'video/mp4',
      },
      body: JSON.stringify(metadata),
    }
  );

  if (initRes.status === 401) {
    throw new YouTubeAuthExpiredError();
  }
  if (!initRes.ok) {
    throw new Error(await parseYouTubeError(initRes));
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error("URL d'envoi YouTube manquante dans la réponse.");
  }

  const { id: videoId } = await uploadBlobWithProgress(uploadUrl, uploadBlob, (pct) => {
    onStageChange('uploading', pct);
  });

  let thumbnailApplied = false;
  let thumbnailWarning: string | undefined;

  if (preset.thumbnailMode !== 'auto') {
    onStageChange('setting_thumbnail', 100);
    let thumbBlob = clip.thumbnailBlob;
    if (!thumbBlob) {
      const captured = await captureFrameFromBlob(clip.blob, preset.thumbnailMode);
      thumbBlob = captured.thumbnailBlob;
    }

    if (thumbBlob) {
      try {
        await setYouTubeVideoThumbnail(token, videoId, thumbBlob);
        thumbnailApplied = true;
      } catch (err: any) {
        if (err instanceof YouTubeAuthExpiredError) {
          throw err;
        }
        thumbnailWarning =
          'Vidéo publiée, mais YouTube a refusé la vignette personnalisée (vérifiez que la validation par téléphone est activée sur votre chaîne YouTube).';
      }
    }
  }

  let addedToPlaylist = false;
  if (preset.playlistId) {
    onStageChange('adding_to_playlist', 100);
    await addVideoToPlaylist(token, preset.playlistId, videoId);
    addedToPlaylist = true;
  }

  return { videoId, addedToPlaylist, thumbnailApplied, thumbnailWarning };
}
