import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEFAULT_EDITABLE_SITE_CONFIG,
  type EditableSiteConfig,
  fetchPublicSiteConfig,
} from '../services/siteConfigStore';

interface SiteConfigContextValue {
  config: EditableSiteConfig;
  loaded: boolean;
  setConfigLocal: (next: EditableSiteConfig) => void;
  refreshConfig: () => Promise<void>;
  whatsappUrl: string;
  instagramUrl: string;
}

const SiteConfigContext = createContext<SiteConfigContextValue | null>(null);

function adjustHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function applyThemeToDocument(config: EditableSiteConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--color-navy', config.primaryColor);
  root.style.setProperty('--color-navy-deep', adjustHex(config.primaryColor, -14));
  root.style.setProperty('--color-navy-light', adjustHex(config.primaryColor, 18));
  root.style.setProperty('--color-brand-blue', config.accentColor);
  root.style.setProperty('--color-gold', config.goldColor);
  root.style.setProperty('--color-gold-dark', adjustHex(config.goldColor, -28));

  const isCustom =
    config.primaryColor.toLowerCase() !== DEFAULT_EDITABLE_SITE_CONFIG.primaryColor.toLowerCase() ||
    config.accentColor.toLowerCase() !== DEFAULT_EDITABLE_SITE_CONFIG.accentColor.toLowerCase() ||
    config.goldColor.toLowerCase() !== DEFAULT_EDITABLE_SITE_CONFIG.goldColor.toLowerCase();

  let styleEl = document.getElementById('dynamic-brand-theme') as HTMLStyleElement | null;
  if (!isCustom) {
    if (styleEl) styleEl.remove();
    return;
  }
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'dynamic-brand-theme';
    document.head.appendChild(styleEl);
  }
  const p = config.primaryColor;
  const pDeep = adjustHex(p, -14);
  const pLight = adjustHex(p, 18);
  const a = config.accentColor;
  const g = config.goldColor;
  const gDark = adjustHex(g, -28);
  const gHover = adjustHex(g, 16);

  styleEl.textContent = `
    .bg-\\[\\#14263D\\] { background-color: ${p} !important; }
    .bg-\\[\\#0e1b2c\\] { background-color: ${pDeep} !important; }
    .hover\\:bg-\\[\\#1e3756\\]:hover { background-color: ${pLight} !important; }
    .text-\\[\\#14263D\\] { color: ${p} !important; }
    .border-\\[\\#14263D\\] { border-color: ${p} !important; }
    .hover\\:bg-\\[\\#14263D\\]:hover { background-color: ${p} !important; }
    .bg-\\[\\#C69A57\\] { background-color: ${g} !important; }
    .hover\\:bg-\\[\\#d4ab6b\\]:hover { background-color: ${gHover} !important; }
    .text-\\[\\#C69A57\\] { color: ${g} !important; }
    .text-\\[\\#a67c3c\\] { color: ${gDark} !important; }
    .border-\\[\\#C69A57\\] { border-color: ${g} !important; }
    .border-t-\\[\\#C69A57\\] { border-top-color: ${g} !important; }
    .border-l-\\[\\#C69A57\\] { border-left-color: ${g} !important; }
    .hover\\:border-\\[\\#C69A57\\]:hover { border-color: ${g} !important; }
    .text-\\[\\#005AA7\\] { color: ${a} !important; }
    .hover\\:text-\\[\\#005AA7\\]:hover { color: ${a} !important; }
    .bg-\\[\\#005AA7\\] { background-color: ${a} !important; }
    .focus\\:border-\\[\\#005AA7\\]:focus { border-color: ${a} !important; }
  `;
}

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<EditableSiteConfig>(DEFAULT_EDITABLE_SITE_CONFIG);
  const [loaded, setLoaded] = useState(false);

  const refreshConfig = useCallback(async () => {
    const next = await fetchPublicSiteConfig();
    setConfig(next);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  useEffect(() => {
    applyThemeToDocument(config);
  }, [config]);

  const setConfigLocal = useCallback((next: EditableSiteConfig) => {
    setConfig(next);
    setLoaded(true);
  }, []);

  const value = useMemo<SiteConfigContextValue>(() => {
    const waDigits = config.whatsappNumber.replace(/\D/g, '');
    const whatsappUrl =
      waDigits.length >= 9
        ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
            `Hola, he visitado la web de ${config.brandName} y me gustaría solicitar información para una reforma.`,
          )}`
        : '';
    const ig = config.instagramHandle.trim().replace(/^@/, '');
    const instagramUrl = ig ? `https://www.instagram.com/${ig}/` : '';
    return {
      config,
      loaded,
      setConfigLocal,
      refreshConfig,
      whatsappUrl,
      instagramUrl,
    };
  }, [config, loaded, setConfigLocal, refreshConfig]);

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig(): SiteConfigContextValue {
  const ctx = useContext(SiteConfigContext);
  if (!ctx) {
    throw new Error('useSiteConfig must be used within SiteConfigProvider');
  }
  return ctx;
}
