import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { SliceConfig, SlicedClip, ThumbnailMode, VideoSource } from '../types';

export interface PlannedSegment {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
}

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadingPromise: Promise<FFmpeg> | null = null;

export async function loadFFmpeg(onStatus?: (msg: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (ffmpegLoadingPromise) {
    return ffmpegLoadingPromise;
  }

  ffmpegLoadingPromise = (async () => {
    onStatus?.('Chargement du moteur vidéo...');
    const ff = new FFmpeg();
    const coreURL = await toBlobURL(
      new URL('ffmpeg/ffmpeg-core.js', document.baseURI).href,
      'text/javascript'
    );
    const wasmURL = await toBlobURL(
      new URL('ffmpeg/ffmpeg-core.wasm', document.baseURI).href,
      'application/wasm'
    );
    await ff.load({ coreURL, wasmURL });
    ffmpegInstance = ff;
    return ff;
  })();

  try {
    return await ffmpegLoadingPromise;
  } catch (err) {
    ffmpegLoadingPromise = null;
    throw err;
  }
}

export function computeSegments(duration: number, config: SliceConfig): PlannedSegment[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];

  const segments: PlannedSegment[] = [];

  if (config.mode === 'parts') {
    const parts = Math.max(1, Math.min(100, Math.round(config.partsCount)));
    const step = duration / parts;
    for (let i = 0; i < parts; i++) {
      const start = i * step;
      const end = i === parts - 1 ? duration : (i + 1) * step;
      segments.push({
        index: i + 1,
        startSec: Number(start.toFixed(3)),
        endSec: Number(end.toFixed(3)),
        durationSec: Number((end - start).toFixed(3)),
      });
    }
    return segments;
  }

  const interval = Math.max(0.5, config.intervalSeconds);
  let start = 0;
  let idx = 1;
  while (start < duration - 0.05 && idx <= 200) {
    const end = Math.min(duration, start + interval);
    const segDur = end - start;
    if (!config.includeRemainder && segDur < interval - 0.05) {
      break;
    }
    if (segDur >= 0.2) {
      segments.push({
        index: idx,
        startSec: Number(start.toFixed(3)),
        endSec: Number(end.toFixed(3)),
        durationSec: Number(segDur.toFixed(3)),
      });
      idx++;
    }
    start += interval;
  }
  return segments;
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.round((safe - Math.floor(safe)) * 10);
  if (tenths > 0 && tenths < 10 && safe < 60) {
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function resolveClipTitle(
  template: string,
  index: number,
  total: number,
  sourceName: string
): string {
  const cleanName = sourceName.replace(/\.[^.]+$/, '');
  const now = new Date();
  const dateStr = now.toLocaleDateString('fr-FR');
  const padIndex = String(index).padStart(String(total).length >= 2 ? 2 : 1, '0');
  const raw = template.trim() || 'Extrait {index}/{total} — {filename}';
  return raw
    .replace(/\{index\}/gi, padIndex)
    .replace(/\{total\}/gi, String(total))
    .replace(/\{filename\}/gi, cleanName)
    .replace(/\{date\}/gi, dateStr)
    .slice(0, 100);
}

export function probeVideoFile(file: File): Promise<VideoSource> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
    };

    video.onloadedmetadata = () => {
      cleanup();
      if (!Number.isFinite(video.duration) || video.duration <= 0) {
        URL.revokeObjectURL(url);
        reject(new Error('Impossible de lire la durée de cette vidéo.'));
        return;
      }
      resolve({
        file,
        url,
        name: file.name,
        duration: video.duration,
        width: video.videoWidth || 1080,
        height: video.videoHeight || 1920,
        sizeBytes: file.size,
      });
    };

    video.onerror = () => {
      cleanup();
      URL.revokeObjectURL(url);
      reject(new Error('Format vidéo non pris en charge par votre navigateur.'));
    };

    video.src = url;
  });
}

