const ALLOWED_BG_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BG_UPLOAD_BYTES = 6 * 1024 * 1024;
const MAX_BG_DATA_URL_LEN = 240_000;
const SAFE_DATA_BG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_LOCAL_ASSET_BG_RE = /^\/assets\/aistudio\/[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i;

export function isCustomBackgroundDataUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string' || url.length === 0) return false;
  if (url.length <= MAX_BG_DATA_URL_LEN && SAFE_DATA_BG_RE.test(url)) return true;
  if (!url.includes('..') && SAFE_LOCAL_ASSET_BG_RE.test(url)) return true;
  return false;
}

export function isVipActive(vipExpiresAt: number | null | undefined): boolean {
  return typeof vipExpiresAt === 'number' && vipExpiresAt > Date.now();
}

export function formatVipRemaining(vipExpiresAt: number | null | undefined): string {
  if (!isVipActive(vipExpiresAt)) return '';
  const diffMs = (vipExpiresAt as number) - Date.now();
  const days = Math.floor(diffMs / 86_400_000);
  const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);
  if (days >= 1) return `${days}d ${hours}h left`;
  const mins = Math.max(1, Math.floor((diffMs % 3_600_000) / 60_000));
  return hours >= 1 ? `${hours}h ${mins}m left` : `${mins}m left`;
}

export function getVipBadgeClasses(level: number | undefined): string {
  const lvl = Math.max(1, Math.min(10, Math.round(level && level > 0 ? level : 1)));
  if (lvl >= 10) {
    return 'bg-gradient-to-r from-[#F59E0B] via-[#EC4899] to-[#7C3AED] text-white shadow-sm';
  }
  if (lvl >= 7) {
    return 'bg-gradient-to-r from-[#F59E0B] to-[#EF4444] text-white';
  }
  if (lvl >= 4) {
    return 'bg-gradient-to-r from-[#FBBF24] to-[#F97316] text-[#101223]';
  }
  return 'bg-[#F59E0B]/20 text-[#F59E0B]';
}

/**
 * Center-crops and compresses an uploaded image to a 16:9 JPEG data URL
 * suitable for syncing live as a custom voice room background.
 */
export async function processRoomBackgroundFile(file: File): Promise<string> {
  if (!ALLOWED_BG_TYPES.has(file.type)) {
    throw new Error('Please choose a JPG, PNG, or WebP image.');
  }
  if (file.size > MAX_BG_UPLOAD_BYTES) {
    throw new Error('Background image must be smaller than 6 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load that image file.'));
      el.src = objectUrl;
    });

    const targetW = 960;
    const targetH = 540;
    const targetRatio = targetW / targetH;
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const natRatio = natW / Math.max(1, natH);

    let sx = 0;
    let sy = 0;
    let sw = natW;
    let sh = natH;
    if (natRatio > targetRatio) {
      sw = natH * targetRatio;
      sx = (natW - sw) / 2;
    } else {
      sh = natW / targetRatio;
      sy = (natH - sh) / 2;
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image processing is unavailable.');

    ctx.fillStyle = '#101223';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

    // Retry slightly lower quality if the photo is very detailed
    for (const quality of [0.76, 0.62, 0.5]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (isCustomBackgroundDataUrl(dataUrl)) {
        return dataUrl;
      }
    }
    throw new Error('Background image is too detailed. Try a simpler or smaller photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
