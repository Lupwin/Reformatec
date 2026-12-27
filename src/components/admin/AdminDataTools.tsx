import { AlertTriangle, CheckCircle2, Hash, Loader2, Save, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  formatSequentialReference,
  getAdminLeadCounter,
  purgeAdminData,
  setAdminNextLeadNumber,
} from '../../services/leadsStore';

interface AdminDataToolsProps {
  onNotify?: (msg: string) => void;
  onDataPurged?: () => void;
}

export function AdminDataTools({ onNotify, onDataPurged }: AdminDataToolsProps) {
  const [counterYear, setCounterYear] = useState<number>(() => new Date().getFullYear());
  const [currentNext, setCurrentNext] = useState<number>(1);
  const [draftNext, setDraftNext] = useState<string>('1');
  const [loadingCounter, setLoadingCounter] = useState(true);
  const [savingCounter, setSavingCounter] = useState(false);
  const [counterFeedback, setCounterFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Test data purge state
  const [deleteLeads, setDeleteLeads] = useState(true);
  const [deleteCollaborators, setDeleteCollaborators] = useState(true);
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

  const handleConfirmPurge = async () => {
    if (!deleteLeads && !deleteCollaborators && !resetCounter) {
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
        resetCounter,
        year: counterYear,
      });
      const parts: string[] = [];
      if (deleteLeads) parts.push(`${res.deletedLeads} solicitudes/clientes`);
      if (deleteCollaborators) parts.push(`${res.deletedCollaborators} colaboradores`);
      if (res.counterResetToYear) {
        parts.push(`contador ${res.counterResetToYear} reiniciado a 0001`);
        setCurrentNext(1);
        setDraftNext('1');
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
    <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* 8. Starting reference number */}
      <section className="space-y-4 border border-[#14263D]/12 bg-white p-5">
        <div className="flex items-start gap-2.5">
          <Hash className="mt-0.5 h-4 w-4 shrink-0 text-[#005AA7]" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
              9. Numeración inicial de referencias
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
              <div className="flex-1 min-w-[160px]">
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

      {/* 9. Wipe test data */}
      <section className="space-y-4 border border-[#9b1c1c]/25 bg-white p-5">
        <div className="flex items-start gap-2.5">
          <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-[#9b1c1c]" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#9b1c1c]">
              10. Limpiar datos de prueba
            </h3>
            <p className="mt-1 text-xs text-[#5a6470]">
              Elimina permanentemente los registros seleccionados antes de salir a producción. La
              configuración de <strong>Web / Marca</strong> y tu acceso admin se conservan intactos.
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
              Solicitudes, clientes e historial de facturación (<code>leads</code> y estados públicos)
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
            disabled={!deleteLeads && !deleteCollaborators && !resetCounter}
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
  );
}
