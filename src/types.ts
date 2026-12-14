export type SliceMode = 'interval' | 'parts';
export type SlicePrecision = 'fast' | 'accurate';

export interface VideoSource {
  file: File;
  url: string;
  name: string;
  duration: number; // seconds
  width: number;
  height: number;
  sizeBytes: number;
}

export interface SliceConfig {
  mode: SliceMode;
  intervalSeconds: number;
  partsCount: number;
  includeRemainder: boolean;
  precision: SlicePrecision;
}

export type ClipUploadStatus =
  | 'idle'
  | 'uploading'
  | 'setting_thumbnail'
  | 'adding_to_playlist'
  | 'done'
  | 'error';

export type ThumbnailMode = 'first' | 'last' | 'auto';

export interface SlicedClip {
  id: string;
  index: number;
  total: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  blob: Blob;
  url: string;
  thumbnailUrl?: string;
  thumbnailBlob?: Blob;
  fileName: string;
  selected: boolean;
  muted: boolean;
  customTitle: string;
  uploadStatus: ClipUploadStatus;
  uploadProgress: number; // 0..100
  youtubeVideoId?: string;
  addedToPlaylist?: boolean;
  thumbnailApplied?: boolean;
  thumbnailWarning?: string;
  uploadError?: string;
}

export type YouTubePrivacy = 'public' | 'unlisted' | 'private';

export interface YouTubePreset {
  titleTemplate: string;
  description: string;
  tagsText: string;
  privacyStatus: YouTubePrivacy;
  madeForKids: boolean;
  categoryId: string;
  playlistId: string;
  playlistTitle: string;
  thumbnailMode: ThumbnailMode;
}

export interface YouTubeChannel {
  id: string;
  title: string;
  thumbnailUrl?: string;
}

export interface YouTubePlaylist {
  id: string;
  title: string;
  itemCount: number;
  privacyStatus: string;
  thumbnailUrl?: string;
}
