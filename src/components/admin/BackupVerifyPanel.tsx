import { AlertTriangle, CheckCircle2, FileJson, Upload } from 'lucide-react';
import { type ChangeEvent, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';

const RESTORABLE_CONFIG_COLLECTIONS = new Set([
  'adminSettings',
  'siteConfig',
  'contractTemplates',
]);

interface VerifiedBackupReport {
  filename: string;
  exportedAt: string;
  exportedBy: string;
  schemaVersion: string;
  totalDocs: number;
  counts: Array<{ name: string; count: number; failed: boolean }>;
  sourceErrors: string[];
  invoiceWarnings: string[];
  parsedCollections: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
}

interface BackupVerifyPanelProps {
  onNotify?: (msg: string) => void;
}

export function BackupVerifyPanel({ onNotify }: BackupVerifyPanelProps) {
  const [report, setReport] = useState<VerifiedBackupReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setReport(null);
    setConfirmRestore(false);
    setRestoreMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setError('El archivo supera el límite de 25 MB.');
      return;
    }
    try {
      const text = await file.text();
      const raw = JSON.parse(text) as {
        schemaVersion?: string;
        exportedAt?: string;
        exportedBy?: string;
        errors?: Record<string, string>;
        collections?: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
      };
      if (!raw || typeof raw !== 'object' || !raw.collections || typeof raw.collections !== 'object') {
        setError('El JSON no tiene el formato de copia de seguridad de Reformatec.');
        return;
      }

      const sourceErrors = raw.errors
        ? Object.entries(raw.errors).map(([col, msg]) => `${col}: ${msg}`)
        : [];
      const counts: VerifiedBackupReport['counts'] = [];
      let totalDocs = 0;

      for (const [name, list] of Object.entries(raw.collections)) {
        const len = Array.isArray(list) ? list.length : 0;
        totalDocs += len;
        counts.push({
          name,
          count: len,
          failed: Boolean(raw.errors && raw.errors[name]),
        });
      }

      const invoiceWarnings: string[] = [];
      const invoices = raw.collections.invoices;
      if (Array.isArray(invoices)) {
        for (const item of invoices) {
          const d = item?.data || {};
          if (d.status && d.status !== 'borrador' && (!d.hash || !d.previousHash || !d.chainIndex)) {
            invoiceWarnings.push(
              `Factura ${String(d.invoiceNumber || item.id)} emitida sin campos completos de cadena SIF.`,
            );
          }
        }
      }

      setReport({
        filename: file.name,
        exportedAt: String(raw.exportedAt || 'Desconocida'),
        exportedBy: String(raw.exportedBy || 'Desconocido'),
        schemaVersion: String(raw.schemaVersion || '1.0'),
        totalDocs,
        counts,
        sourceErrors,
        invoiceWarnings,
        parsedCollections: raw.collections,
      });
    } catch {
      setError('No se pudo leer el archivo JSON. Comprueba que no esté dañado.');
    }
    e.target.value = '';
  };

  const handleSafeRestoreConfig = async () => {
    if (!report) return;
    setRestoring(true);
    setError(null);
    setRestoreMsg(null);
    let restoredCount = 0;
    try {
      for (const colName of RESTORABLE_CONFIG_COLLECTIONS) {
        const items = report.parsedCollections[colName];
        if (!Array.isArray(items)) continue;
        for (const entry of items) {
          if (!entry?.id || !entry?.data || typeof entry.data !== 'object') continue;
          await setDoc(doc(db, colName, entry.id), {
            ...entry.data,
            updatedAt: serverTimestamp(),
          });
          restoredCount += 1;
        }
      }
      const msg = `Configuración restaurada de forma segura (${restoredCount} documento(s)). Facturas, contadores y auditoría no se modificaron.`;
      setRestoreMsg(msg);
      setConfirmRestore(false);
      onNotify?.(msg);
    } catch {
      setError(
        'No se pudo completar la restauración de configuración. Comprueba tus permisos de superadmin.',
      );
    } finally {
      setRestoring(false);
    }
  };

  const restorableTotal = report
    ? Array.from(RESTORABLE_CONFIG_COLLECTIONS).reduce(
        (sum, name) => sum + (report.parsedCollections[name]?.length || 0),
        0,
      )
    : 0;

  return (
    <div className="space-y-2.5 border-t border-[#14263D]/10 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#14263D]">
          <FileJson className="h-3.5 w-3.5 text-[#005AA7]" />
          Verificar copia JSON / restaurar configuración
        </span>
        <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/25 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]">
          <Upload className="h-3.5 w-3.5" />
          Analizar archivo JSON
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </label>
      </div>

      {error && (
        <p className="border border-[#9b1c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs text-[#9b1c1c]">
          {error}
        </p>
      )}

      {restoreMsg && (
        <p className="border border-[#15803d]/30 bg-[#f4fbf6] px-3 py-2 text-xs text-[#15803d]">
          {restoreMsg}
        </p>
      )}

      {report && (
        <div className="space-y-2.5 border border-[#14263D]/15 bg-[#F5F6F7] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#14263D]">{report.filename}</span>
            <span className="text-[11px] text-[#5a6470]">
              v{report.schemaVersion} · {report.totalDocs} docs · {report.exportedAt.slice(0, 10)}
            </span>
          </div>

          {report.sourceErrors.length > 0 && (
            <div className="flex items-start gap-2 border border-[#9b1c1c]/30 bg-[#fef2f2] px-2.5 py-2 text-[11px] text-[#9b1c1c]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <p className="font-bold">La copia registró errores de lectura:</p>
                <ul className="mt-0.5 list-disc pl-4">
                  {report.sourceErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {report.invoiceWarnings.length > 0 && (
            <div className="border border-[#C69A57]/45 bg-[#faf4e8] px-2.5 py-2 text-[11px] text-[#8a6328]">
              {report.invoiceWarnings.length} factura(s) emitida(s) con datos de cadena SIF incompletos.
            </div>
          )}

          {report.sourceErrors.length === 0 && report.invoiceWarnings.length === 0 && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#15803d]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Estructura verificada sin errores de exportación ni avisos en facturas.
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-3">
            {report.counts.map((c) => (
              <div
                key={c.name}
                className={`flex items-center justify-between border px-2 py-1 ${
                  c.failed
                    ? 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
                    : 'border-[#14263D]/10 bg-white text-[#14263D]'
                }`}
              >
                <span className="truncate font-mono text-[10px]">{c.name}</span>
                <strong className="ml-2 tabular-nums">{c.count}</strong>
              </div>
            ))}
          </div>

          {restorableTotal > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#14263D]/10 pt-2">
              <span className="text-[11px] text-[#5a6470]">
                Restauración segura disponible solo para configuración ({restorableTotal} docs:
                ajustes, web y plantillas).
              </span>
              {!confirmRestore ? (
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => setConfirmRestore(true)}
                  className="cursor-pointer border border-[#005AA7]/35 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#005AA7] hover:bg-[#eef5fb]"
                >
                  Restaurar configuración
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => void handleSafeRestoreConfig()}
                    className="cursor-pointer bg-[#14263D] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                  >
                    {restoring ? 'Restaurando…' : 'Confirmar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRestore(false)}
                    className="cursor-pointer border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] font-semibold"
                  >
                    No
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
