import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { LEGAL_OWNER, LOGO_URL, SITE_CONFIG } from '../config/site';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export type BusinessMode = 'intermediacion' | 'ejecucion_directa';

export interface CalculatorRateOverride {
  minM2: number;
  maxM2: number;
  baseMin: number;
  baseMax: number;
}

export interface CalculatorRatesMap {
  integral: CalculatorRateOverride;
  cocina: CalculatorRateOverride;
  bano: CalculatorRateOverride;
  local: CalculatorRateOverride;
}

export interface EditableSiteConfig {
  brandName: string;
  tagline: string;
  logoUrl: string;
  businessMode: BusinessMode;
  footerDescription: string;
  serviceArea: string;
  schedule: string;
  whatsappNumber: string;
  whatsappDisplay: string;
  contactEmail: string;
  instagramHandle: string;
  primaryColor: string;
  accentColor: string;
  goldColor: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroBullets: string;
  homeIntroEyebrow: string;
  homeIntroTitle: string;
  homeIntroBody: string;
  homeIntroNote: string;
  ctaTitle: string;
  ctaSubtitle: string;
  legalOwnerName: string;
  legalOwnerId: string;
  legalOwnerAddress: string;
  legalOwnerCity: string;
  showCollaborators: boolean;
  showCalculator: boolean;
  showStatusLookup: boolean;
  showWhatsApp: boolean;
  calculatorRates: CalculatorRatesMap;
}

export const DEFAULT_CALCULATOR_RATES: CalculatorRatesMap = {
  integral: { minM2: 520, maxM2: 780, baseMin: 14000, baseMax: 22000 },
  cocina: { minM2: 850, maxM2: 1300, baseMin: 7000, baseMax: 11000 },
  bano: { minM2: 900, maxM2: 1450, baseMin: 3800, baseMax: 6200 },
  local: { minM2: 430, maxM2: 720, baseMin: 12000, baseMax: 20000 },
};

export const DEFAULT_EDITABLE_SITE_CONFIG: EditableSiteConfig = {
  brandName: SITE_CONFIG.brandName,
  tagline: 'Tu conexión con profesionales de reformas.',
  logoUrl: LOGO_URL,
  businessMode: 'intermediacion',
  footerDescription:
    'Reformatec es un servicio de intermediación comercial que facilita el contacto entre clientes y empresas colaboradoras del sector de reformas.',
  serviceArea: 'Madrid, Alicante y toda España',
  schedule: 'Respuesta en menos de 24 h laborables',
  whatsappNumber: SITE_CONFIG.whatsappNumber,
  whatsappDisplay: SITE_CONFIG.whatsappDisplay,
  contactEmail: SITE_CONFIG.contactEmail,
  instagramHandle: SITE_CONFIG.instagramHandle,
  primaryColor: '#14263D',
  accentColor: '#005AA7',
  goldColor: '#C69A57',
  heroTitle: 'Tu reforma empieza con los profesionales adecuados',
  heroSubtitle:
    'En Reformatec te ayudamos a encontrar profesionales especializados para transformar tu vivienda o negocio. Cuéntanos qué necesitas y te acompañaremos en la búsqueda de una solución adaptada a tu proyecto.',
  heroPrimaryCta: 'Solicitar presupuesto gratis',
  heroSecondaryCta: 'Calcular presupuesto orientativo',
  heroBullets:
    'Atención personalizada\nProfesionales especializados\nRespuesta en menos de 24 h laborables\nSin llamadas masivas',
  homeIntroEyebrow: 'Madrid, Alicante y toda España · Intermediación comercial',
  homeIntroTitle: 'Reformar tu espacio debería ser más sencillo',
  homeIntroBody:
    'Comparar presupuestos, contactar con diferentes empresas y organizar las primeras conversaciones requiere tiempo. En Reformatec simplificamos ese primer paso conectándote con empresas colaboradoras especializadas según tu tipo de reforma y ubicación.',
  homeIntroNote:
    'Reformatec facilita la búsqueda y el contacto comercial con empresas colaboradoras; no ejecuta obras directamente.',
  ctaTitle: '¿Tienes una reforma en mente?',
  ctaSubtitle:
    'Da el primer paso para transformar tu espacio. Cuéntanos qué necesitas y te ayudaremos a encontrar profesionales especializados.',
  legalOwnerName: LEGAL_OWNER.fullName,
  legalOwnerId: LEGAL_OWNER.nie,
  legalOwnerAddress: '',
  legalOwnerCity: LEGAL_OWNER.city,
  showCollaborators: true,
  showCalculator: true,
  showStatusLookup: true,
  showWhatsApp: true,
  calculatorRates: DEFAULT_CALCULATOR_RATES,
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_RE.test(val.trim()) ? val.trim() : fallback;
}

