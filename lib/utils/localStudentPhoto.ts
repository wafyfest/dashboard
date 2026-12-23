const STORAGE_PREFIX = 'wsf_local_poster_photo_';
const ORIG_PREFIX = 'wsf_local_poster_orig_';
const TRANSFORM_PREFIX = 'wsf_local_poster_transform_';

export interface LocalPhotoTransform {
  offsetX: number; // canvas-space px shift in 1500x2000 space
  offsetY: number;
  zoom: number;    // 1.0 .. 2.5
}

export const DEFAULT_PHOTO_TRANSFORM: LocalPhotoTransform = {
  offsetX: 0,
  offsetY: 0,
  zoom: 1,
};

export function buildLocalPhotoKey(identifier?: string | number | null): string {
  const clean = String(identifier ?? '').trim().toUpperCase();
  return clean ? `${STORAGE_PREFIX}${clean}` : '';
}

export function getLocalPhotoTransform(identifier?: string | number | null): LocalPhotoTransform {
  if (typeof window === 'undefined') return DEFAULT_PHOTO_TRANSFORM;
  const clean = String(identifier ?? '').trim().toUpperCase();
  if (!clean) return DEFAULT_PHOTO_TRANSFORM;
  try {
    const raw = window.localStorage.getItem(`${TRANSFORM_PREFIX}${clean}`);
    if (!raw) return DEFAULT_PHOTO_TRANSFORM;
    const parsed = JSON.parse(raw);
    return {
      offsetX: Number.isFinite(Number(parsed?.offsetX)) ? Number(parsed.offsetX) : 0,
      offsetY: Number.isFinite(Number(parsed?.offsetY)) ? Number(parsed.offsetY) : 0,
      zoom: Number.isFinite(Number(parsed?.zoom)) ? Math.min(2.5, Math.max(1, Number(parsed.zoom))) : 1,
    };
  } catch {
    return DEFAULT_PHOTO_TRANSFORM;
  }
}

export function saveLocalPhotoTransform(
  identifier: string | number | null | undefined,
  transform: LocalPhotoTransform
): void {
  if (typeof window === 'undefined') return;
  const clean = String(identifier ?? '').trim().toUpperCase();
  if (!clean) return;
  try {
    window.localStorage.setItem(`${TRANSFORM_PREFIX}${clean}`, JSON.stringify(transform));
  } catch {
    // Ignore storage errors
  }
}

export function clearLocalPhotoTransform(identifier?: string | number | null): void {
  if (typeof window === 'undefined') return;
  const clean = String(identifier ?? '').trim().toUpperCase();
  if (!clean) return;
  try {
    window.localStorage.removeItem(`${TRANSFORM_PREFIX}${clean}`);
  } catch {
    // Ignore storage errors
  }
}

export function getLocalStudentPhoto(identifier?: string | number | null): string | null {
  if (typeof window === 'undefined') return null;
  const key = buildLocalPhotoKey(identifier);
  if (!key) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function saveLocalStudentPhoto(identifier: string | number | null | undefined, dataUrl: string): boolean {
  if (typeof window === 'undefined') return false;
  const key = buildLocalPhotoKey(identifier);
  if (!key) return false;
  try {
    window.localStorage.setItem(key, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export function clearLocalStudentPhoto(identifier?: string | number | null): void {
  if (typeof window === 'undefined') return;
  const clean = String(identifier ?? '').trim().toUpperCase();
  if (!clean) return;
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${clean}`);
    window.localStorage.removeItem(`${ORIG_PREFIX}${clean}`);
  } catch {
    // Ignore storage errors
  }
}

export function getLocalOriginalPhoto(identifier?: string | number | null): string | null {
  if (typeof window === 'undefined') return null;
  const clean = String(identifier ?? '').trim().toUpperCase();
  if (!clean) return null;
  try {
    return window.localStorage.getItem(`${ORIG_PREFIX}${clean}`);
  } catch {
    return null;
  }
}

export function saveLocalOriginalPhoto(identifier: string | number | null | undefined, dataUrl: string): boolean {
  if (typeof window === 'undefined') return false;
  const clean = String(identifier ?? '').trim().toUpperCase();
  if (!clean) return false;
  try {
    window.localStorage.setItem(`${ORIG_PREFIX}${clean}`, dataUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * Compresses an uploaded image file to a portrait-friendly JPEG data URL
 * so it renders crisply on the 1500x2000 poster without exceeding localStorage limits.
 */
export function compressImageFileToDataUrl(file: File, maxDimension = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
        const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
        const targetH = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}
