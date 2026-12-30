import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Hash,
  Loader2,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  collection,
  doc,
  documentId,
  type DocumentData,
  getDocs,
  limit,
  orderBy,
  type Query,
  query,
  type QueryDocumentSnapshot,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { db } from '../../lib/firebase';
import { recordAuditLog } from '../../services/auditLogsStore';
import { BackupVerifyPanel } from './BackupVerifyPanel';
import {
  formatSequentialReference,
  getAdminLeadCounter,
  purgeAdminData,
  setAdminNextLeadNumber,
} from '../../services/leadsStore';

interface AdminDataToolsProps {
  actorEmail?: string;
  actorRole?: string;
  onNotify?: (msg: string) => void;
  onDataPurged?: () => void;
}

const BACKUP_COLLECTIONS = [
  'leads',
  'leadStatuses',
  'collaborators',
  'clientAccounts',
  'properties',
  'contracts',
  'contractTemplates',
  'commercialProtections',
  'invoices',
  'invoiceCounters',
  'approvalTokens',
  'portalProjects',
  'portalSubmissions',
  'adminSettings',
  'siteConfig',
  'auditLogs',
  'admins',
] as const;

function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminDataTools({
  actorEmail = '',
  actorRole = 'superadmin',
  onNotify,
  onDataPurged,
}: AdminDataToolsProps) {
  const [counterYear, setCounterYear] = useState<number>(() => new Date().getFullYear());
  const [currentNext, setCurrentNext] = useState<number>(1);
  const [draftNext, setDraftNext] = useState<string>('1');
  const [loadingCounter, setLoadingCounter] = useState(true);
  const [savingCounter, setSavingCounter] = useState(false);
  const [counterFeedback, setCounterFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Full backup state
  const [exportingBackup, setExportingBackup] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // RGPD export / anonymize state
  const [rgpdQuery, setRgpdQuery] = useState('');
  const [rgpdBusy, setRgpdBusy] = useState(false);
  const [confirmAnonymize, setConfirmAnonymize] = useState(false);
  const [rgpdFeedback, setRgpdFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Test data purge state
  const [deleteLeads, setDeleteLeads] = useState(true);
  const [deleteCollaborators, setDeleteCollaborators] = useState(true);
  const [deletePortalData, setDeletePortalData] = useState(false);
  const [deleteApprovalTokens, setDeleteApprovalTokens] = useState(false);
  const [resetCounter, setResetCounter] = useState(true);
  const [showConfirmPurge, setShowConfirmPurge] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [purging, setPurging] = useState(false);
  const [purgeFeedback, setPurgeFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const loadCounter = useCallback(async () => {
    setLoadingCounter(true);
    try {
      const info = await getAdminLeadCounter();
      setCounterYear(info.year);
      setCurrentNext(info.nextNumber);
      setDraftNext(String(info.nextNumber));
    } catch {
      setCounterFeedback({
        type: 'err',
        text: 'No se pudo consultar el contador actual de referencias.',
      });
    } finally {
      setLoadingCounter(false);
    }
  }, []);

  useEffect(() => {
    void loadCounter();
  }, [loadCounter]);

  const parsedDraft = Math.trunc(Number(draftNext));
  const isDraftValid = Number.isFinite(parsedDraft) && parsedDraft >= 1 && parsedDraft <= 999999;

  const handleSaveCounter = async () => {
    if (!isDraftValid) {
      setCounterFeedback({
        type: 'err',
        text: 'Introduce un número entero entre 1 y 999999.',
      });
      return;
    }
    setSavingCounter(true);
    setCounterFeedback(null);
    try {
      const saved = await setAdminNextLeadNumber(parsedDraft, counterYear);
      setCurrentNext(saved.nextNumber);
      setDraftNext(String(saved.nextNumber));
      const preview = formatSequentialReference(saved.year, saved.nextNumber);
      const msg = `La próxima solicitud empezará en ${preview}.`;
      setCounterFeedback({ type: 'ok', text: msg });
      onNotify?.(msg);
    } catch {
      setCounterFeedback({
        type: 'err',
        text: 'No se pudo actualizar el número inicial. Comprueba tu conexión o permisos.',
      });
    } finally {
      setSavingCounter(false);
    }
  };

  const handleFullBackup = async () => {
    setExportingBackup(true);
    setBackupFeedback(null);
    try {
      const snapshot: Record<string, Array<{ id: string; data: Record<string, unknown> }>> = {};
      const readErrors: Record<string, string> = {};
      let totalDocs = 0;
      const PAGE_SIZE = 300;
      const MAX_PAGES = 100; // Safety ceiling: 30,000 docs/collection

      for (const colName of BACKUP_COLLECTIONS) {
        const docsAcc: Array<{ id: string; data: Record<string, unknown> }> = [];
        let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
        try {
          for (let page = 0; page < MAX_PAGES; page++) {
            const q: Query<DocumentData> = cursor
              ? query(
                  collection(db, colName),
                  orderBy(documentId()),
                  startAfter(cursor),
                  limit(PAGE_SIZE),
                )
              : query(collection(db, colName), orderBy(documentId()), limit(PAGE_SIZE));
            const snap = await getDocs(q);
            if (snap.empty) break;
            for (const d of snap.docs) {
              docsAcc.push({ id: d.id, data: d.data() as Record<string, unknown> });
            }
            if (snap.docs.length < PAGE_SIZE) break;
            cursor = snap.docs[snap.docs.length - 1];
          }
          snapshot[colName] = docsAcc;
          totalDocs += docsAcc.length;
        } catch (err) {
          snapshot[colName] = docsAcc;
          totalDocs += docsAcc.length;
          const code = String((err as { code?: string })?.code || 'error');
          readErrors[colName] =
            code === 'permission-denied'
              ? 'Permiso denegado al leer la colección'
              : `Error de lectura (${code})`;
        }
      }

      const errorEntries = Object.entries(readErrors);
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadJsonFile(`reformatec-backup-completo-${dateStr}.json`, {
        schemaVersion: '2.0',
        exportedAt: new Date().toISOString(),
        exportedBy: actorEmail,
        totalDocs,
        ...(errorEntries.length > 0 ? { errors: readErrors } : {}),
        collections: snapshot,
      });

      if (actorEmail) {
        await recordAuditLog({
          actorEmail,
          actorRole,
          action: 'backup_export_json',
          entityType: 'backup',
          summary:
            errorEntries.length > 0
              ? `Copia exportada con avisos (${totalDocs} docs, ${errorEntries.length} colección/es con error).`
              : `Copia de seguridad completa exportada (${totalDocs} documentos).`,
        });
      }

      if (errorEntries.length > 0) {
        const failedList = errorEntries.map(([c, m]) => `${c} (${m})`).join(', ');
        const msg = `Copia descargada con ${totalDocs} docs, pero fallaron ${errorEntries.length} colección/es: ${failedList}`;
        setBackupFeedback({ type: 'err', text: msg });
        onNotify?.(msg);
      } else {
        const msg = `Copia de seguridad completa exportada correctamente (${totalDocs} documentos en ${BACKUP_COLLECTIONS.length} colecciones).`;
        setBackupFeedback({ type: 'ok', text: msg });
        onNotify?.(msg);
      }
    } catch {
      setBackupFeedback({ type: 'err', text: 'No se pudo exportar la copia completa.' });
    } finally {
      setExportingBackup(false);
    }
  };

  const findMatchingLeadsForRgpd = async (raw: string) => {
    const clean = raw.trim();
    const isRef = /^RF-\d{4}-\d{4,6}$/i.test(clean);
    if (isRef) {
      const q = query(collection(db, 'leads'), where('referenceId', '==', clean.toUpperCase()), limit(50));
      return (await getDocs(q)).docs;
    }
    const q = query(collection(db, 'leads'), where('email', '==', clean.toLowerCase()), limit(50));
    return (await getDocs(q)).docs;
  };

  const handleRgpdExport = async () => {
    const clean = rgpdQuery.trim();
    if (clean.length < 5) {
      setRgpdFeedback({ type: 'err', text: 'Introduce un email válido o una referencia RF-AAAA-NNNN.' });
      return;
    }
    setRgpdBusy(true);
    setRgpdFeedback(null);
    try {
      const docs = await findMatchingLeadsForRgpd(clean);
      if (docs.length === 0) {
        setRgpdFeedback({ type: 'err', text: `No se encontraron expedientes para "${clean}".` });
        return;
      }
      const payload = {
        rgpdExportAt: new Date().toISOString(),
        query: clean,
        leads: docs.map((d) => ({ id: d.id, data: d.data() })),
      };
      downloadJsonFile(`rgpd-dossier-${new Date().toISOString().slice(0, 10)}.json`, payload);
      if (actorEmail) {
        await recordAuditLog({
          actorEmail,
          actorRole,
          action: 'rgpd_export',
          entityType: 'rgpd',
          entityRef: clean.slice(0, 80),
          summary: `Exportación RGPD realizada (${docs.length} expediente(s))`,
        });
      }
      setRgpdFeedback({
        type: 'ok',
        text: `Dossier RGPD exportado (${docs.length} expediente(s) coincidente(s)).`,
      });
    } catch {
      setRgpdFeedback({ type: 'err', text: 'No se pudo consultar o exportar los datos RGPD.' });
    } finally {
      setRgpdBusy(false);
    }
  };

  const handleRgpdAnonymize = async () => {
    const clean = rgpdQuery.trim();
    if (clean.length < 5) {
      setRgpdFeedback({ type: 'err', text: 'Introduce un email válido o una referencia RF-AAAA-NNNN.' });
      return;
    }
    setRgpdBusy(true);
    setRgpdFeedback(null);
    try {
      const docs = await findMatchingLeadsForRgpd(clean);
      if (docs.length === 0) {
        setRgpdFeedback({ type: 'err', text: `No se encontraron expedientes para "${clean}".` });
        setConfirmAnonymize(false);
        return;
      }
      for (const d of docs) {
        await updateDoc(doc(db, 'leads', d.id), {
          name: 'Datos anonimizados (RGPD)',
          phone: '000000000',
          email: 'anonimizado@rgpd.invalid',
          description: 'Descripción suprimida por solicitud de supresión/anonimización RGPD.',
          notes: 'Expediente anonimizado conforme al Art. 17 RGPD. Facturas/contratos fiscales conservados.',
          updatedAt: serverTimestamp(),
        });
      }
      if (actorEmail) {
        await recordAuditLog({
          actorEmail,
          actorRole,
          action: 'rgpd_anonymize',
          entityType: 'rgpd',
          entityRef: clean.slice(0, 80),
          summary: `Anonimización RGPD aplicada a ${docs.length} expediente(s). Facturación fiscal intacta.`,
        });
      }
      setConfirmAnonymize(false);
      const msg = `Se anonimizaron ${docs.length} expediente(s) preservando facturas y obligaciones fiscales.`;
      setRgpdFeedback({ type: 'ok', text: msg });
      onNotify?.(msg);
      onDataPurged?.();
    } catch {
      setRgpdFeedback({ type: 'err', text: 'No se pudo anonimizar los datos seleccionados.' });
    } finally {
      setRgpdBusy(false);
    }
  };

  const handleConfirmPurge = async () => {
    if (
      !deleteLeads &&
      !deleteCollaborators &&
      !deletePortalData &&
      !deleteApprovalTokens &&
      !resetCounter
    ) {
      setPurgeFeedback({ type: 'err', text: 'Selecciona al menos una opción para limpiar.' });
      return;
    }
    if (confirmWord.trim().toUpperCase() !== 'BORRAR') {
      setPurgeFeedback({ type: 'err', text: 'Escribe exactamente BORRAR para confirmar.' });
      return;
    }
    setPurging(true);
    setPurgeFeedback(null);
    try {
      const res = await purgeAdminData({
        deleteLeads,
        deleteCollaborators,
        deletePortalData,
        deleteApprovalTokens,
        resetCounter,
        year: counterYear,
      });
      const parts: string[] = [];
      if (deleteLeads) parts.push(`${res.deletedLeads} solicitudes/clientes`);
      if (deleteCollaborators) parts.push(`${res.deletedCollaborators} colaboradores`);
      if (deletePortalData) {
        parts.push(
          `${res.deletedPortalProjects} proyectos portal / ${res.deletedPortalSubmissions} reportes`,
        );
      }
      if (deleteApprovalTokens) parts.push(`${res.deletedApprovalTokens} enlaces aprobación`);
      if (res.counterResetToYear) {
        parts.push(`contador ${res.counterResetToYear} reiniciado a 0001`);
        setCurrentNext(1);
        setDraftNext('1');
      }
      if (actorEmail) {
        await recordAuditLog({
          actorEmail,
          actorRole,
          action: 'data_purge',
          entityType: 'config',
          summary: `Limpieza de datos de prueba: ${parts.join(', ')} (facturas oficiales intactas).`,
        });
      }
      const msg = `Limpieza completada: ${parts.join(', ')}.`;
      setPurgeFeedback({ type: 'ok', text: msg });
      setShowConfirmPurge(false);
      setConfirmWord('');
      onNotify?.(msg);
      onDataPurged?.();
    } catch {
      setPurgeFeedback({
        type: 'err',
        text: 'Ocurrió un error al borrar los datos. Vuelve a intentarlo.',
      });
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="mt-6 space-y-5">
      {/* Backup & RGPD row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="space-y-3 border border-[#14263D]/12 bg-white p-5">
          <div className="flex items-start gap-2.5">
            <DatabaseBackup className="mt-0.5 h-4 w-4 shrink-0 text-[#005AA7]" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
                9. Copia de seguridad completa (JSON)
              </h3>
              <p className="mt-1 text-xs text-[#5a6470]">
                Descarga paginada completa de todas las colecciones (incluyendo{' '}
                <code>auditLogs</code> y <code>admins</code>) sin tope de 500 documentos. Si alguna
                colección falla al leerse, se informa explícitamente.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={exportingBackup}
            onClick={() => void handleFullBackup()}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-50"
          >
            {exportingBackup ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <DatabaseBackup className="h-3.5 w-3.5" />
            )}
            Exportar copia completa JSON
          </button>
          {backupFeedback && (
            <div
              className={`flex items-start gap-2 border px-3 py-2 text-xs font-medium ${
                backupFeedback.type === 'ok'
                  ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
                  : 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
              }`}
            >
              <span>{backupFeedback.text}</span>
            </div>
          )}
          <BackupVerifyPanel onNotify={onNotify} />
        </section>

        <section className="space-y-3 border border-[#14263D]/12 bg-white p-5">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#15803d]" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
                10. Herramienta RGPD (exportar / anonimizar)
              </h3>
              <p className="mt-1 text-xs text-[#5a6470]">
                Localiza solicitudes por correo electrónico o referencia <code>RF-AAAA-NNNN</code>{' '}
                para atender derechos de acceso o supresión conservando facturas y contabilidad
                obligatoria.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={rgpdQuery}
              onChange={(e) => {
                setRgpdQuery(e.target.value);
                setConfirmAnonymize(false);
                setRgpdFeedback(null);
              }}
              placeholder="cliente@correo.com o RF-2026-0001"
              className="min-w-[210px] flex-1 border border-[#14263D]/20 px-3 py-2 text-xs text-[#14263D]"
            />
            <button
              type="button"
              disabled={rgpdBusy}
              onClick={() => void handleRgpdExport()}
              className="cursor-pointer border border-[#005AA7]/30 bg-[#eef5fb] px-3 py-2 text-xs font-semibold text-[#005AA7] disabled:opacity-50"
            >
              Exportar dossier
            </button>
            {!confirmAnonymize ? (
              <button
                type="button"
                disabled={rgpdBusy}
                onClick={() => setConfirmAnonymize(true)}
                className="cursor-pointer border border-[#9b1c1c]/30 bg-[#fef2f2] px-3 py-2 text-xs font-semibold text-[#9b1c1c] disabled:opacity-50"
              >
                Anonimizar
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={rgpdBusy}
                  onClick={() => void handleRgpdAnonymize()}
                  className="cursor-pointer bg-[#9b1c1c] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAnonymize(false)}
                  className="cursor-pointer border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs font-semibold text-[#14263D]"
                >
                  No
                </button>
              </>
            )}
          </div>
          {rgpdFeedback && (
            <div
              className={`border px-3 py-2 text-xs font-medium ${
                rgpdFeedback.type === 'ok'
                  ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
                  : 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
              }`}
            >
              {rgpdFeedback.text}
            </div>
          )}
        </section>
      </div>

      {/* Reference counter & test data purge */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="space-y-4 border border-[#14263D]/12 bg-white p-5">
          <div className="flex items-start gap-2.5">
            <Hash className="mt-0.5 h-4 w-4 shrink-0 text-[#005AA7]" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
                11. Numeración inicial de referencias
              </h3>
              <p className="mt-1 text-xs text-[#5a6470]">
                Elige desde qué número empezarán las próximas solicitudes nuevas del año{' '}
                <strong>{counterYear}</strong>.
              </p>
            </div>
          </div>

          {loadingCounter ? (
            <div className="flex items-center gap-2 text-xs text-[#5a6470]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#005AA7]" />
              Leyendo contador actual...
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[160px] flex-1">
                  <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                    Próximo número (1 – 999999)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999999}
                    step={1}
                    value={draftNext}
                    onChange={(e) => {
                      setDraftNext(e.target.value);
                      setCounterFeedback(null);
                    }}
                    className="w-full border border-[#14263D]/20 bg-white px-3 py-2 font-mono text-sm text-[#14263D] focus:border-[#005AA7] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingCounter || !isDraftValid}
                  onClick={() => void handleSaveCounter()}
                  className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingCounter ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Guardar número
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/10 bg-[#F5F6F7] px-3 py-2 text-xs">
                <span className="text-[#5a6470]">
                  Actual guardada:{' '}
                  <strong className="font-mono text-[#14263D]">
                    {formatSequentialReference(counterYear, currentNext)}
                  </strong>
                </span>
                {isDraftValid && (
                  <span className="text-[#005AA7]">
                    Vista previa:{' '}
                    <strong className="font-mono">
                      {formatSequentialReference(counterYear, parsedDraft)}
                    </strong>
                  </span>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-[#5a6470]">
                Si aún tienes solicitudes antiguas guardadas, no pongas un número inferior al último
                emitido para evitar referencias duplicadas.
              </p>
            </div>
          )}

          {counterFeedback && (
            <div
              className={`flex items-start gap-2 border px-3 py-2 text-xs font-medium ${
                counterFeedback.type === 'ok'
                  ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
                  : 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
              }`}
            >
              {counterFeedback.type === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{counterFeedback.text}</span>
            </div>
          )}
        </section>

        <section className="space-y-4 border border-[#9b1c1c]/25 bg-white p-5">
          <div className="flex items-start gap-2.5">
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-[#9b1c1c]" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#9b1c1c]">
                12. Limpiar datos de prueba
              </h3>
              <p className="mt-1 text-xs text-[#5a6470]">
                Elimina permanentemente los registros seleccionados antes de salir a producción. Las{' '}
                <strong>facturas oficiales y contadores SIF nunca se borran</strong> desde aquí.
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs text-[#14263D]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={deleteLeads}
                onChange={(e) => setDeleteLeads(e.target.checked)}
                className="h-4 w-4 accent-[#9b1c1c]"
              />
              <span>
                Solicitudes y estados públicos (<code>leads</code>, <code>leadStatuses</code>)
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={deleteCollaborators}
                onChange={(e) => setDeleteCollaborators(e.target.checked)}
                className="h-4 w-4 accent-[#9b1c1c]"
              />
              <span>
                Colaboradores (<code>collaborators</code>)
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={deletePortalData}
                onChange={(e) => setDeletePortalData(e.target.checked)}
                className="h-4 w-4 accent-[#9b1c1c]"
              />
              <span>
                Datos del portal (<code>portalProjects</code>, <code>portalSubmissions</code>)
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={deleteApprovalTokens}
                onChange={(e) => setDeleteApprovalTokens(e.target.checked)}
                className="h-4 w-4 accent-[#9b1c1c]"
              />
              <span>
                Enlaces de aprobación online (<code>approvalTokens</code>)
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={resetCounter}
                onChange={(e) => setResetCounter(e.target.checked)}
                className="h-4 w-4 accent-[#9b1c1c]"
              />
              <span>
                Reiniciar contador de referencias de {counterYear} a <strong>0001</strong>
              </span>
            </label>
          </div>

          {!showConfirmPurge ? (
            <button
              type="button"
              disabled={
                !deleteLeads &&
                !deleteCollaborators &&
                !deletePortalData &&
                !deleteApprovalTokens &&
                !resetCounter
              }
              onClick={() => {
                setPurgeFeedback(null);
                setConfirmWord('');
                setShowConfirmPurge(true);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#9b1c1c]/40 bg-[#fef2f2] px-4 py-2 text-xs font-semibold text-[#9b1c1c] hover:bg-[#fee2e2] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Borrar datos seleccionados
            </button>
          ) : (
            <div className="space-y-2.5 border border-[#9b1c1c]/30 bg-[#fef2f2] p-3">
              <p className="text-xs font-semibold text-[#9b1c1c]">
                Esta acción no se puede deshacer. Escribe <strong>BORRAR</strong> para confirmar:
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={confirmWord}
                  onChange={(e) => setConfirmWord(e.target.value)}
                  placeholder="BORRAR"
                  className="w-36 border border-[#9b1c1c]/35 bg-white px-2.5 py-1.5 font-mono text-xs uppercase text-[#14263D] focus:border-[#9b1c1c] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={purging || confirmWord.trim().toUpperCase() !== 'BORRAR'}
                  onClick={() => void handleConfirmPurge()}
                  className="inline-flex cursor-pointer items-center gap-1.5 bg-[#9b1c1c] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#7f1d1d] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {purging && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirmar borrado definitivo
                </button>
                <button
                  type="button"
                  disabled={purging}
                  onClick={() => {
                    setShowConfirmPurge(false);
                    setConfirmWord('');
                  }}
                  className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D]"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {purgeFeedback && (
            <div
              className={`flex items-start gap-2 border px-3 py-2 text-xs font-medium ${
                purgeFeedback.type === 'ok'
                  ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
                  : 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
              }`}
            >
              {purgeFeedback.type === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{purgeFeedback.text}</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
