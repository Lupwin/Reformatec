import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCheck2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Star,
  XCircle,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { SignaturePad } from '../components/SignaturePad';
import { useSiteConfig } from '../components/SiteConfigProvider';
import {
  APPROVAL_KIND_LABELS,
  type ApprovalTokenRecord,
  fetchPublicApprovalTokenDetailed,
  submitPublicApprovalDecision,
} from '../services/approvalsStore';
import { CONTRACT_LOGO_URL } from '../utils/contractTemplates';

interface ApprovalPageProps {
  onNavigate: (path: string) => void;
}

export function ApprovalPage({ onNavigate }: ApprovalPageProps) {
  const { config } = useSiteConfig();
  const [tokenId, setTokenId] = useState('');
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<ApprovalTokenRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [signerName, setSignerName] = useState('');
  const [signerIdDoc, setSignerIdDoc] = useState('');
  const [note, setNote] = useState('');
  const [rating, setRating] = useState<number>(5);
  const [publishConsent, setPublishConsent] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<'none' | 'not_found' | 'network'>('none');
  const [submitting, setSubmitting] = useState(false);
  const [doneStatus, setDoneStatus] = useState<'aprobado' | 'rechazado' | null>(null);

  const loadToken = useCallback((raw: string) => {
    setLoading(true);
    setError(null);
    setErrorKind('none');
    fetchPublicApprovalTokenDetailed(raw)
      .then((res) => {
        if (res.status === 'found') {
          setRecord(res.record);
          setSignerName(res.record.recipientName || '');
        } else if (res.status === 'not_found') {
          setError('Este enlace no existe, no es válido o ha sido revocado.');
          setErrorKind('not_found');
        } else {
          setError(res.message);
          setErrorKind('network');
        }
      })
      .catch(() => {
        setError(
          'Error de conexión al cargar el documento. Comprueba tu conexión a internet e inténtalo de nuevo.',
        );
        setErrorKind('network');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('token') || '').trim();
    setTokenId(raw);
    if (!raw) {
      setLoading(false);
      setError('No se indicó ningún código de validación en el enlace.');
      setErrorKind('not_found');
      return;
    }
    loadToken(raw);
  }, [loadToken]);

  const handleDownloadReceiptPdf = () => {
    if (!record) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 16;
    const width = pageW - margin * 2;
    let y = 18;

    doc.setFillColor(20, 38, 61);
    doc.rect(0, 0, pageW, 24, 'F');
    doc.setFillColor(198, 154, 87);
    doc.rect(0, 24, pageW, 1.2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(config.brandName.toUpperCase(), margin, 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('RESGUARDO DE APROBACIÓN / FIRMA ONLINE', pageW - margin, 14, { align: 'right' });

    y = 34;
    doc.setTextColor(20, 38, 61);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    const titleLines = doc.splitTextToSize(record.title, width) as string[];
    doc.text(titleLines, margin, y);
    y += titleLines.length * 5 + 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(60, 70, 82);
    const meta = [
      `Tipo: ${APPROVAL_KIND_LABELS[record.kind]}`,
      record.contractNumber ? `Documento: ${record.contractNumber}` : '',
      record.leadReference ? `Referencia: ${record.leadReference}` : '',
      `Destinatario: ${record.recipientName}`,
      `Estado: ${record.status.toUpperCase()}`,
      record.decisionByName ? `Firmado / respondido por: ${record.decisionByName}` : '',
      record.decidedAt ? `Fecha y hora: ${record.decidedAt.toISOString().replace('T', ' ').slice(0, 19)} UTC` : '',
      record.contentHash ? `Huella SHA-256: ${record.contentHash}` : '',
    ].filter(Boolean);
    for (const line of meta) {
      const wrapped = doc.splitTextToSize(line, width) as string[];
      doc.text(wrapped, margin, y);
      y += wrapped.length * 4.2 + 0.5;
    }

    y += 4;
    doc.setDrawColor(210, 218, 226);
    doc.line(margin, y, pageW - margin, y);
    y += 6;

    doc.setTextColor(35, 40, 48);
    doc.setFontSize(8.2);
    for (const rawLine of record.summaryText.split('\n')) {
      const wrapped = doc.splitTextToSize(rawLine || ' ', width) as string[];
      if (y + wrapped.length * 3.8 > pageH - 22) {
        doc.addPage();
        y = 18;
      }
      doc.text(wrapped, margin, y);
      y += wrapped.length * 3.8 + 0.5;
    }

    if (signatureDataUrl && signatureDataUrl.startsWith('data:image/png;base64,')) {
      if (y + 30 > pageH - 18) {
        doc.addPage();
        y = 18;
      }
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('Firma manuscrita trazada en pantalla:', margin, y);
      y += 3;
      doc.rect(margin, y, 72, 22);
      try {
        doc.addImage(signatureDataUrl, 'PNG', margin + 2, y + 1.5, 68, 19);
      } catch {
        // Skip invalid image safely
      }
    }

    const fname = `resguardo-${record.contractNumber || record.leadReference || record.tokenId.slice(0, 8)}.pdf`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_',
    );
    doc.save(fname);
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const isExpired = Boolean(record && record.expiresAtIso && record.expiresAtIso < todayIso);
  const isSurvey = record?.kind === 'encuesta';

  const handleDecision = async (status: 'aprobado' | 'rechazado', e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!record || !tokenId) return;
    setError(null);
    if (signerName.trim().length < 2) {
      setError('Indica tu nombre completo para registrar la respuesta.');
      return;
    }
    if (!isSurvey && status === 'aprobado' && !acceptedTerms) {
      setError('Debes marcar la casilla de conformidad para aprobar/firmar.');
      return;
    }
    setSubmitting(true);
    try {
      const enrichedNote = [
        note.trim(),
        !isSurvey && hasDrawnSignature ? 'Firma manuscrita trazada en pantalla.' : '',
      ]
        .filter(Boolean)
        .join(' ');
      await submitPublicApprovalDecision(tokenId, {
        status,
        decisionByName: signerName.trim(),
        decisionByIdDoc: signerIdDoc.trim() || undefined,
        decisionNote: enrichedNote || undefined,
        rating: isSurvey ? rating : undefined,
        publishConsent: isSurvey ? publishConsent : undefined,
      });
      setDoneStatus(status);
      setRecord((prev) =>
        prev
          ? {
              ...prev,
              status,
              decisionByName: signerName.trim(),
              decisionNote: enrichedNote || undefined,
              rating: isSurvey ? rating : undefined,
              decidedAt: new Date(),
            }
          : prev,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
        setError(
          'No se pudo registrar la firma porque el enlace ha caducado, ya fue respondido o no tienes permiso para modificarlo. Solicita un enlace nuevo.',
        );
      } else {
        setError(
          'No se pudo guardar tu respuesta. Revisa tu conexión e inténtalo de nuevo o solicita un enlace nuevo.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-10 sm:px-6">
      <div className="border border-[#14263D]/15 bg-white shadow-sm">
        <div className="border-b-2 border-[#C69A57] bg-[#14263D] px-6 py-5 text-white">
          <div className="flex flex-wrap items-center gap-4">
            <img
              src={CONTRACT_LOGO_URL}
              alt={config.brandName}
              className="h-12 w-auto shrink-0 object-contain"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C69A57]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                Validación online segura · {config.brandName}
              </div>
              <h1 className="mt-1 text-xl font-bold">
                {record ? record.title : 'Revisión y conformidad documental'}
              </h1>
              {record && (
                <p className="mt-1 text-xs text-white/75">
                  {APPROVAL_KIND_LABELS[record.kind]}
                  {record.leadReference ? ` · Ref. ${record.leadReference}` : ''}
                  {record.contractNumber ? ` · Doc. ${record.contractNumber}` : ''}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#5a6470]">
              <Loader2 className="h-5 w-5 animate-spin text-[#005AA7]" />
              Cargando documento seguro…
            </div>
          ) : error && !record ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 border border-[#9b1c1c]/25 bg-[#fef2f2] p-4 text-sm text-[#9b1c1c]">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{error}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {errorKind === 'network' && tokenId && (
                  <button
                    type="button"
                    onClick={() => loadToken(tokenId)}
                    className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/25 bg-white px-4 py-2.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reintentar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="cursor-pointer bg-[#14263D] px-5 py-2.5 text-xs font-semibold text-white"
                >
                  Volver al inicio
                </button>
              </div>
            </div>
          ) : record ? (
            <>
              {(doneStatus || record.status !== 'pendiente') && (
                <div
                  className={`flex items-start gap-3 border p-4 text-sm ${
                    record.status === 'aprobado'
                      ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
                      : 'border-[#9b1c1c]/25 bg-[#fef2f2] text-[#9b1c1c]'
                  }`}
                >
                  {record.status === 'aprobado' ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                  ) : (
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
                  )}
                  <div>
                    <p className="font-bold">
                      {isSurvey
                        ? '¡Gracias por valorar tu experiencia!'
                        : record.status === 'aprobado'
                          ? 'Conformidad registrada correctamente'
                          : 'Documento rechazado y registrado'}
                    </p>
                    <p className="mt-1 text-xs opacity-90">
                      Respuesta registrada por {record.decisionByName || record.recipientName}.
                      {record.decisionNote ? ` Observación: «${record.decisionNote}».` : ''}
                    </p>
                  </div>
                </div>
              )}

              {record.status === 'pendiente' && isExpired && (
                <div className="flex items-start gap-2.5 border border-[#C69A57]/45 bg-[#faf4e8] p-4 text-sm text-[#8a6328]">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                  <span>
                    Este enlace caducó el {record.expiresAtIso}. Solicita uno nuevo a{' '}
                    {config.brandName}.
                  </span>
                </div>
              )}

              {/* Summary card */}
              <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-4 text-xs text-[#333333]">
                <p className="whitespace-pre-wrap leading-relaxed">{record.summaryText}</p>
                {record.summaryText.length >= 5750 && (
                  <p className="mt-3 border border-[#C69A57]/45 bg-[#faf4e8] px-3 py-2 text-[11px] font-medium text-[#8a6328]">
                    Este documento supera la vista previa de 6.000 caracteres. Asegúrate de haber revisado también el PDF completo enviado por {config.brandName} antes de confirmar.
                  </p>
                )}
                {typeof record.amountExVat === 'number' && !isSurvey && (
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#14263D]/10 pt-3">
                    <div>
                      <p className="text-[11px] text-[#5a6470]">Importe sin IVA</p>
                      <p className="text-base font-bold text-[#14263D] tabular-nums">
                        {record.amountExVat.toLocaleString('es-ES', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        €
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#5a6470]">
                        Total con IVA ({record.vatRate ?? 21}%)
                      </p>
                      <p className="text-base font-bold text-[#005AA7] tabular-nums">
                        {(record.amountExVat * (1 + (record.vatRate ?? 21) / 100)).toLocaleString(
                          'es-ES',
                          { minimumFractionDigits: 2, maximumFractionDigits: 2 },
                        )}{' '}
                        €
                      </p>
                    </div>
                  </div>
                )}
                {record.contentHash && (
                  <p className="mt-3 break-all border-t border-[#14263D]/10 pt-2 font-mono text-[10px] text-[#5a6470]">
                    Huella de integridad (SHA-256): {record.contentHash}
                    {record.docVersion ? ` · v${record.docVersion}` : ''}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#14263D]/10 pt-2">
                  {record.kind === 'contrato' ? (
                    <p className="text-[10px] text-[#5a6470]">
                      ¿Prefieres certificado digital? Descarga el PDF, fírmalo con FNMT / DNIe /
                      Cl@ve (AutoFirma o Adobe) y envíalo por correo o WhatsApp a {config.brandName}.
                    </p>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadReceiptPdf}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 border border-[#14263D]/25 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#14263D] hover:bg-[#eef2f6]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar copia PDF{signatureDataUrl ? ' (con firma)' : ''}
                  </button>
                </div>
              </div>

              {record.status === 'pendiente' && !isExpired && (
                <form
                  onSubmit={(e) => void handleDecision('aprobado', e)}
                  className="space-y-4 border-t border-[#14263D]/10 pt-4"
                >
                  {isSurvey && (
                    <div>
                      <label className="mb-2 block text-xs font-bold text-[#14263D]">
                        ¿Cómo valorarías el resultado y la coordinación? *
                      </label>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setRating(n)}
                            aria-label={`${n} estrellas`}
                            className={`inline-flex cursor-pointer items-center gap-1 border px-3 py-2 text-xs font-bold ${
                              rating >= n
                                ? 'border-[#C69A57] bg-[#faf4e8] text-[#8a6328]'
                                : 'border-[#14263D]/15 bg-white text-[#5a6470]'
                            }`}
                          >
                            <Star
                              className={`h-4 w-4 ${rating >= n ? 'fill-[#C69A57] text-[#C69A57]' : ''}`}
                            />
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className={isSurvey ? 'sm:col-span-2' : ''}>
                      <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                        Nombre completo *
                      </label>
                      <input
                        type="text"
                        required
                        value={signerName}
                        onChange={(e) => setSignerName(e.target.value)}
                        className="w-full border border-[#14263D]/20 px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none"
                      />
                    </div>
                    {!isSurvey && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                          DNI / NIE / CIF (opcional)
                        </label>
                        <input
                          type="text"
                          value={signerIdDoc}
                          onChange={(e) => setSignerIdDoc(e.target.value)}
                          className="w-full border border-[#14263D]/20 px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                      {isSurvey
                        ? 'Tu opinión sobre la reforma (opcional)'
                        : 'Observaciones o comentarios (opcional)'}
                    </label>
                    <textarea
                      rows={3}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="w-full border border-[#14263D]/20 px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none"
                    />
                  </div>

                  {isSurvey ? (
                    <label className="flex cursor-pointer items-start gap-2 text-xs text-[#333333]">
                      <input
                        type="checkbox"
                        checked={publishConsent}
                        onChange={(e) => setPublishConsent(e.target.checked)}
                        className="mt-0.5 accent-[#14263D]"
                      />
                      <span>
                        Autorizo a {config.brandName} a mostrar mi valoración de forma anónima o
                        con nombre de pila como testimonio.
                      </span>
                    </label>
                  ) : (
                    <div className="space-y-3">
                      <SignaturePad
                        onChange={setHasDrawnSignature}
                        onSignatureDataUrl={setSignatureDataUrl}
                        height={115}
                        label="Firma manuscrita (opcional — se incluye en el PDF descargable)"
                      />
                      <label className="flex cursor-pointer items-start gap-2 text-xs text-[#333333]">
                        <input
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => setAcceptedTerms(e.target.checked)}
                          className="mt-0.5 accent-[#14263D]"
                        />
                        <span>
                          He leído y acepto el contenido mostrado arriba, dejando constancia de mi
                          conformidad electrónica con fecha y hora.
                        </span>
                      </label>
                    </div>
                  )}

                  {error && (
                    <p className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-3 py-2 text-xs font-semibold text-[#9b1c1c]">
                      {error}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {!isSurvey && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleDecision('rechazado')}
                        className="cursor-pointer border border-[#9b1c1c]/35 bg-white px-4 py-2.5 text-xs font-semibold text-[#9b1c1c] hover:bg-[#fef2f2] disabled:opacity-60"
                      >
                        Rechazar
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <FileCheck2 className="h-4 w-4" />
                      )}
                      {isSurvey ? 'Enviar valoración' : 'Aprobar / Firmar online'}
                    </button>
                  </div>
                </form>
              )}

              <p className="border-t border-[#14263D]/10 pt-3 text-[11px] text-[#5a6470]">
                Válido hasta: {record.expiresAtIso}. Destinatario: {record.recipientName}.
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
