import { CheckCircle2, Inbox, Loader2, XCircle } from 'lucide-react';
import { useState } from 'react';
import {
  PORTAL_SUBMISSION_TYPE_LABELS,
  type PortalSubmissionRecord,
  reviewPortalSubmission,
} from '../../services/portalStore';
import { formatEur } from './adminUtils';

interface PortalSubmissionsPanelProps {
  submissions: PortalSubmissionRecord[];
  canEditOps: boolean;
  onOpenLeadById?: (leadId: string) => void;
  onUpdated: () => void;
  onNotify: (msg: string) => void;
}

export function PortalSubmissionsPanel({
  submissions,
  canEditOps,
  onOpenLeadById,
  onUpdated,
  onNotify,
}: PortalSubmissionsPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const pending = submissions.filter((s) => s.status === 'pendiente');
  const reviewed = submissions.filter((s) => s.status !== 'pendiente').slice(0, 15);

  const handleReview = async (sub: PortalSubmissionRecord, next: 'aprobada' | 'rechazada') => {
    setBusyId(sub.id);
    try {
      await reviewPortalSubmission(sub.id, next, notesById[sub.id]);
      onNotify(`Comunicación de ${sub.companyName} marcada como ${next}.`);
      onUpdated();
    } catch {
      onNotify(`No se pudo actualizar la comunicación de ${sub.companyName}.`);
    } finally {
      setBusyId(null);
    }
  };

  if (submissions.length === 0) return null;

  return (
    <div className="mb-6 border border-[#005AA7]/25 bg-[#eef5fb]/40 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#14263D]">
          <Inbox className="h-4 w-4 text-[#005AA7]" />
          Bandeja del Portal de Colaboradores ({pending.length} pendientes)
        </h3>
      </div>

      {pending.length === 0 ? (
        <p className="text-xs text-[#5a6470]">No hay reportes pendientes de revisar.</p>
      ) : (
        <div className="space-y-3">
          {pending.map((s) => (
            <div key={s.id} className="border border-[#14263D]/12 bg-white p-3.5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="font-bold text-[#14263D]">{s.companyName}</span>
                  <span className="mx-1.5 text-[#5a6470]">·</span>
                  <span className="font-semibold text-[#005AA7]">
                    {PORTAL_SUBMISSION_TYPE_LABELS[s.type]}
                  </span>
                  {s.referenceId && (
                    <span className="ml-2 font-mono text-[11px] text-[#5a6470]">
                      ({s.referenceId})
                    </span>
                  )}
                  <p className="mt-0.5 font-semibold text-[#14263D]">{s.title}</p>
                </div>
                <div className="flex items-center gap-2">
                  {typeof s.amount === 'number' && (
                    <span className="bg-[#F5F6F7] px-2 py-1 font-bold tabular-nums text-[#14263D]">
                      {formatEur(s.amount)}
                    </span>
                  )}
                  {s.leadId && onOpenLeadById && (
                    <button
                      type="button"
                      onClick={() => onOpenLeadById(s.leadId!)}
                      className="cursor-pointer border border-[#005AA7]/30 bg-[#eef5fb] px-2 py-1 text-[11px] font-semibold text-[#005AA7] hover:bg-[#dceaf7]"
                    >
                      Abrir expediente
                    </button>
                  )}
                </div>
              </div>
              {s.notes && <p className="mt-1.5 text-[#5a6470]">{s.notes}</p>}
              {s.receiptRef && (
                <p className="mt-1 text-[11px] text-[#005AA7]">
                  Justificante / enlace: <span className="break-all font-mono">{s.receiptRef}</span>
                </p>
              )}
              {canEditOps && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Nota de respuesta (opcional)"
                    value={notesById[s.id] || ''}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [s.id]: e.target.value }))
                    }
                    className="min-w-[200px] flex-1 border border-[#14263D]/20 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => void handleReview(s, 'aprobada')}
                    className="inline-flex cursor-pointer items-center gap-1 bg-[#15803d] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {busyId === s.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    Aprobar
                  </button>
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => void handleReview(s, 'rechazada')}
                    className="inline-flex cursor-pointer items-center gap-1 border border-[#9b1c1c]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#9b1c1c] disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Rechazar
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {reviewed.length > 0 && (
        <details className="mt-3 text-xs text-[#5a6470]">
          <summary className="cursor-pointer font-semibold text-[#14263D]">
            Ver historial revisado ({reviewed.length})
          </summary>
          <ul className="mt-2 space-y-1">
            {reviewed.map((s) => (
              <li key={s.id} className="flex justify-between gap-2 border-b border-[#14263D]/8 py-1">
                <span>
                  {s.companyName} · {s.title}
                </span>
                <span className="font-semibold uppercase">{s.status}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
