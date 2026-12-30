import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  IMAGES,
  LEGAL_OWNER,
  LOGO_URL,
  SEO_LANDING_PAGES,
  type SeoLandingPage,
  SERVICE_ZONES,
  type ServiceZoneItem,
  SITE_CONFIG,
} from '../config/site';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { serializeJsonWithLimit } from '../utils/safeJson';
import {
  EMPTY_TRACKING_CONFIG,
  sanitizeGaId,
  sanitizeGoogleAdsId,
  sanitizeGoogleAdsLabel,
  type TrackingConfig,
} from '../utils/analytics';

import {
  type CommissionConfig,
  DEFAULT_COMMISSION_CONFIG,
  parseCommissionConfigJson,
} from '../utils/commissions';

import {
  type CalculatorAdvancedConfig,
  type CalculatorRateOverride,
  type CalculatorRatesMap,
  DEFAULT_CALCULATOR_CONFIG,
  DEFAULT_CALCULATOR_RATES,
  parseCalculatorConfigJson,
  serializeCalculatorConfig,
} from '../utils/calculatorConfig';

export type { CalculatorAdvancedConfig, CalculatorRateOverride, CalculatorRatesMap };
export { DEFAULT_CALCULATOR_CONFIG, DEFAULT_CALCULATOR_RATES };

export type BusinessMode = 'intermediacion' | 'ejecucion_directa';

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
  legalRepName: string;
  legalRepRole: string;
  legalRepId: string;
  legalFiscalAddress: string;
  legalRegistryData: string;
  legalBillingEmail: string;
  showCollaborators: boolean;
  showCalculator: boolean;
  showStatusLookup: boolean;
  showWhatsApp: boolean;
  calculatorRates: CalculatorRatesMap;
  calculatorConfig: CalculatorAdvancedConfig;
  serviceZones: ServiceZoneItem[];
  tracking: TrackingConfig;
  commissionConfig: CommissionConfig;
}

export type SiteConfig = EditableSiteConfig;

export const DEFAULT_EDITABLE_SITE_CONFIG: EditableSiteConfig = {
  brandName: SITE_CONFIG.brandName,
  tagline: 'Tu conexión con profesionales de reformas.',
  logoUrl: LOGO_URL,
  businessMode: 'intermediacion',
  footerDescription:
    'Reformatec es un servicio de intermediación comercial que facilita el contacto entre clientes y empresas colaboradoras del sector de reformas.',
  serviceArea: 'Madrid, Alicante, Málaga y otras provincias',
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
  homeIntroEyebrow: 'Madrid, Alicante, Málaga y otras provincias · Intermediación comercial',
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
  legalRepName: '',
  legalRepRole: '',
  legalRepId: '',
  legalFiscalAddress: '',
  legalRegistryData: '',
  legalBillingEmail: '',
  showCollaborators: true,
  showCalculator: true,
  showStatusLookup: true,
  showWhatsApp: true,
  calculatorRates: DEFAULT_CALCULATOR_RATES,
  calculatorConfig: DEFAULT_CALCULATOR_CONFIG,
  serviceZones: SERVICE_ZONES,
  tracking: EMPTY_TRACKING_CONFIG,
  commissionConfig: DEFAULT_COMMISSION_CONFIG,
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

function sanitizeZoneRegion(raw: unknown): ServiceZoneItem['region'] {
  if (raw === 'madrid' || raw === 'levante' || raw === 'malaga' || raw === 'otros') return raw;
  return 'otros';
}

export function createServiceZoneId(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const rand = Math.random().toString(36).slice(2, 6);
  return base ? `${base}-${rand}` : `zona-${rand}`;
}

export function sanitizeServiceZoneSlug(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 120);
  if (!trimmed) return undefined;
  if (/^\/[a-zA-Z0-9_-]+$/.test(trimmed)) return trimmed;
  return undefined;
}

export function isCatchAllZone(zone: Pick<ServiceZoneItem, 'name' | 'region'>): boolean {
  return zone.region === 'otros' && /\b(otros|otras|resto|todas)\b/i.test(zone.name);
}

export function buildZoneSlug(name: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  if (!clean) return '';
  return clean.startsWith('reformas-') ? `/${clean}` : `/reformas-${clean}`;
}