function sanitizeSafeUrl(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, 400);
  if (!trimmed) return fallback;
  if (/^\/[a-zA-Z0-9_./-]+$/.test(trimmed) || /^https:\/\/[^\s]+$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function sanitizeRateOverride(
  raw: unknown,
  fallback: CalculatorRateOverride,
): CalculatorRateOverride {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const toPos = (v: unknown, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 500000 ? Math.round(v) : fb;
  const minM2 = toPos(obj.minM2, fallback.minM2);
  const maxM2 = Math.max(minM2, toPos(obj.maxM2, fallback.maxM2));
  const baseMin = toPos(obj.baseMin, fallback.baseMin);
  const baseMax = Math.max(baseMin, toPos(obj.baseMax, fallback.baseMax));
  return { minM2, maxM2, baseMin, baseMax };
}

export function parseCalculatorRatesJson(raw: unknown): CalculatorRatesMap {
  if (typeof raw !== 'string' || !raw.trim()) return DEFAULT_CALCULATOR_RATES;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      integral: sanitizeRateOverride(parsed.integral, DEFAULT_CALCULATOR_RATES.integral),
      cocina: sanitizeRateOverride(parsed.cocina, DEFAULT_CALCULATOR_RATES.cocina),
      bano: sanitizeRateOverride(parsed.bano, DEFAULT_CALCULATOR_RATES.bano),
      local: sanitizeRateOverride(parsed.local, DEFAULT_CALCULATOR_RATES.local),
    };
  } catch {
    return DEFAULT_CALCULATOR_RATES;
  }
}

function strOrFallback(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function strAllowEmpty(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  return raw.trim().slice(0, maxLen);
}

export function mergeSiteConfig(data: Record<string, unknown> | null | undefined): EditableSiteConfig {
  if (!data) return DEFAULT_EDITABLE_SITE_CONFIG;
  const d = DEFAULT_EDITABLE_SITE_CONFIG;
  const businessMode: BusinessMode =
    data.businessMode === 'ejecucion_directa' ? 'ejecucion_directa' : 'intermediacion';

  return {
    brandName: strOrFallback(data.brandName, d.brandName, 80),
    tagline: strAllowEmpty(data.tagline, d.tagline, 160),
    logoUrl: sanitizeSafeUrl(data.logoUrl, d.logoUrl),
    businessMode,
    footerDescription: strAllowEmpty(data.footerDescription, d.footerDescription, 360),
    serviceArea: strAllowEmpty(data.serviceArea, d.serviceArea, 160),
    schedule: strAllowEmpty(data.schedule, d.schedule, 120),
    whatsappNumber: strAllowEmpty(data.whatsappNumber, d.whatsappNumber, 20).replace(/\D/g, ''),
    whatsappDisplay: strAllowEmpty(data.whatsappDisplay, d.whatsappDisplay, 30),
    contactEmail: strAllowEmpty(data.contactEmail, d.contactEmail, 160),
    instagramHandle: strAllowEmpty(data.instagramHandle, d.instagramHandle, 60).replace(/^@/, ''),
    primaryColor: sanitizeHex(data.primaryColor, d.primaryColor),
    accentColor: sanitizeHex(data.accentColor, d.accentColor),
    goldColor: sanitizeHex(data.goldColor, d.goldColor),
    heroTitle: strOrFallback(data.heroTitle, d.heroTitle, 160),
    heroSubtitle: strOrFallback(data.heroSubtitle, d.heroSubtitle, 500),
    heroPrimaryCta: strOrFallback(data.heroPrimaryCta, d.heroPrimaryCta, 60),
    heroSecondaryCta: strOrFallback(data.heroSecondaryCta, d.heroSecondaryCta, 60),
    heroBullets: strAllowEmpty(data.heroBullets, d.heroBullets, 500),
    homeIntroEyebrow: strAllowEmpty(data.homeIntroEyebrow, d.homeIntroEyebrow, 120),
    homeIntroTitle: strOrFallback(data.homeIntroTitle, d.homeIntroTitle, 160),
    homeIntroBody: strOrFallback(data.homeIntroBody, d.homeIntroBody, 600),
    homeIntroNote: strAllowEmpty(data.homeIntroNote, d.homeIntroNote, 300),
    ctaTitle: strOrFallback(data.ctaTitle, d.ctaTitle, 140),
    ctaSubtitle: strOrFallback(data.ctaSubtitle, d.ctaSubtitle, 320),
    legalOwnerName: strAllowEmpty(data.legalOwnerName, d.legalOwnerName, 160),
    legalOwnerId: strAllowEmpty(data.legalOwnerId, d.legalOwnerId, 40),
    legalOwnerAddress: strAllowEmpty(data.legalOwnerAddress, d.legalOwnerAddress, 240),
    legalOwnerCity: strAllowEmpty(data.legalOwnerCity, d.legalOwnerCity, 120),
    showCollaborators:
      typeof data.showCollaborators === 'boolean' ? data.showCollaborators : d.showCollaborators,
    showCalculator:
      typeof data.showCalculator === 'boolean' ? data.showCalculator : d.showCalculator,
    showStatusLookup:
      typeof data.showStatusLookup === 'boolean' ? data.showStatusLookup : d.showStatusLookup,
    showWhatsApp: typeof data.showWhatsApp === 'boolean' ? data.showWhatsApp : d.showWhatsApp,
    calculatorRates: parseCalculatorRatesJson(data.calculatorRatesJson),
  };
}

export async function fetchPublicSiteConfig(): Promise<EditableSiteConfig> {
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'public'));
    if (!snap.exists()) return DEFAULT_EDITABLE_SITE_CONFIG;
    return mergeSiteConfig(snap.data() as Record<string, unknown>);
  } catch {
    return DEFAULT_EDITABLE_SITE_CONFIG;
  }
}

