import { type CollaboratorRecord } from '../services/collaboratorsStore';
import { getUtf8ByteLength, truncateUtf8 } from './commissions';

export type ComplianceDocKey =
  | 'alta_autonomo_sl'
  | 'hacienda_corriente'
  | 'seguridad_social'
  | 'seguro_rc';

export type ComplianceDocStatus = 'pendiente' | 'vigente' | 'caducado' | 'no_aplica';

export interface ComplianceDocItem {
  key: ComplianceDocKey;
  status: ComplianceDocStatus;
  expiryDate?: string;
  reference?: string;
  note?: string;
}

export const COMPLIANCE_DOC_LABELS: Record<ComplianceDocKey, string> = {
  alta_autonomo_sl: 'Alta autónomo / Escritura SL (IAE)',
  hacienda_corriente: 'Certificado al corriente Hacienda (AEAT)',
  seguridad_social: 'Certificado al corriente Seguridad Social',
  seguro_rc: 'Seguro de Responsabilidad Civil',
};

export const COMPLIANCE_DOC_KEYS: ComplianceDocKey[] = [
  'alta_autonomo_sl',
  'hacienda_corriente',
  'seguridad_social',
  'seguro_rc',
];

export function parseComplianceDocs(raw?: string): ComplianceDocItem[] {
  let map = new Map<ComplianceDocKey, ComplianceDocItem>();
  if (raw && raw.trim()) {
    try {
      const arr = JSON.parse(raw) as unknown[];
      if (Array.isArray(arr)) {
        for (const item of arr) {
          const it = item as Partial<ComplianceDocItem>;
          if (it.key && COMPLIANCE_DOC_KEYS.includes(it.key)) {
            const st: ComplianceDocStatus =
              it.status === 'vigente' || it.status === 'caducado' || it.status === 'no_aplica'
                ? it.status
                : 'pendiente';
            map.set(it.key, {
              key: it.key,
              status: st,
              expiryDate:
                typeof it.expiryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(it.expiryDate)
                  ? it.expiryDate
                  : undefined,
              reference: typeof it.reference === 'string' ? it.reference.slice(0, 120) : undefined,
              note: typeof it.note === 'string' ? it.note.slice(0, 240) : undefined,
            });
          }
        }
      }
    } catch {
      map = new Map();
    }
  }
  return COMPLIANCE_DOC_KEYS.map(
    (key) => map.get(key) || { key, status: 'pendiente' as ComplianceDocStatus },
  );
}

export function serializeComplianceDocs(items: ComplianceDocItem[]): string {
  const copy = [...items];
  while (copy.length > 1 && getUtf8ByteLength(JSON.stringify(copy)) > 5950) {
    copy.pop();
  }
  return truncateUtf8(JSON.stringify(copy), 5950);
}

export type TrafficLight = 'verde' | 'ambar' | 'rojo';

export interface ComplianceSummary {
  light: TrafficLight;
  label: string;
  validCount: number;
  requiredCount: number;
  expiredDocs: string[];
  expiringSoonDocs: string[];
  missingDocs: string[];
}

export function computeComplianceSummary(
  collab: Pick<CollaboratorRecord, 'complianceJson' | 'hasInsurance' | 'insuranceExpiryDate'>,
  todayIso?: string,
): ComplianceSummary {
  const today = todayIso || new Date().toISOString().slice(0, 10);
  const soonDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const docs = parseComplianceDocs(collab.complianceJson);

  // Sync legacy seguro_rc if not explicitly set
  const rcDoc = docs.find((d) => d.key === 'seguro_rc');
  if (rcDoc && rcDoc.status === 'pendiente' && (collab.hasInsurance || collab.insuranceExpiryDate)) {
    rcDoc.status = 'vigente';
    if (!rcDoc.expiryDate && collab.insuranceExpiryDate) rcDoc.expiryDate = collab.insuranceExpiryDate;
  }

  let validCount = 0;
  let requiredCount = 0;
  const expiredDocs: string[] = [];
  const expiringSoonDocs: string[] = [];
  const missingDocs: string[] = [];

  for (const d of docs) {
    if (d.status === 'no_aplica') continue;
    requiredCount += 1;
    const label = COMPLIANCE_DOC_LABELS[d.key];
    if (d.status === 'caducado' || (d.expiryDate && d.expiryDate < today)) {
      expiredDocs.push(label);
    } else if (d.status === 'vigente') {
      validCount += 1;
      if (d.expiryDate && d.expiryDate <= soonDate) {
        expiringSoonDocs.push(label);
      }
    } else {
      missingDocs.push(label);
    }
  }

  if (expiredDocs.length > 0) {
    return {
      light: 'rojo',
      label: `Documentación caducada (${expiredDocs.length})`,
      validCount,
      requiredCount,
      expiredDocs,
      expiringSoonDocs,
      missingDocs,
    };
  }
  if (missingDocs.length === 0 && expiringSoonDocs.length === 0) {
    return {
      light: 'verde',
      label: 'Documentación al día',
      validCount,
      requiredCount,
      expiredDocs,
      expiringSoonDocs,
      missingDocs,
    };
  }
  return {
    light: 'ambar',
    label:
      expiringSoonDocs.length > 0
        ? `Próxima a caducar (${expiringSoonDocs.length})`
        : `Pendiente (${missingDocs.length}/${requiredCount})`,
    validCount,
    requiredCount,
    expiredDocs,
    expiringSoonDocs,
    missingDocs,
  };
}