export function resolveZonePageSlug(zone: ServiceZoneItem): string | undefined {
  const explicit = sanitizeServiceZoneSlug(zone.slug);
  if (explicit) return explicit;
  if (isCatchAllZone(zone)) return undefined;
  return buildZoneSlug(zone.name) || undefined;
}

export function getZoneRegionLabel(region: ServiceZoneItem['region']): string {
  if (region === 'madrid') return 'Comunidad de Madrid';
  if (region === 'levante') return 'Comunidad Valenciana';
  if (region === 'malaga') return 'Provincia de Málaga';
  return 'España';
}

const DYNAMIC_ZONE_IMAGES = [
  IMAGES.integral,
  IMAGES.kitchen,
  IMAGES.bathroom,
  IMAGES.commercial,
  IMAGES.ctaLiving,
] as const;

function pickZoneImage(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return DYNAMIC_ZONE_IMAGES[hash % DYNAMIC_ZONE_IMAGES.length];
}

export function buildDynamicSeoLandingPage(
  zone: ServiceZoneItem,
  brandName: string = SITE_CONFIG.brandName,
): SeoLandingPage {
  const city = zone.name.trim();
  const note = zone.note?.trim();
  const regionLabel = getZoneRegionLabel(zone.region);
  const slug = resolveZonePageSlug(zone) || buildZoneSlug(city) || '/zonas';
  const eyebrow =
    regionLabel === 'España'
      ? `Zona de servicio · ${note || 'Cobertura en España'}`
      : `Zona de servicio · ${regionLabel}`;

  return {
    slug,
    kind: 'zona',
    shortLabel: city,
    metaTitle: `Reformas en ${city} | ${brandName}`,
    eyebrow,
    title: `Reformas en ${city} con profesionales adecuados a tu proyecto`,
    subtitle: note
      ? `Te ayudamos a contactar con empresas colaboradoras para reformas integrales, cocinas, baños y locales en ${city} (${note}).`
      : `Te ayudamos a contactar con empresas colaboradoras para reformas integrales, cocinas, baños y locales en ${city} y alrededores.`,
    description: `Cuéntanos qué espacio quieres transformar en ${city}, una estimación aproximada y tu plazo ideal. Revisamos tu solicitud para localizar profesionales especializados disponibles en la zona.`,
    highlights: [
      `Reformas integrales de viviendas y pisos en ${city}`,
      'Renovación de cocinas, baños e instalaciones',
      'Acondicionamiento de locales y oficinas',
      'Solicitud inicial gratuita y sin compromiso',
    ],
    image: pickZoneImage(city),
    imageAlt: `Proyecto de reforma contemporánea en ${city}`,
    defaultService: 'Reforma integral',
    defaultLocation: city,
  };
}

export function buildAllSeoLandingPages(
  serviceZones: ServiceZoneItem[],
  brandName: string = SITE_CONFIG.brandName,
): SeoLandingPage[] {
  const pages: SeoLandingPage[] = [...SEO_LANDING_PAGES];
  const seen = new Set(pages.map((p) => p.slug));

  for (const zone of serviceZones) {
    const slug = resolveZonePageSlug(zone);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    pages.push(buildDynamicSeoLandingPage(zone, brandName));
  }

  return pages;
}

export function parseTrackingConfigJson(raw: unknown): TrackingConfig {
  if (typeof raw !== 'string' || !raw.trim()) return EMPTY_TRACKING_CONFIG;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      gaMeasurementId: sanitizeGaId(parsed.gaMeasurementId),
      googleAdsId: sanitizeGoogleAdsId(parsed.googleAdsId),
      googleAdsConversionLabel: sanitizeGoogleAdsLabel(parsed.googleAdsConversionLabel),
    };
  } catch {
    return EMPTY_TRACKING_CONFIG;
  }
}

export function serializeTrackingConfig(tracking: TrackingConfig | undefined): string {
  const clean: TrackingConfig = {
    gaMeasurementId: sanitizeGaId(tracking?.gaMeasurementId),
    googleAdsId: sanitizeGoogleAdsId(tracking?.googleAdsId),
    googleAdsConversionLabel: sanitizeGoogleAdsLabel(tracking?.googleAdsConversionLabel),
  };
  return serializeJsonWithLimit(clean, 1000, 'Configuración de analítica');
}