export async function saveAdminSiteConfig(config: EditableSiteConfig): Promise<void> {
  const path = 'siteConfig/public';
  const payload = {
    brandName: config.brandName.trim().slice(0, 80) || DEFAULT_EDITABLE_SITE_CONFIG.brandName,
    tagline: config.tagline.trim().slice(0, 160),
    logoUrl: sanitizeSafeUrl(config.logoUrl, LOGO_URL),
    businessMode:
      config.businessMode === 'ejecucion_directa' ? 'ejecucion_directa' : 'intermediacion',
    footerDescription: config.footerDescription.trim().slice(0, 360),
    serviceArea: config.serviceArea.trim().slice(0, 160),
    schedule: config.schedule.trim().slice(0, 120),
    whatsappNumber: config.whatsappNumber.replace(/\D/g, '').slice(0, 20),
    whatsappDisplay: config.whatsappDisplay.trim().slice(0, 30),
    contactEmail: config.contactEmail.trim().slice(0, 160),
    instagramHandle: config.instagramHandle.trim().replace(/^@/, '').slice(0, 60),
    primaryColor: sanitizeHex(config.primaryColor, DEFAULT_EDITABLE_SITE_CONFIG.primaryColor),
    accentColor: sanitizeHex(config.accentColor, DEFAULT_EDITABLE_SITE_CONFIG.accentColor),
    goldColor: sanitizeHex(config.goldColor, DEFAULT_EDITABLE_SITE_CONFIG.goldColor),
    heroTitle: config.heroTitle.trim().slice(0, 160),
    heroSubtitle: config.heroSubtitle.trim().slice(0, 500),
    heroPrimaryCta: config.heroPrimaryCta.trim().slice(0, 60),
    heroSecondaryCta: config.heroSecondaryCta.trim().slice(0, 60),
    heroBullets: config.heroBullets.trim().slice(0, 500),
    homeIntroEyebrow: config.homeIntroEyebrow.trim().slice(0, 120),
    homeIntroTitle: config.homeIntroTitle.trim().slice(0, 160),
    homeIntroBody: config.homeIntroBody.trim().slice(0, 600),
    homeIntroNote: config.homeIntroNote.trim().slice(0, 300),
    ctaTitle: config.ctaTitle.trim().slice(0, 140),
    ctaSubtitle: config.ctaSubtitle.trim().slice(0, 320),
    legalOwnerName: config.legalOwnerName.trim().slice(0, 160),
    legalOwnerId: config.legalOwnerId.trim().slice(0, 40),
    legalOwnerAddress: config.legalOwnerAddress.trim().slice(0, 240),
    legalOwnerCity: config.legalOwnerCity.trim().slice(0, 120),
    showCollaborators: Boolean(config.showCollaborators),
    showCalculator: Boolean(config.showCalculator),
    showStatusLookup: Boolean(config.showStatusLookup),
    showWhatsApp: Boolean(config.showWhatsApp),
    calculatorRatesJson: JSON.stringify(config.calculatorRates).slice(0, 4000),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'siteConfig', 'public'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetAdminSiteConfig(): Promise<void> {
  const path = 'siteConfig/public';
  try {
    await deleteDoc(doc(db, 'siteConfig', 'public'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