export const TRAFFIC_LIGHT_STYLES: Record<TrafficLight, string> = {
  verde: 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]',
  ambar: 'border-[#C69A57]/45 bg-[#faf4e8] text-[#8a6328]',
  rojo: 'border-[#9b1c1c]/25 bg-[#fef2f2] text-[#9b1c1c]',
};

// ---------------- Project Work Milestones ----------------
export interface WorkMilestone {
  id: string;
  phase: string;
  title: string;
  date?: string;
  completed: boolean;
  note?: string;
  photoUrl?: string;
  photoStage?: 'antes' | 'durante' | 'despues';
}

export const DEFAULT_MILESTONE_TEMPLATES: Array<{ phase: string; title: string }> = [
  { phase: 'Inicio', title: 'Visita técnica y replanteo' },
  { phase: 'Demolición', title: 'Retirada y preparación de obra' },
  { phase: 'Instalaciones', title: 'Fontanería, electricidad y climatización' },
  { phase: 'Acabados', title: 'Revestimientos, carpintería y pintura' },
  { phase: 'Cierre', title: 'Revisión final y acta de conformidad' },
];

export function parseWorkMilestones(raw?: string): WorkMilestone[] {
  if (!raw || !raw.trim()) return [];
  try {
    const arr = JSON.parse(raw) as unknown[];
    if (!Array.isArray(arr)) return [];
    return arr
      .map((item) => {
        const it = item as Partial<WorkMilestone>;
        const safeUrl =
          typeof it.photoUrl === 'string' &&
          /^https:\/\/[^\s]+$/i.test(it.photoUrl.trim())
            ? it.photoUrl.trim().slice(0, 400)
            : undefined;
        return {
          id: String(it.id || `ms_${Math.random().toString(36).slice(2, 8)}`),
          phase: String(it.phase || 'Obra').slice(0, 40),
          title: String(it.title || '').slice(0, 120),
          date:
            typeof it.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(it.date)
              ? it.date
              : undefined,
          completed: Boolean(it.completed),
          note: typeof it.note === 'string' ? it.note.slice(0, 300) : undefined,
          photoUrl: safeUrl,
          photoStage:
            it.photoStage === 'antes' || it.photoStage === 'durante' || it.photoStage === 'despues'
              ? it.photoStage
              : undefined,
        };
      })
      .filter((m) => m.title.trim().length > 0);
  } catch {
    return [];
  }
}

export function serializeWorkMilestones(items: WorkMilestone[]): string {
  const copy = [...items];
  while (copy.length > 1 && getUtf8ByteLength(JSON.stringify(copy)) > 11900) {
    copy.pop();
  }
  return truncateUtf8(JSON.stringify(copy), 11900);
}

export function computeMilestoneProgress(items: WorkMilestone[]): number {
  if (items.length === 0) return 0;
  const done = items.filter((m) => m.completed).length;
  return Math.round((done / items.length) * 100);
}

export function serializePublicMilestones(items: WorkMilestone[]): string {
  const safe = items.map((m) => ({
    phase: truncateUtf8(m.phase, 40),
    title: truncateUtf8(m.title, 100),
    date: m.date,
    completed: m.completed,
  }));
  while (safe.length > 1 && getUtf8ByteLength(JSON.stringify(safe)) > 3950) {
    safe.pop();
  }
  return truncateUtf8(JSON.stringify(safe), 3950);
}
