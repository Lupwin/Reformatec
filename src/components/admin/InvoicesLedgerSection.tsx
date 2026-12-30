import {
  Ban,
  CheckCircle2,
  Download,
  FileWarning,
  Loader2,
  Mail,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  annulInvoiceRecord,
  deleteDraftInvoice,
  INVOICE_STATUS_LABELS,
  INVOICE_STATUS_STYLES,
  type InvoiceRecord,
  updateInvoiceStatus,
  verifyAllInvoiceHashChains,
} from '../../services/invoicesStore';
import { renderMessageTemplate, type AdminOperationalSettings } from '../../services/adminSettingsStore';
import { getTodayMadridIso } from '../../services/leadsStore';
import { buildMailtoHref, sendAdminEmail } from '../../utils/adminEmailClient';
import { downloadCsv } from '../../utils/csv';
import { buildInvoicePdfBase64, downloadInvoicePdf } from '../../utils/invoicePdf';
import { useSiteConfig } from '../SiteConfigProvider';
import { formatEur } from './adminUtils';

interface InvoicesLedgerSectionProps {
  invoices: InvoiceRecord[];
  settings: AdminOperationalSettings;
  canManageBilling: boolean;
  onNewInvoice: () => void;
  onEditDraft?: (inv: InvoiceRecord) => void;
  onRectifyInvoice: (inv: InvoiceRecord) => void;
  onInvoicesChanged: () => void;
  onNotify: (msg: string) => void;
}

