export interface TrackingConfig {
  gaMeasurementId: string;
  googleAdsId: string;
  googleAdsConversionLabel: string;
}

export const EMPTY_TRACKING_CONFIG: TrackingConfig = {
  gaMeasurementId: '',
  googleAdsId: '',
  googleAdsConversionLabel: '',
};

export type CookieConsentStatus = 'accepted' | 'rejected' | null;

const CONSENT_STORAGE_KEY = 'reformatec_cookie_consent_v1';
const OPEN_BANNER_EVENT = 'reformatec:open-cookie-banner';

const GA_ID_RE = /^G-[A-Z0-9]{4,20}$/i;
const ADS_ID_RE = /^AW-[0-9]{5,20}$/i;
const ADS_LABEL_RE = /^[A-Za-z0-9_-]{3,60}$/;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __reformatecGtagLoadedFor?: string[];
  }
}

export function sanitizeGaId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().toUpperCase();
  return GA_ID_RE.test(trimmed) ? trimmed : '';
}

export function sanitizeGoogleAdsId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().toUpperCase();
  return ADS_ID_RE.test(trimmed) ? trimmed : '';
}

export function sanitizeGoogleAdsLabel(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return ADS_LABEL_RE.test(trimmed) ? trimmed : '';
}

export function hasActiveTracking(tracking: TrackingConfig | undefined): boolean {
  if (!tracking) return false;
  return Boolean(sanitizeGaId(tracking.gaMeasurementId) || sanitizeGoogleAdsId(tracking.googleAdsId));
}

export function getCookieConsent(): CookieConsentStatus {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === 'accepted' || val === 'rejected') return val;
    return null;
  } catch {
    return null;
  }
}

export function setCookieConsent(status: 'accepted' | 'rejected'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, status);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function requestOpenCookieBanner(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_BANNER_EVENT));
}

export function onRequestOpenCookieBanner(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(OPEN_BANNER_EVENT, listener);
  return () => window.removeEventListener(OPEN_BANNER_EVENT, listener);
}

export function initTrackingIfConsented(tracking: TrackingConfig | undefined): void {
  if (typeof window === 'undefined' || !tracking) return;
  if (getCookieConsent() !== 'accepted') return;

  const gaId = sanitizeGaId(tracking.gaMeasurementId);
  const adsId = sanitizeGoogleAdsId(tracking.googleAdsId);
  const ids = [gaId, adsId].filter(Boolean);
  if (ids.length === 0) return;

  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = (...args: unknown[]) => {
      window.dataLayer!.push(args);
    };
    window.gtag('js', new Date());
  }

  const configured = new Set(window.__reformatecGtagLoadedFor || []);
  const scriptExists = Boolean(document.querySelector('script[data-gtag-loader="true"]'));

  if (!scriptExists) {
    const script = document.createElement('script');
    script.async = true;
    script.dataset.gtagLoader = 'true';
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ids[0])}`;
    document.head.appendChild(script);
  }

  for (const id of ids) {
    if (configured.has(id)) continue;
    if (id.startsWith('G-')) {
      window.gtag('config', id, { anonymize_ip: true });
    } else {
      window.gtag('config', id);
    }
    configured.add(id);
  }

  window.__reformatecGtagLoadedFor = Array.from(configured);
}

export function trackLeadConversion(
  tracking: TrackingConfig | undefined,
  params: { serviceType: string; location: string; referenceId?: string },
): void {
  if (typeof window === 'undefined' || !tracking) return;
  if (getCookieConsent() !== 'accepted' || !window.gtag) return;

  const gaId = sanitizeGaId(tracking.gaMeasurementId);
  const adsId = sanitizeGoogleAdsId(tracking.googleAdsId);
  const adsLabel = sanitizeGoogleAdsLabel(tracking.googleAdsConversionLabel);

  if (gaId) {
    window.gtag('event', 'generate_lead', {
      service_type: params.serviceType,
      lead_location: params.location,
      ...(params.referenceId ? { transaction_id: params.referenceId } : {}),
    });
  }

  if (adsId && adsLabel) {
    window.gtag('event', 'conversion', {
      send_to: `${adsId}/${adsLabel}`,
      ...(params.referenceId ? { transaction_id: params.referenceId } : {}),
    });
  }
}
