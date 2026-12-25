const STORAGE_KEY = 'reformatec_attribution_v2';
const LEGACY_SESSION_KEY = 'reformatec_attribution';
const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

interface StoredAttribution {
  value: string;
  expiresAt: number;
}

function sanitizeSource(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 160);
}

function readStoredAttribution(): string {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredAttribution>;
      if (
        typeof parsed.value === 'string' &&
        typeof parsed.expiresAt === 'number' &&
        parsed.expiresAt > Date.now()
      ) {
        return sanitizeSource(parsed.value);
      }
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Fallback to sessionStorage below
  }
  try {
    const legacy = window.sessionStorage.getItem(LEGACY_SESSION_KEY);
    if (legacy) return sanitizeSource(legacy);
  } catch {
    // Ignore storage issues
  }
  return '';
}

function saveStoredAttribution(value: string): void {
  const clean = sanitizeSource(value);
  if (!clean) return;
  try {
    const payload: StoredAttribution = {
      value: clean,
      expiresAt: Date.now() + TTL_MS,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    try {
      window.sessionStorage.setItem(LEGACY_SESSION_KEY, clean);
    } catch {
      // Ignore storage issues (private mode)
    }
  }
}

export function captureLeadAttribution(): void {
  if (typeof window === 'undefined') return;

  const params = new URLSearchParams(window.location.search);
  const utmSource = params.get('utm_source')?.trim();
  const utmCampaign = params.get('utm_campaign')?.trim();
  const utmMedium = params.get('utm_medium')?.trim();
  const path = window.location.pathname.replace(/\/+$/, '') || '/';

  // Preserve existing attribution unless visitor arrives with explicit new UTM parameters
  const existing = readStoredAttribution();
  if (existing && !utmSource) return;

  let detected = '';
  if (utmSource) {
    const parts = [utmSource];
    if (utmMedium) parts.push(utmMedium);
    if (utmCampaign) parts.push(utmCampaign);
    detected = `UTM: ${parts.join(' / ')}`;
  } else if (typeof document !== 'undefined' && document.referrer) {
    try {
      const refHost = new URL(document.referrer).hostname.replace(/^www\./, '').toLowerCase();
      const ownHost = window.location.hostname.replace(/^www\./, '').toLowerCase();
      if (refHost && refHost !== ownHost) {
        if (refHost.includes('instagram')) detected = 'Instagram';
        else if (refHost.includes('google')) detected = 'Google';
        else if (refHost.includes('facebook') || refHost.includes('fb.')) detected = 'Facebook';
        else if (refHost.includes('tiktok')) detected = 'TikTok';
        else detected = `Ref: ${refHost}`;
      }
    } catch {
      // Ignore invalid referrer
    }
  }

  const pathLabel = path === '/' ? 'Portada' : path;
  const combined = detected ? `${detected} · ${pathLabel}` : pathLabel;
  saveStoredAttribution(combined);
}

export function getLeadAttribution(fallbackLabel?: string): string {
  if (typeof window === 'undefined') {
    return sanitizeSource(fallbackLabel || 'Web');
  }
  const stored = readStoredAttribution();
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (fallbackLabel) {
    return sanitizeSource(stored ? `${fallbackLabel} · ${stored}` : fallbackLabel);
  }
  if (stored) {
    return stored;
  }
  return sanitizeSource(path === '/' ? 'Portada' : path);
}
