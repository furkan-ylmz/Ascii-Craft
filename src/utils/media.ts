import type { MediaAsset } from '../engine/types';

const ACCEPTED_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'mp4',
  'webm',
  'mov',
]);

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

export const ACCEPTED_MEDIA_INPUT =
  'image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov';

/** Determine whether a dropped or selected file is a supported image or video. */
export function detectMediaKind(file: File): 'image' | 'video' | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (file.type.startsWith('image/')) {
    return file.type === 'image/png' ||
      file.type === 'image/jpeg' ||
      file.type === 'image/webp' ||
      IMAGE_EXTENSIONS.has(ext)
      ? 'image'
      : null;
  }
  if (file.type.startsWith('video/')) {
    return file.type === 'video/mp4' ||
      file.type === 'video/webm' ||
      file.type === 'video/quicktime' ||
      (ACCEPTED_EXTENSIONS.has(ext) && !IMAGE_EXTENSIONS.has(ext))
      ? 'video'
      : null;
  }
  if (ACCEPTED_EXTENSIONS.has(ext)) {
    return IMAGE_EXTENSIONS.has(ext) ? 'image' : 'video';
  }
  return null;
}

/** Load image or video metadata from a user-selected File and wrap it in a MediaAsset. */
export async function createMediaAssetFromFile(file: File): Promise<MediaAsset> {
  const kind = detectMediaKind(file);
  if (!kind) {
    throw new Error(
      'Desteklenmeyen dosya formatı. PNG, JPG, WebP fotoğraf veya MP4, WebM, MOV video yükleyin.'
    );
  }

  const url = URL.createObjectURL(file);

  if (kind === 'image') {
    try {
      const dims = await new Promise<{ width: number; height: number }>(
        (resolve, reject) => {
          const img = new Image();
          img.onload = () =>
            resolve({ width: img.naturalWidth, height: img.naturalHeight });
          img.onerror = () =>
            reject(new Error('Fotoğraf dosyası çözümlenemedi.'));
          img.src = url;
        }
      );
      return {
        kind: 'image',
        name: file.name,
        url,
        width: dims.width,
        height: dims.height,
        file,
      };
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  try {
    const meta = await new Promise<{
      width: number;
      height: number;
      duration: number;
    }>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.onloadedmetadata = () => {
        resolve({
          width: video.videoWidth,
          height: video.videoHeight,
          duration: Number.isFinite(video.duration) ? video.duration : 0,
        });
      };
      video.onerror = () =>
        reject(new Error('Video dosyası tarayıcı tarafından çözümlenemedi.'));
      video.src = url;
    });
    return {
      kind: 'video',
      name: file.name,
      url,
      width: meta.width,
      height: meta.height,
      duration: meta.duration,
      file,
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/** Trigger a browser download for an exported Blob and revoke its temporary object URL. */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