export function captureFrameFromBlob(
  blob: Blob,
  mode: ThumbnailMode = 'last',
  maxSide = 1280
): Promise<{
  ok: boolean;
  duration: number;
  thumbnailUrl?: string;
  thumbnailBlob?: Blob;
}> {
  return new Promise((resolve) => {
    if (blob.size < 1024) {
      resolve({ ok: false, duration: 0 });
      return;
    }

    const tempUrl = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (res: {
      ok: boolean;
      duration: number;
      thumbnailUrl?: string;
      thumbnailBlob?: Blob;
    }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(tempUrl);
      resolve(res);
    };

    const timer = window.setTimeout(() => {
      finish({ ok: false, duration: 0 });
    }, 4500);

    const captureFrame = () => {
      const hasVideo =
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        Number.isFinite(video.duration) &&
        video.duration > 0.1;

      if (!hasVideo) {
        finish({ ok: false, duration: video.duration || 0 });
        return;
      }

      try {
        const scale = Math.min(
          1,
          maxSide / Math.max(video.videoWidth, video.videoHeight)
        );
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(2, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(2, Math.round(video.videoHeight * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.86);
          canvas.toBlob(
            (imgBlob) => {
              finish({
                ok: true,
                duration: video.duration,
                thumbnailUrl,
                thumbnailBlob: imgBlob || undefined,
              });
            },
            'image/jpeg',
            0.9
          );
          return;
        }
      } catch {
        // ignore canvas error, video itself is still valid
      }

      finish({ ok: true, duration: video.duration });
    };

    video.onloadeddata = () => {
      if (
        video.videoWidth === 0 ||
        video.videoHeight === 0 ||
        !Number.isFinite(video.duration) ||
        video.duration <= 0.1
      ) {
        finish({ ok: false, duration: video.duration || 0 });
        return;
      }

      let targetSeek = 0.02;
      if (mode === 'last') {
        targetSeek = Math.max(0, video.duration - 0.06);
      } else if (mode === 'auto') {
        targetSeek = Math.min(0.15, video.duration * 0.15);
      } else {
        // 'first'
        targetSeek = Math.min(0.03, video.duration * 0.02);
      }

      if (targetSeek > 0.01) {
        video.onseeked = captureFrame;
        video.currentTime = targetSeek;
      } else {
        captureFrame();
      }
    };

    video.onerror = () => {
      finish({ ok: false, duration: 0 });
    };

    video.src = tempUrl;
  });
}

function getInputExt(fileName: string): string {
  const match = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : 'mp4';
}

async function readUint8AndDelete(
  ff: FFmpeg,
  fileName: string
): Promise<Uint8Array<ArrayBuffer>> {
  const rawData = await ff.readFile(fileName);
  try {
    await ff.deleteFile(fileName);
  } catch {
    // ignore cleanup error
  }
  const sourceBytes =
    rawData instanceof Uint8Array
      ? rawData
      : new TextEncoder().encode(String(rawData));
  const copy = new Uint8Array(new ArrayBuffer(sourceBytes.byteLength));
  copy.set(sourceBytes);
  return copy;
}

async function runAccurateEncode(
  ff: FFmpeg,
  inputName: string,
  startStr: string,
  durStr: string,
  outName: string,
  seekAfterInput: boolean
): Promise<number> {
  const seekArgs = seekAfterInput
    ? ['-i', inputName, '-ss', startStr]
    : ['-ss', startStr, '-i', inputName];

  return ff.exec([
    ...seekArgs,
    '-t',
    durStr,
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-pix_fmt',
    'yuv420p',
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-crf',
    '22',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    '-y',
    outName,
  ]);
}

export async function sliceVideoIntoClips(
  source: VideoSource,
  config: SliceConfig,
  titleTemplate: string,
  thumbnailMode: ThumbnailMode,
  onProgress: (info: { current: number; total: number; message: string }) => void,
  signal?: AbortSignal
): Promise<SlicedClip[]> {
  const segments = computeSegments(source.duration, config);
  if (segments.length === 0) {
    throw new Error('Aucun extrait généré avec ces paramètres.');
  }

  const ff = await loadFFmpeg((msg) =>
    onProgress({ current: 0, total: segments.length, message: msg })
  );

  const ext = getInputExt(source.file.name);
  const inputName = `source_${Date.now()}.${ext}`;
  const isWebm = ext === 'webm';
  const fastOutExt = isWebm ? 'webm' : 'mp4';
  const mimeTypeFast = isWebm ? 'video/webm' : 'video/mp4';

  onProgress({
    current: 0,
    total: segments.length,
    message: 'Préparation du fichier source...',
  });

  await ff.writeFile(inputName, await fetchFile(source.file));

  const results: SlicedClip[] = [];
  const baseName = source.name.replace(/\.[^.]+$/, '');
  let useAccurate = config.precision === 'accurate';

  try {
    for (let i = 0; i < segments.length; i++) {
      if (signal?.aborted) {
        throw new Error('Découpage annulé.');
      }
      const seg = segments[i];
      onProgress({
        current: i + 1,
        total: segments.length,
        message: `Découpe de l'extrait ${i + 1} sur ${segments.length}...`,
      });

      const startStr = seg.startSec.toFixed(3);
      const durStr = seg.durationSec.toFixed(3);
      let finalBlob: Blob | null = null;
      let finalExt = useAccurate ? 'mp4' : fastOutExt;
      let finalThumbnail: string | undefined;
      let finalThumbnailBlob: Blob | undefined;

      if (!useAccurate) {
        const outName = `clip_fast_${i + 1}_${Date.now()}.${fastOutExt}`;
        const fastCode = await ff.exec([
          '-ss',
          startStr,
          '-i',
          inputName,
          '-t',
          durStr,
          '-c',
          'copy',
          '-avoid_negative_ts',
          'make_zero',
          '-y',
          outName,
        ]);

        if (fastCode === 0) {
          const bytes = await readUint8AndDelete(ff, outName);
          const candidateBlob = new Blob([bytes], { type: mimeTypeFast });
          const check = await captureFrameFromBlob(candidateBlob, thumbnailMode);
          const durationDrift = Math.abs(check.duration - seg.durationSec);
          const acceptableDrift = Math.max(1.8, seg.durationSec * 0.45);

          if (check.ok && durationDrift <= acceptableDrift) {
            finalBlob = candidateBlob;
            finalThumbnail = check.thumbnailUrl;
            finalThumbnailBlob = check.thumbnailBlob;
          }
        }
      }

      // If accurate mode OR fast mode produced unplayable/keyframe-snapped output
      if (!finalBlob) {
        // Switch remaining clips to accurate mode too so subsequent segments stay valid
        useAccurate = true;
        finalExt = 'mp4';

        const outAcc = `clip_acc_${i + 1}_${Date.now()}.mp4`;
        let accCode = await runAccurateEncode(
          ff,
          inputName,
          startStr,
          durStr,
          outAcc,
          false
        );

        let candidateBlob: Blob | null = null;
        if (accCode === 0) {
          const bytes = await readUint8AndDelete(ff, outAcc);
          candidateBlob = new Blob([bytes], { type: 'video/mp4' });
        }

        let check = candidateBlob
          ? await captureFrameFromBlob(candidateBlob, thumbnailMode)
          : {
              ok: false,
              duration: 0,
              thumbnailUrl: undefined,
              thumbnailBlob: undefined,
            };

        // Ultimate fallback: decode from start (-i input -ss start) for VFR/sparse keyframe videos
        if (!check.ok) {
          const outSafe = `clip_safe_${i + 1}_${Date.now()}.mp4`;
          accCode = await runAccurateEncode(
            ff,
            inputName,
            startStr,
            durStr,
            outSafe,
            true
          );
          if (accCode !== 0) {
            throw new Error(`Erreur FFmpeg lors de la découpe de l'extrait ${i + 1}.`);
          }
          const safeBytes = await readUint8AndDelete(ff, outSafe);
          candidateBlob = new Blob([safeBytes], { type: 'video/mp4' });
          check = await captureFrameFromBlob(candidateBlob, thumbnailMode);
        }

        if (!candidateBlob || !check.ok) {
          throw new Error(
            `L'extrait ${i + 1} n'a pas pu être encodé correctement.`
          );
        }

        finalBlob = candidateBlob;
        finalThumbnail = check.thumbnailUrl;
        finalThumbnailBlob = check.thumbnailBlob;
      }

      const url = URL.createObjectURL(finalBlob);
      results.push({
        id: `${Date.now()}_${i}`,
        index: seg.index,
        total: segments.length,
        startSec: seg.startSec,
        endSec: seg.endSec,
        durationSec: seg.durationSec,
        blob: finalBlob,
        url,
        thumbnailUrl: finalThumbnail,
        thumbnailBlob: finalThumbnailBlob,
        fileName: `${baseName}_part_${String(seg.index).padStart(2, '0')}.${finalExt}`,
        selected: true,
        muted: false,
        customTitle: resolveClipTitle(titleTemplate, seg.index, segments.length, source.name),
        uploadStatus: 'idle',
        uploadProgress: 0,
      });
    }
  } finally {
    try {
      await ff.deleteFile(inputName);
    } catch {
      // ignore
    }
  }

  return results;
}

export async function stripAudioFromBlob(
  blob: Blob,
  fileName: string
): Promise<Blob> {
  const ff = await loadFFmpeg();
  const ext = getInputExt(fileName);
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const inName = `mute_in_${stamp}.${ext}`;
  const isWebm = ext === 'webm';
  const outExt = isWebm ? 'webm' : 'mp4';
  const outName = `mute_out_${stamp}.${outExt}`;

  await ff.writeFile(inName, await fetchFile(blob));

  try {
    const args = isWebm
      ? ['-i', inName, '-c:v', 'copy', '-an', '-y', outName]
      : ['-i', inName, '-c:v', 'copy', '-an', '-movflags', '+faststart', '-y', outName];
    const code = await ff.exec(args);
    if (code !== 0) {
      throw new Error('Impossible de supprimer la piste audio de cet extrait.');
    }
    const bytes = await readUint8AndDelete(ff, outName);
    return new Blob([bytes], { type: blob.type || (isWebm ? 'video/webm' : 'video/mp4') });
  } finally {
    try {
      await ff.deleteFile(inName);
    } catch {
      // ignore
    }
  }
}
