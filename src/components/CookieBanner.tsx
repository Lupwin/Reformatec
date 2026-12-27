import { Cookie, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getCookieConsent,
  hasActiveTracking,
  initTrackingIfConsented,
  onRequestOpenCookieBanner,
  setCookieConsent,
} from '../utils/analytics';
import { useSiteConfig } from './SiteConfigProvider';

interface CookieBannerProps {
  onOpenCookiesPolicy: () => void;
}

export function CookieBanner({ onOpenCookiesPolicy }: CookieBannerProps) {
  const { config } = useSiteConfig();
  const trackingEnabled = hasActiveTracking(config.tracking);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!trackingEnabled) {
      setVisible(false);
      return;
    }

    const current = getCookieConsent();
    if (current === 'accepted') {
      initTrackingIfConsented(config.tracking);
      setVisible(false);
    } else if (current === 'rejected') {
      setVisible(false);
    } else {
      setVisible(true);
    }

    return onRequestOpenCookieBanner(() => {
      setVisible(true);
    });
  }, [trackingEnabled, config.tracking]);

  if (!trackingEnabled || !visible) return null;

  const handleAccept = () => {
    setCookieConsent('accepted');
    initTrackingIfConsented(config.tracking);
    setVisible(false);
  };

  const handleReject = () => {
    setCookieConsent('rejected');
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Preferencias de cookies"
      className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-[#C69A57] bg-[#14263D] text-white shadow-2xl"
    >
      <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-5 py-4 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-10">
        <div className="flex items-start gap-3 text-xs leading-relaxed text-white/90 sm:text-sm">
          <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-[#C69A57]" aria-hidden="true" />
          <p>
            Usamos almacenamiento técnico necesario y, solo si aceptas, cookies de analítica y
            medición de campañas para mejorar el servicio de {config.brandName}.{' '}
            <button
              type="button"
              onClick={onOpenCookiesPolicy}
              className="cursor-pointer font-semibold text-[#e6c48a] underline underline-offset-2 hover:text-white"
            >
              Ver política de cookies
            </button>
            .
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleReject}
            className="min-h-[40px] cursor-pointer border border-white/35 bg-transparent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
          >
            Rechazar
          </button>
          <button
            type="button"
            onClick={handleAccept}
            className="min-h-[40px] cursor-pointer bg-[#C69A57] px-5 py-2 text-xs font-bold text-[#0e1b2c] transition-colors hover:bg-[#d4ab6b]"
          >
            Aceptar medición
          </button>
          <button
            type="button"
            onClick={handleReject}
            aria-label="Cerrar aviso de cookies"
            className="hidden h-9 w-9 cursor-pointer items-center justify-center text-white/70 hover:text-white sm:inline-flex"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
