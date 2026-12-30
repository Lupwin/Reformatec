import { CONTRACT_LOGO_URL } from './contractTemplates';

export interface LoadedLogoAsset {
  dataUrl: string;
  width: number;
  height: number;
}

const logoCache = new Map<string, LoadedLogoAsset | null>();

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('LOGO_LOAD_FAILED'));
    img.src = src;
  });
}

/**
 * Loads and caches a logo image as a PNG data URL suitable for jsPDF headers.
 * Defaults to the transparent contract logo so PDFs share consistent branding.
 */
export async function loadPdfLogoAsset(preferredUrl?: string): Promise<LoadedLogoAsset | null> {
  if (typeof window === 'undefined') return null;
  const candidates = [preferredUrl, CONTRACT_LOGO_URL].filter(
    (u): u is string => Boolean(u && u.trim()),
  );
  const unique = Array.from(new Set(candidates));
  for (const url of unique) {
    if (logoCache.has(url)) {
      const cached = logoCache.get(url);
      if (cached) return cached;
      continue;
    }
    try {
      const img = await loadImageElement(url);
      const naturalW = img.naturalWidth || 300;
      const naturalH = img.naturalHeight || 120;
      const canvas = document.createElement('canvas');
      canvas.width = naturalW;
      canvas.height = naturalH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        logoCache.set(url, null);
        continue;
      }
      ctx.drawImage(img, 0, 0, naturalW, naturalH);
      const asset: LoadedLogoAsset = {
        dataUrl: canvas.toDataURL('image/png'),
        width: naturalW,
        height: naturalH,
      };
      logoCache.set(url, asset);
      return asset;
    } catch {
      logoCache.set(url, null);
    }
  }
  return null;
}
