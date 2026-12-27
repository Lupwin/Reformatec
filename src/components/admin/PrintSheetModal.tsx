import { Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  LEAD_STATUS_LABELS,
  type LeadRecord,
} from '../../services/leadsStore';
import { useSiteConfig } from '../SiteConfigProvider';
import { formatDate, formatEur } from './adminUtils';

interface PrintSheetModalProps {
  lead: LeadRecord;
  onClose: () => void;
}

export function PrintSheetModal({ lead, onClose }: PrintSheetModalProps) {
  const { config } = useSiteConfig();
  const [includePii, setIncludePii] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1b2c]/70 p-4 backdrop-blur-xs print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Ficha imprimible de solicitud"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col bg-white shadow-2xl print:max-h-none print:max-w-none print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#14263D]/10 px-6 py-4 print:hidden">
          <div className="flex items-center gap-4">
            <h2 className="text-base font-bold text-[#14263D]">Ficha PDF / Imprimir</h2>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#333333]">
              <input
                type="checkbox"
                checked={includePii}
                onChange={(e) => setIncludePii(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#14263D]"
              />
              Incluir datos de contacto del cliente
            </label>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista de impresión"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-8 py-7 text-sm text-[#14263D]">
          <div className="flex items-start justify-between border-b-2 border-[#C69A57] pb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-[#a67c3c]">
                {config.brandName} · Ficha de proyecto
              </p>
              <h3 className="mt-1 text-2xl font-bold">{lead.serviceType}</h3>
              <p className="text-sm text-[#5a6470]">{lead.location}</p>
            </div>
            <div className="text-right tabular-nums">
              <p className="font-mono text-sm font-bold">{lead.referenceId}</p>
              <p className="mt-0.5 text-xs text-[#5a6470]">{formatDate(lead.createdAt)}</p>
              <p className="mt-1 text-xs font-semibold">{LEAD_STATUS_LABELS[lead.status]}</p>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-4 border-b border-[#14263D]/12 pb-5 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-[#5a6470]">Superficie aprox.</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {lead.surfaceM2 ? `${lead.surfaceM2} m²` : 'No indicada'}
              </dd>
            </div>
            <div>
              <dt className="text-[#5a6470]">Plazo estimado</dt>
              <dd className="mt-0.5 font-semibold">{lead.timeline}</dd>
            </div>
            <div>
              <dt className="text-[#5a6470]">Presupuesto orientativo</dt>
              <dd className="mt-0.5 font-semibold">{lead.budget}</dd>
            </div>
            {includePii && typeof lead.quoteAmount === 'number' && (
              <div>
                <dt className="text-[#5a6470]">Presupuesto enviado</dt>
                <dd className="mt-0.5 font-semibold tabular-nums">{formatEur(lead.quoteAmount)}</dd>
              </div>
            )}
          </dl>

          <div className="mt-5">
            <h4 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
              Descripción del proyecto
            </h4>
            <p className="mt-2 whitespace-pre-wrap rounded-none border border-[#14263D]/10 bg-[#F5F6F7] p-4 text-sm leading-relaxed text-[#333333]">
              {lead.description}
            </p>
          </div>

          {includePii ? (
            <div className="mt-5 border border-[#14263D]/15 p-4 text-xs">
              <h4 className="font-bold uppercase tracking-wide text-[#14263D]">
                Datos de contacto del cliente (confidencial)
              </h4>
              <p className="mt-2">
                <strong>Nombre:</strong> {lead.name}
              </p>
              <p className="mt-1">
                <strong>Teléfono:</strong> {lead.phone}
              </p>
              <p className="mt-1">
                <strong>Email:</strong> {lead.email}
              </p>
              {lead.collaboratorName && (
                <p className="mt-1">
                  <strong>Colaborador asignado:</strong> {lead.collaboratorName}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-5 text-[11px] text-[#5a6470]">
              Versión segura para compartir con empresas colaboradoras: no incluye datos de contacto
              personales del cliente.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#14263D]/10 bg-[#F5F6F7] px-6 py-3.5 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756]"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir / Guardar PDF
          </button>
        </div>
      </div>
    </div>
  );
}