export function InvoicesLedgerSection({
  invoices,
  settings,
  canManageBilling,
  onNewInvoice,
  onEditDraft,
  onRectifyInvoice,
  onInvoicesChanged,
  onNotify,
}: InvoicesLedgerSectionProps) {
  const { config } = useSiteConfig();
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [quarterFilter, setQuarterFilter] = useState('todos');
  const [annullingInv, setAnnullingInv] = useState<InvoiceRecord | null>(null);
  const [annulReason, setAnnulReason] = useState('');
  const [confirmDeleteDraftId, setConfirmDeleteDraftId] = useState<string | null>(null);
  const [verifyingChain, setVerifyingChain] = useState(false);
  const [chainReport, setChainReport] = useState<{ ok: boolean; checked: number; errors: string[] } | null>(null);

  const filtered = invoices.filter((inv) => {
    if (quarterFilter === 'todos') return true;
    const [y, m] = inv.issueDate.split('-').map(Number);
    const q = Math.floor((m - 1) / 3) + 1;
    return `${y}-T${q}` === quarterFilter;
  });

  const quarterOptions = Array.from(
    new Set(
      invoices
        .filter((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.issueDate))
        .map((i) => {
          const [y, m] = i.issueDate.split('-').map(Number);
          return `${y}-T${Math.floor((m - 1) / 3) + 1}`;
        }),
    ),
  ).sort((a, b) => b.localeCompare(a));

  const handleExportAccountingCsv = () => {
    const headers = [
      'Numero',
      'Serie',
      'Ejercicio',
      'Estado',
      'FechaEmision',
      'FechaOperacion',
      'Vencimiento',
      'FechaCobro',
      'Expediente',
      'Destinatario',
      'NIF_CIF',
      'MedioPago',
      'BaseImponible',
      'IVA_Pct',
      'IVA_Cuota',
      'IRPF_Pct',
      'IRPF_Cuota',
      'Total',
      'RectificaA',
      'TipoRectificacion',
      'MotivoRectificacion',
      'MotivoAnulacion',
      'IndiceCadena',
      'HashAnterior',
      'HashSHA256',
    ];
    const rows = filtered.map((i) => [
      i.invoiceNumber,
      i.series,
      String(i.fiscalYear || i.issueDate.slice(0, 4)),
      INVOICE_STATUS_LABELS[i.status],
      i.issueDate,
      i.operationDate,
      i.dueDate || '',
      i.paidDate || '',
      i.leadReference || '',
      i.recipient.name,
      i.recipient.taxId || '',
      i.paymentMethod,
      i.baseAmount.toFixed(2).replace('.', ','),
      String(i.vatRate),
      i.vatAmount.toFixed(2).replace('.', ','),
      String(i.irpfRate),
      i.irpfAmount.toFixed(2).replace('.', ','),
      i.totalAmount.toFixed(2).replace('.', ','),
      i.rectifiedInvoiceNumber || '',
      i.rectificationType || '',
      i.rectificationReason || '',
      i.annulmentReason || '',
      i.chainIndex ? String(i.chainIndex) : '',
      i.previousHash || '',
      i.hash || '',
    ]);
    downloadCsv(`libro_facturas_${quarterFilter}.csv`, headers, rows);
    onNotify('Libro de facturas exportado para gestoría (CSV con huella SIF).');
  };

  const handleVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      const report = await verifyAllInvoiceHashChains();
      setChainReport(report);
      if (report.ok) {
        onNotify(`Cadena SHA-256 verificada correctamente (${report.checked} factura(s) de ${report.totalLoaded} cargada(s)).`);
      } else {
        onNotify(`Atención: ${report.errors.length} incidencia(s) detectada(s) en la cadena SIF.`);
      }
    } catch {
      onNotify('No se pudo verificar la integridad de la cadena SIF.');
    } finally {
      setVerifyingChain(false);
    }
  };

  const handleMarkPaid = async (inv: InvoiceRecord) => {
    setUpdatingId(inv.id);
    try {
      await updateInvoiceStatus(inv.id, { status: 'cobrada', paidDate: getTodayMadridIso() });
      onNotify(`Factura ${inv.invoiceNumber} marcada como cobrada.`);
      onInvoicesChanged();
    } catch {
      onNotify(`No se pudo actualizar el estado de ${inv.invoiceNumber}.`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmAnnul = async () => {
    if (!annullingInv) return;
    if (annulReason.trim().length < 5) {
      onNotify('Indica el motivo de anulación (mínimo 5 caracteres).');
      return;
    }
    setUpdatingId(annullingInv.id);
    try {
      await annulInvoiceRecord(annullingInv.id, annulReason.trim());
      onNotify(`Factura ${annullingInv.invoiceNumber} marcada como anulada (conservada en historial).`);
      setAnnullingInv(null);
      setAnnulReason('');
      onInvoicesChanged();
    } catch {
      onNotify(`No se pudo anular la factura ${annullingInv.invoiceNumber}.`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDeleteDraft = async (inv: InvoiceRecord) => {
    setUpdatingId(inv.id);
    try {
      await deleteDraftInvoice(inv.id);
      onNotify(`Borrador ${inv.invoiceNumber} eliminado.`);
      setConfirmDeleteDraftId(null);
      onInvoicesChanged();
    } catch {
      onNotify('No se pudo eliminar el borrador.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSendEmail = async (inv: InvoiceRecord) => {
    const to = inv.recipient.email?.trim();
    if (!to) {
      onNotify('Esta factura no tiene correo electrónico de destinatario.');
      return;
    }
    if (inv.status === 'borrador') {
      onNotify('Emite la factura oficial antes de enviarla por correo.');
      return;
    }
    setSendingId(inv.id);
    const subject = renderMessageTemplate(settings.emailTemplates.invoiceSubject, {
      factura: inv.invoiceNumber,
      marca: config.brandName,
    });
    const text = renderMessageTemplate(settings.emailTemplates.invoiceBody, {
      nombre: inv.recipient.name,
      factura: inv.invoiceNumber,
      ref: inv.leadReference || '—',
      servicio: inv.items[0]?.concept || 'Intermediación comercial',
      total: formatEur(inv.totalAmount),
      vencimiento: inv.dueDate || 'A la recepción',
      marca: config.brandName,
    });
    try {
      const pdfBase64 = await buildInvoicePdfBase64(inv, {
        brandName: config.brandName,
        footerNote: settings.defaultFooterNote,
      });
      const res = await sendAdminEmail({
        to,
        subject,
        text,
        senderName: config.brandName,
        replyTo: config.legalBillingEmail || config.contactEmail || undefined,
        pdfFilename: `Factura_${inv.invoiceNumber}.pdf`,
        pdfBase64,
      });
      if (res.sent) {
        await updateInvoiceStatus(inv.id, {
          sentAt: new Date().toISOString().slice(0, 19),
          sentToEmail: to,
        });
        onNotify(`Factura ${inv.invoiceNumber} enviada por email a ${to}.`);
        onInvoicesChanged();
      } else {
        onNotify(`${res.message} Abriendo alternativa por correo…`);
        const a = document.createElement('a');
        a.href = buildMailtoHref(to, subject, text);
        a.click();
      }
    } catch {
      onNotify(`No se pudo generar o enviar el PDF de ${inv.invoiceNumber}.`);
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="mb-6 border border-[#14263D]/15 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-[#14263D]">
            <Receipt className="h-5 w-5 text-[#005AA7]" />
            Facturas oficiales emitidas (SIF / QR + rectificativas)
          </h3>
          <p className="text-xs text-[#5a6470]">
            Series separadas por ejercicio ({settings.invoicePrefix}AAAA-NNNN /{' '}
            {settings.rectificativePrefix}AAAA-NNNN), numeración atómica, inmutables tras emisión y
            encadenamiento SHA-256.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={verifyingChain}
            onClick={() => void handleVerifyChain()}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[#15803d]/30 bg-[#f4fbf6] px-2.5 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#e7f6ec] disabled:opacity-50"
          >
            {verifyingChain ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            Verificar cadena SIF
          </button>
          <select
            value={quarterFilter}
            onChange={(e) => setQuarterFilter(e.target.value)}
            className="border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-xs text-[#14263D]"
          >
            <option value="todos">Todos los trimestres</option>
            {quarterOptions.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExportAccountingCsv}
            disabled={filtered.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar libro CSV
          </button>
          {canManageBilling && (
            <button
              type="button"
              onClick={onNewInvoice}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e3756]"
            >
              <Plus className="h-3.5 w-3.5" />
              Emitir factura
            </button>
          )}
        </div>
      </div>

      {/* SIF / VeriFactu readiness & Declaración responsable note */}
      <div className="mb-4 border border-[#C69A57]/35 bg-[#faf7f1] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#5c4820]">
        <strong>Aviso SIF / VeriFactu (RD 1007/2023 · RD-ley 43/2026):</strong> las facturas
        emitidas incluyen encadenamiento criptográfico SHA-256 interno y QR de verificación
        preparatorio (previo a conexión directa con la AEAT). Recuerda firmar la{' '}
        <strong>declaración responsable</strong> del software y activar el envío certificado antes
        del plazo obligatorio del 6 de octubre de 2028.
      </div>

      {chainReport && (
        <div
          className={`mb-4 border px-3.5 py-2 text-xs ${
            chainReport.ok
              ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
              : 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
          }`}
        >
          {chainReport.ok ? (
            <span>
              Integridad SHA-256 confirmada: {chainReport.checked} factura(s) encadenada(s) sin
              alteraciones ni saltos.
            </span>
          ) : (
            <div className="space-y-1">
              <p className="font-bold">Se detectaron anomalías en la cadena SIF:</p>
              {chainReport.errors.map((err, i) => (
                <p key={i}>• {err}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {annullingInv && (
        <div className="mb-4 border border-[#9b1c1c]/30 bg-[#fef2f2] p-3.5">
          <p className="mb-2 text-xs font-bold text-[#9b1c1c]">
            Anular factura {annullingInv.invoiceNumber} (no se elimina del registro fiscal)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={annulReason}
              onChange={(e) => setAnnulReason(e.target.value)}
              placeholder="Indica el motivo legal o administrativo de la anulación…"
              className="min-w-[240px] flex-1 border border-[#9b1c1c]/30 bg-white px-2.5 py-1.5 text-xs text-[#14263D]"
            />
            <button
              type="button"
              disabled={updatingId === annullingInv.id}
              onClick={() => void handleConfirmAnnul()}
              className="cursor-pointer bg-[#9b1c1c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7f1d1d] disabled:opacity-60"
            >
              Confirmar anulación
            </button>
            <button
              type="button"
              onClick={() => {
                setAnnullingInv(null);
                setAnnulReason('');
              }}
              className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D]"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="border border-[#14263D]/10 bg-[#F5F6F7] px-4 py-6 text-center text-xs text-[#5a6470]">
          Todavía no hay facturas registradas en este filtro. Pulsa «Emitir factura» para generar
          tu primera factura correlativa en PDF (o guardar un borrador).
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#14263D]/15 text-[11px] uppercase text-[#5a6470]">
              <tr>
                <th className="py-2 pr-3">Nº Factura / SIF</th>
                <th className="py-2 pr-3">Fecha</th>
                <th className="py-2 pr-3">Destinatario</th>
                <th className="py-2 pr-3">Ref.</th>
                <th className="py-2 pr-3 text-right">Base</th>
                <th className="py-2 pr-3 text-right">Total</th>
                <th className="py-2 pr-3">Estado</th>
                <th className="py-2 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#14263D]/8">
              {filtered.map((inv) => {
                const isDraft = inv.status === 'borrador';
                return (
                  <tr key={inv.id} className="hover:bg-[#F5F6F7]/60">
                    <td className="py-2.5 pr-3">
                      <div className="font-mono font-bold text-[#14263D]">
                        {inv.invoiceNumber}
                        {inv.series === 'rectificativa' && (
                          <span className="ml-1.5 text-[10px] font-normal text-[#9b1c1c]">
                            (rect. {inv.rectificationType || 'total'} {inv.rectifiedInvoiceNumber})
                          </span>
                        )}
                      </div>
                      {inv.hash && (
                        <div className="font-mono text-[10px] text-[#5a6470]">
                          #{inv.chainIndex ?? '—'} · {inv.hash.slice(0, 10)}…
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums text-[#5a6470]">{inv.issueDate}</td>
                    <td className="py-2.5 pr-3 text-[#14263D]">{inv.recipient.name}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#005AA7]">
                      {inv.leadReference || '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-[#5a6470]">
                      {formatEur(inv.baseAmount)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-bold tabular-nums text-[#14263D]">
                      {formatEur(inv.totalAmount)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-block border px-2 py-0.5 text-[10px] font-semibold ${INVOICE_STATUS_STYLES[inv.status]}`}
                      >
                        {INVOICE_STATUS_LABELS[inv.status]}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            void downloadInvoicePdf(inv, {
                              brandName: config.brandName,
                              footerNote: settings.defaultFooterNote,
                            }).catch(() => onNotify('No se pudo generar el PDF de la factura.'))
                          }
                          title={isDraft ? 'Descargar borrador PDF' : 'Descargar PDF oficial'}
                          className="cursor-pointer border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                        >
                          PDF
                        </button>
                        {isDraft && canManageBilling ? (
                          <>
                            {onEditDraft && (
                              <button
                                type="button"
                                onClick={() => onEditDraft(inv)}
                                className="cursor-pointer border border-[#005AA7]/30 bg-[#eef5fb] px-2 py-1 text-[11px] font-semibold text-[#005AA7]"
                              >
                                Editar / Emitir
                              </button>
                            )}
                            {confirmDeleteDraftId === inv.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={updatingId === inv.id}
                                  onClick={() => void handleConfirmDeleteDraft(inv)}
                                  className="cursor-pointer bg-[#9b1c1c] px-2 py-1 text-[11px] font-semibold text-white"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDraftId(null)}
                                  className="cursor-pointer border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] font-semibold text-[#14263D]"
                                >
                                  No
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDraftId(inv.id)}
                                title="Eliminar borrador"
                                className="inline-flex cursor-pointer items-center gap-1 border border-[#9b1c1c]/25 bg-[#fef2f2] px-2 py-1 text-[11px] font-semibold text-[#9b1c1c]"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={sendingId === inv.id}
                              onClick={() => void handleSendEmail(inv)}
                              title="Enviar factura PDF por email"
                              className="inline-flex cursor-pointer items-center gap-1 border border-[#005AA7]/30 bg-[#eef5fb] px-2 py-1 text-[11px] font-semibold text-[#005AA7] disabled:opacity-50"
                            >
                              {sendingId === inv.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Mail className="h-3 w-3" />
                              )}
                              Email
                            </button>
                            {canManageBilling &&
                              inv.status === 'emitida' &&
                              inv.series === 'ordinaria' && (
                                <button
                                  type="button"
                                  disabled={updatingId === inv.id}
                                  onClick={() => void handleMarkPaid(inv)}
                                  title="Marcar cobrada"
                                  className="inline-flex cursor-pointer items-center gap-1 border border-[#15803d]/30 bg-[#f4fbf6] px-2 py-1 text-[11px] font-semibold text-[#15803d]"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Cobrada
                                </button>
                              )}
                            {canManageBilling &&
                              inv.series === 'ordinaria' &&
                              inv.status !== 'rectificada' &&
                              inv.status !== 'anulada' && (
                                <button
                                  type="button"
                                  onClick={() => onRectifyInvoice(inv)}
                                  title="Emitir factura rectificativa (total o parcial)"
                                  className="inline-flex cursor-pointer items-center gap-1 border border-[#9b1c1c]/25 bg-[#fef2f2] px-2 py-1 text-[11px] font-semibold text-[#9b1c1c]"
                                >
                                  <FileWarning className="h-3 w-3" />
                                  Rectificar
                                </button>
                              )}
                            {canManageBilling &&
                              inv.status !== 'anulada' &&
                              inv.status !== 'rectificada' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAnnullingInv(inv);
                                    setAnnulReason('');
                                  }}
                                  title="Anular factura con motivo"
                                  className="inline-flex cursor-pointer items-center gap-1 border border-[#5a6470]/30 bg-white px-2 py-1 text-[11px] font-semibold text-[#5a6470] hover:text-[#9b1c1c]"
                                >
                                  <Ban className="h-3 w-3" />
                                </button>
                              )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
