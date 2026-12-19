export const ACCEPTED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MAX_AVATAR_BYTES = 100 * 1024; // Strictly under 100 KB
export const AVATAR_UPDATED_EVENT = 'love-chess-avatar-updated';

const STORAGE_PREFIX = 'love_chess_custom_avatar_v1';
const META_PREFIX = 'love_chess_custom_avatar_meta_v1';

export interface CompressedAvatarResult {
  dataUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
  mimeType: string;
}

export interface AvatarStorageMeta {
  sizeBytes: number;
  updatedAt: number;
}

function getStorageKey(userKey?: string | null): string {
  const clean = (userKey || 'default').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return `${STORAGE_PREFIX}:${clean}`;
}

function getMetaKey(userKey?: string | null): string {
  const clean = (userKey || 'default').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return `${META_PREFIX}:${clean}`;
}

export function formatAvatarSizeKb(sizeBytes: number): string {
  const kb = Math.max(1, Math.round(sizeBytes / 1024));
  return `${kb} KB`;
}

export function loadCustomAvatar(userKey?: string | null): string | null {
  try {
    const val = localStorage.getItem(getStorageKey(userKey));
    return val && val.startsWith('data:image/') ? val : null;
  } catch {
    return null;
  }
}

export function loadCustomAvatarMeta(userKey?: string | null): AvatarStorageMeta | null {
  try {
    const raw = localStorage.getItem(getMetaKey(userKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AvatarStorageMeta>;
    if (typeof parsed.sizeBytes === 'number' && parsed.sizeBytes > 0) {
      return {
        sizeBytes: parsed.sizeBytes,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function emitAvatarUpdated(userKey?: string | null, dataUrl: string | null = null, sizeBytes = 0) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(AVATAR_UPDATED_EVENT, {
      detail: { userKey: userKey || 'default', dataUrl, sizeBytes },
    })
  );
}

export function saveCustomAvatar(
  dataUrl: string,
  sizeBytes: number,
  userKey?: string | null
): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(getStorageKey(userKey), dataUrl);
    localStorage.setItem(
      getMetaKey(userKey),
      JSON.stringify({ sizeBytes, updatedAt: Date.now() })
    );
    emitAvatarUpdated(userKey, dataUrl, sizeBytes);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not save photo — browser storage is full. Please free up space and try again.',
    };
  }
}

export function removeCustomAvatar(userKey?: string | null): void {
  try {
    localStorage.removeItem(getStorageKey(userKey));
    localStorage.removeItem(getMetaKey(userKey));
  } catch {
    // ignore storage errors
  }
  emitAvatarUpdated(userKey, null, 0);
}

function isValidAvatarFile(file: File): boolean {
  if (ACCEPTED_AVATAR_TYPES.includes(file.type as (typeof ACCEPTED_AVATAR_TYPES)[number])) {
    return true;
  }
  // Fallback for files missing MIME type on some desktop/mobile pickers
  const lowerName = (file.name || '').toLowerCase();
  return (
    (!file.type || file.type === '') &&
    (lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.webp'))
  );
}

function loadImageFromObjectUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error('Invalid image dimensions.'));
      }
    };
    img.onerror = () => reject(new Error('Unable to decode image file.'));
    img.src = url;
  });
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read compressed image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to encode image.'));
    reader.readAsDataURL(blob);
  });
}

async function detectPreferredMime(canvas: HTMLCanvasElement): Promise<'image/webp' | 'image/jpeg'> {
  const probe = await canvasToBlobAsync(canvas, 'image/webp', 0.8);
  if (probe && probe.type === 'image/webp') {
    return 'image/webp';
  }
  return 'image/jpeg';
}

/**
 * Pure client-side image compression pipeline using HTML5 Canvas.
 * - Accepts PNG, JPG, and WebP only.
 * - Center-crops to a 1:1 square so circular avatars never stretch.
 * - Starts at 256×256 with high smoothing quality.
 * - Encodes WebP (fallback JPEG), iteratively lowering quality from 0.85 → 0.35 (step 0.08).
 * - If still >= 100 KB, steps down dimensions to 192×192, then 128×128 until strictly < 100 KB.
 */
export async function compressAvatarImage(file: File): Promise<CompressedAvatarResult> {
  if (!isValidAvatarFile(file)) {
    throw new Error('Please select a valid PNG, JPG, or WebP image.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    let img: HTMLImageElement;
    try {
      img = await loadImageFromObjectUrl(objectUrl);
    } catch {
      throw new Error('Please select a valid PNG, JPG, or WebP image.');
    }

    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    const cropSize = Math.min(srcW, srcH);
    const sx = Math.floor((srcW - cropSize) / 2);
    const sy = Math.floor((srcH - cropSize) / 2);

    const dimensionsQueue = [256, 192, 128];
    const qualitySteps: number[] = [];
    for (let q = 0.85; q >= 0.35 - 0.001; q -= 0.08) {
      qualitySteps.push(Number(Math.max(0.35, q).toFixed(2)));
    }
    if (qualitySteps[qualitySteps.length - 1] !== 0.35) {
      qualitySteps.push(0.35);
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Your browser does not support image compression.');
    }

    let preferredMime: 'image/webp' | 'image/jpeg' | null = null;
    let bestBlob: Blob | null = null;
    let bestDim = 256;

    for (const dim of dimensionsQueue) {
      canvas.width = dim;
      canvas.height = dim;
      ctx.clearRect(0, 0, dim, dim);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Fill subtle opaque background so transparent PNGs encode cleanly in JPEG fallback
      if (preferredMime === 'image/jpeg') {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, dim, dim);
      }

      ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, dim, dim);

      if (!preferredMime) {
        preferredMime = await detectPreferredMime(canvas);
        if (preferredMime === 'image/jpeg') {
          ctx.fillStyle = '#18181b';
          ctx.fillRect(0, 0, dim, dim);
          ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, dim, dim);
        }
      }

      for (const quality of qualitySteps) {
        const blob = await canvasToBlobAsync(canvas, preferredMime, quality);
        if (!blob) continue;
        bestBlob = blob;
        bestDim = dim;
        if (blob.size < MAX_AVATAR_BYTES) {
          const dataUrl = await blobToDataUrl(blob);
          return {
            dataUrl,
            sizeBytes: blob.size,
            width: dim,
            height: dim,
            mimeType: blob.type || preferredMime,
          };
        }
      }
    }

    // Extreme fallback: 96×96 at low quality to guarantee < 100 KB
    canvas.width = 96;
    canvas.height = 96;
    ctx.clearRect(0, 0, 96, 96);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const fallbackMime = preferredMime || 'image/jpeg';
    if (fallbackMime === 'image/jpeg') {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 0, 96, 96);
    }
    ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, 96, 96);
    const tinyBlob = await canvasToBlobAsync(canvas, fallbackMime, 0.35);
    const finalBlob = tinyBlob || bestBlob;
    const finalDim = tinyBlob ? 96 : bestDim;

    if (!finalBlob || finalBlob.size >= MAX_AVATAR_BYTES) {
      throw new Error('Could not compress this image below 100 KB. Please try a smaller photo.');
    }

    const dataUrl = await blobToDataUrl(finalBlob);
    return {
      dataUrl,
      sizeBytes: finalBlob.size,
      width: finalDim,
      height: finalDim,
      mimeType: finalBlob.type || fallbackMime,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