export function parseServiceZonesJson(raw: unknown): ServiceZoneItem[] {
  if (typeof raw !== 'string' || !raw.trim()) return SERVICE_ZONES;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SERVICE_ZONES;
    const cleaned: ServiceZoneItem[] = [];
    for (const item of parsed.slice(0, 60)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
      if (!name) continue;
      const id =
        typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(obj.id.trim())
          ? obj.id.trim()
          : createServiceZoneId(name);
      const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 120) : '';
      const region = sanitizeZoneRegion(obj.region);
      const slug = sanitizeServiceZoneSlug(obj.slug);
      cleaned.push(slug ? { id, name, note, region, slug } : { id, name, note, region });
    }
    return cleaned;
  } catch {
    return SERVICE_ZONES;
  }
}

export function serializeServiceZones(zones: ServiceZoneItem[]): string {
  const sanitized = zones
    .filter((z) => z.name.trim().length > 0)
    .slice(0, 60)
    .map((z) => {
      const slug = sanitizeServiceZoneSlug(z.slug);
      const base = {
        id: z.id.trim().slice(0, 60) || createServiceZoneId(z.name),
        name: z.name.trim().slice(0, 80),
        note: z.note.trim().slice(0, 120),
        region: sanitizeZoneRegion(z.region),
      };
      return slug ? { ...base, slug } : base;
    });
  return serializeJsonWithLimit(sanitized, 8000, 'Zonas de servicio');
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
    legalRepName: strAllowEmpty(data.legalRepName, d.legalRepName, 120),
    legalRepRole: strAllowEmpty(data.legalRepRole, d.legalRepRole, 80),
    legalRepId: strAllowEmpty(data.legalRepId, d.legalRepId, 40),
    legalFiscalAddress: strAllowEmpty(data.legalFiscalAddress, d.legalFiscalAddress, 240),
    legalRegistryData: strAllowEmpty(data.legalRegistryData, d.legalRegistryData, 240),
    legalBillingEmail: strAllowEmpty(data.legalBillingEmail, d.legalBillingEmail, 160),
    showCollaborators:
      typeof data.showCollaborators === 'boolean' ? data.showCollaborators : d.showCollaborators,
    showCalculator:
      typeof data.showCalculator === 'boolean' ? data.showCalculator : d.showCalculator,
    showStatusLookup:
      typeof data.showStatusLookup === 'boolean' ? data.showStatusLookup : d.showStatusLookup,
    showWhatsApp: typeof data.showWhatsApp === 'boolean' ? data.showWhatsApp : d.showWhatsApp,
    calculatorRates: parseCalculatorRatesJson(data.calculatorRatesJson),
    calculatorConfig: parseCalculatorConfigJson(data.calculatorConfigJson),
    serviceZones: parseServiceZonesJson(data.serviceZonesJson),
    tracking: parseTrackingConfigJson(data.trackingConfigJson),
    commissionConfig: parseCommissionConfigJson(
      typeof data.commissionConfigJson === 'string' ? data.commissionConfigJson : undefined,
    ),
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
    legalRepName: (config.legalRepName || '').trim().slice(0, 120),
    legalRepRole: (config.legalRepRole || '').trim().slice(0, 80),
    legalRepId: (config.legalRepId || '').trim().slice(0, 40),
    legalFiscalAddress: (config.legalFiscalAddress || '').trim().slice(0, 240),
    legalRegistryData: (config.legalRegistryData || '').trim().slice(0, 240),
    legalBillingEmail: (config.legalBillingEmail || '').trim().slice(0, 160),
    showCollaborators: Boolean(config.showCollaborators),
    showCalculator: Boolean(config.showCalculator),
    showStatusLookup: Boolean(config.showStatusLookup),
    showWhatsApp: Boolean(config.showWhatsApp),
    calculatorRatesJson: serializeJsonWithLimit(
      config.calculatorRates,
      4000,
      'Tarifas base de la calculadora',
    ),
    calculatorConfigJson: serializeCalculatorConfig(config.calculatorConfig),
    serviceZonesJson: serializeServiceZones(config.serviceZones),
    trackingConfigJson: serializeTrackingConfig(config.tracking),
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
