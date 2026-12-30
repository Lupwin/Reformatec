import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FileCheck2,
  Loader2,
  LogOut,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useFirebaseAuth } from '../components/FirebaseProvider';
import { useSiteConfig } from '../components/SiteConfigProvider';
import {
  type CollaboratorPortalRecord,
  createPortalSubmission,
  fetchCollaboratorPortalByEmail,
  fetchMyPortalProjects,
  fetchMyPortalSubmissions,
  PORTAL_SUBMISSION_TYPE_LABELS,
  type PortalProjectRecord,
  type PortalSubmissionRecord,
  type PortalSubmissionType,
} from '../services/portalStore';
import { TRAFFIC_LIGHT_STYLES, type ComplianceSummary, parseWorkMilestones } from '../utils/compliance';
import { COMMISSION_PAYMENT_METHOD_LABELS, COMMISSION_PAYMENT_METHOD_OPTIONS } from '../utils/commissions';

interface PortalPageProps {
  onNavigate: (path: string) => void;
}

export function PortalPage({ onNavigate }: PortalPageProps) {
  const {
    user,
    authReady,
    authError,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendResetPassword,
    resendVerificationEmail,
    signOutUser,
  } = useFirebaseAuth();
  const { config } = useSiteConfig();

  // Email/password auth UI state
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [portal, setPortal] = useState<CollaboratorPortalRecord | null>(null);
  const [projects, setProjects] = useState<PortalProjectRecord[]>([]);
  const [submissions, setSubmissions] = useState<PortalSubmissionRecord[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // New submission form
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [subType, setSubType] = useState<PortalSubmissionType>('cobro_cliente');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('transferencia');
  const [receiptRef, setReceiptRef] = useState('');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadPortalData = useCallback(async (email: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const access = await fetchCollaboratorPortalByEmail(email);
      setPortal(access);
      if (access && access.active) {
        const [projs, subs] = await Promise.all([
          fetchMyPortalProjects(email),
          fetchMyPortalSubmissions(email),
        ]);
        setProjects(projs);
        setSubmissions(subs);
      } else {
        setProjects([]);
        setSubmissions([]);
      }
    } catch {
      setLoadError('No se pudo cargar tu portal en este momento.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user?.email && user.emailVerified) {
      void loadPortalData(user.email);
    } else {
      setPortal(null);
      setProjects([]);
      setSubmissions([]);
    }
  }, [authReady, user, loadPortalData]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!portal || !user?.email) return;
    setFeedback(null);
    if (title.trim().length < 2) {
      setLoadError('Añade un título breve para tu comunicación.');
      return;
    }
    setSending(true);
    setLoadError(null);
    try {
      const proj = projects.find((p) => p.leadId === selectedLeadId);
      const numAmount = amount.trim() ? Number(amount.replace(',', '.')) : undefined;
      await createPortalSubmission({
        portalKey: portal.portalKey,
        collaboratorId: portal.collaboratorId,
        collaboratorEmail: user.email,
        companyName: portal.companyName,
        leadId: proj?.leadId,
        referenceId: proj?.referenceId,
        type: subType,
        amount:
          numAmount !== undefined && Number.isFinite(numAmount) && numAmount >= 0
            ? numAmount
            : undefined,
        paymentDate: subType === 'cobro_cliente' ? paymentDate : undefined,
        paymentMethod: subType === 'cobro_cliente' ? paymentMethod : undefined,
        receiptRef: receiptRef.trim() || undefined,
        title: title.trim(),
        notes: notes.trim() || undefined,
      });
      setTitle('');
      setAmount('');
      setReceiptRef('');
      setNotes('');
      setFeedback('Enviado correctamente. El equipo de administración revisará tu actualización.');
      await loadPortalData(user.email);
    } catch {
      setLoadError('No se pudo enviar tu actualización.');
    } finally {
      setSending(false);
    }
  };

  let compliance: ComplianceSummary | null = null;
  if (portal?.complianceSummaryJson) {
    try {
      compliance = JSON.parse(portal.complianceSummaryJson) as ComplianceSummary;
    } catch {
      compliance = null;
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#C69A57] bg-[#14263D] px-6 py-5 text-white">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C69A57]">
            <Building2 className="h-4 w-4" />
            Portal privado de colaboradores · {config.brandName}
          </p>
          <h1 className="mt-1 text-xl font-bold">
            {portal?.companyName || 'Acceso para empresas colaboradoras'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="cursor-pointer border border-white/25 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
          >
            Ir a la web
          </button>
          {user && (
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          )}
        </div>
      </div>

      {!authReady || loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#5a6470]">
          <Loader2 className="h-5 w-5 animate-spin text-[#005AA7]" />
          Cargando portal…
        </div>
      ) : !user ? (
        <div className="mx-auto max-w-md border border-[#14263D]/15 bg-white p-7 shadow-xs">
          <div className="text-center">
            <ShieldCheck className="mx-auto h-9 w-9 text-[#005AA7]" />
            <h2 className="mt-2.5 text-lg font-bold text-[#14263D]">Acceso al portal</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5a6470]">
              Entra con el correo autorizado en tu ficha de colaborador de {config.brandName}
              {' '}(corporativo, Outlook, Hotmail o Google).
            </p>
          </div>

          <div className="mt-5 grid grid-cols-3 border border-[#14263D]/15 bg-[#F5F6F7] p-0.5 text-[11px] font-semibold">
            {(
              [
                ['login', 'Entrar'],
                ['register', 'Crear clave'],
                ['reset', 'Recuperar'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setAuthMode(mode);
                  setAuthInfo(null);
                }}
                className={`cursor-pointer py-1.5 transition ${
                  authMode === mode
                    ? 'bg-white text-[#14263D] shadow-xs'
                    : 'text-[#5a6470] hover:text-[#14263D]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form
            className="mt-4 space-y-3 text-left"
            onSubmit={async (e) => {
              e.preventDefault();
              setAuthInfo(null);
              if (!emailInput.trim()) return;
              setAuthBusy(true);
              try {
                if (authMode === 'login') {
                  await signInWithEmail(emailInput, passwordInput);
                } else if (authMode === 'register') {
                  const ok = await registerWithEmail(emailInput, passwordInput);
                  if (ok) {
                    setAuthInfo(
                      'Cuenta creada. Te enviamos un enlace de verificación a tu correo para activar el acceso.',
                    );
                  }
                } else {
                  const ok = await sendResetPassword(emailInput);
                  if (ok) {
                    setAuthInfo(
                      'Si el correo existe, recibirás un enlace para restablecer tu contraseña.',
                    );
                  }
                }
              } finally {
                setAuthBusy(false);
              }
            }}
          >
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="empresa@tu-dominio.es"
                className="w-full border border-[#14263D]/20 px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none"
              />
            </div>

            {authMode !== 'reset' && (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full border border-[#14263D]/20 px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none"
                />
              </div>
            )}

            {authError && (
              <p className="border border-[#9b1c1c]/25 bg-[#fef2f2] p-2 text-xs text-[#9b1c1c]">
                {authError}
              </p>
            )}
            {authInfo && (
              <p className="border border-[#15803d]/25 bg-[#f4fbf6] p-2 text-xs text-[#15803d]">
                {authInfo}
              </p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 bg-[#14263D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
            >
              {authBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
              {authMode === 'login'
                ? 'Entrar con correo'
                : authMode === 'register'
                  ? 'Crear cuenta con correo'
                  : 'Enviar enlace de recuperación'}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-[10px] uppercase tracking-wider text-[#5a6470]">
            <span className="h-px flex-1 bg-[#14263D]/12" />
            o bien
            <span className="h-px flex-1 bg-[#14263D]/12" />
          </div>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 border border-[#14263D]/20 bg-white px-4 py-2.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
          >
            Entrar con Google
          </button>
        </div>
      ) : !user.emailVerified ? (
        <div className="mx-auto max-w-lg border border-[#C69A57]/45 bg-[#faf4e8] p-6 text-sm text-[#8a6328]">
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="space-y-3">
              <div>
                <p className="font-bold">Confirma tu correo electrónico ({user.email})</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Por seguridad, debes pulsar el enlace de verificación que te hemos enviado a tu bandeja de entrada (revisa también correo no deseado) y después recargar la página.
                </p>
              </div>
              {authInfo && (
                <p className="border border-[#15803d]/25 bg-[#f4fbf6] px-2.5 py-1.5 text-xs text-[#15803d]">
                  {authInfo}
                </p>
              )}
              {authError && (
                <p className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-2.5 py-1.5 text-xs text-[#9b1c1c]">
                  {authError}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await resendVerificationEmail();
                    if (ok) setAuthInfo('Correo de verificación reenviado.');
                  }}
                  className="cursor-pointer border border-[#8a6328]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#8a6328]"
                >
                  Reenviar enlace
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="cursor-pointer bg-[#14263D] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Ya lo confirmé, recargar
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : !portal || !portal.active ? (
        <div className="mx-auto max-w-lg border border-[#C69A57]/45 bg-[#faf4e8] p-6 text-sm text-[#8a6328]">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">Portal no habilitado para {user.email}</p>
              <p className="mt-1 text-xs leading-relaxed">
                Tu cuenta aún no tiene el acceso al portal activado. Solicita al administrador de{' '}
                {config.brandName} que habilite tu correo en tu ficha de colaborador.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Status summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="border border-[#14263D]/12 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                Obras asignadas
              </p>
              <p className="mt-1 text-2xl font-bold text-[#14263D] tabular-nums">{projects.length}</p>
            </div>
            <div className="border border-[#14263D]/12 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                Estado documental
              </p>
              {compliance ? (
                <span
                  className={`mt-2 inline-block border px-2 py-0.5 text-xs font-semibold ${TRAFFIC_LIGHT_STYLES[compliance.light]}`}
                >
                  {compliance.label}
                </span>
              ) : (
                <p className="mt-1 text-sm font-semibold text-[#14263D]">
                  {portal.verificationStatus || 'En revisión'}
                </p>
              )}
            </div>
            <div className="border border-[#14263D]/12 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                Contrato marco / Seguro RC
              </p>
              <p className="mt-1 text-xs font-semibold text-[#14263D]">
                Contrato: {portal.contractStatus || 'Consultar'}
              </p>
              <p className="mt-0.5 text-xs text-[#5a6470]">
                RC vence: {portal.insuranceExpiryDate || 'No informado'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Projects list */}
            <div className="space-y-3 lg:col-span-2">
              <h2 className="text-base font-bold text-[#14263D]">Mis proyectos asignados</h2>
              {projects.length === 0 ? (
                <div className="border border-[#14263D]/12 bg-white p-6 text-xs text-[#5a6470]">
                  Todavía no tienes obras sincronizadas en el portal.
                </div>
              ) : (
                projects.map((p) => {
                  const ms = parseWorkMilestones(p.milestonesJson);
                  const msDone = ms.filter((m) => m.completed).length;
                  return (
                    <div key={p.id} className="border border-[#14263D]/12 bg-white p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-bold text-[#005AA7]">
                            {p.referenceId}
                          </span>
                          <h3 className="text-sm font-bold text-[#14263D]">
                            {p.serviceType} · {p.location}
                          </h3>
                          <p className="text-xs text-[#5a6470]">
                            Cliente: {p.clientFirstName || '—'}
                            {p.surfaceM2 ? ` · ${p.surfaceM2} m²` : ''}
                            {p.assignedDate ? ` · Asignado ${p.assignedDate}` : ''}
                          </p>
                        </div>
                        <span className="border border-[#14263D]/20 bg-[#F5F6F7] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#14263D]">
                          {p.status}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#14263D]/10 pt-3 text-xs sm:grid-cols-4">
                        <div>
                          <p className="text-[10px] text-[#5a6470]">Presupuesto base</p>
                          <p className="font-bold text-[#14263D] tabular-nums">
                            {typeof p.quoteAmount === 'number'
                              ? `${p.quoteAmount.toLocaleString('es-ES')} €`
                              : '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#5a6470]">Cobrado informado</p>
                          <p className="font-bold text-[#15803d] tabular-nums">
                            {(p.collabPaidTotal || 0).toLocaleString('es-ES')} €
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#5a6470]">Comisión pactada</p>
                          <p className="font-semibold text-[#14263D] tabular-nums">
                            {typeof p.commissionFixedAmount === 'number'
                              ? `${p.commissionFixedAmount} € + `
                              : ''}
                            {typeof p.commissionPercent === 'number'
                              ? `${p.commissionPercent}%`
                              : '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#5a6470]">Hitos obra</p>
                          <p className="font-semibold text-[#14263D] tabular-nums">
                            {ms.length > 0 ? `${msDone}/${ms.length}` : 'Sin hitos'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex justify-end border-t border-[#14263D]/10 pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
                            doc.setFillColor(20, 38, 61);
                            doc.rect(0, 0, 210, 24, 'F');
                            doc.setFillColor(198, 154, 87);
                            doc.rect(0, 24, 210, 1.2, 'F');
                            doc.setTextColor(255, 255, 255);
                            doc.setFont('helvetica', 'bold');
                            doc.setFontSize(13);
                            doc.text(config.brandName.toUpperCase(), 16, 14);
                            doc.setFont('helvetica', 'normal');
                            doc.setFontSize(8.5);
                            doc.text('FICHA DE PROYECTO ASIGNADO', 194, 14, { align: 'right' });

                            let y = 36;
                            doc.setTextColor(20, 38, 61);
                            doc.setFont('helvetica', 'bold');
                            doc.setFontSize(12);
                            doc.text(`${p.referenceId} · ${p.serviceType}`, 16, y);
                            y += 8;
                            doc.setFont('helvetica', 'normal');
                            doc.setFontSize(9.5);
                            const rows = [
                              `Colaborador: ${portal.companyName}`,
                              `Zona: ${p.location}`,
                              `Cliente (nombre de pila): ${p.clientFirstName || '—'}`,
                              `Superficie: ${p.surfaceM2 ? `${p.surfaceM2} m²` : '—'}`,
                              `Estado: ${p.status}`,
                              `Asignado el: ${p.assignedDate || '—'}`,
                              `Presupuesto base: ${typeof p.quoteAmount === 'number' ? `${p.quoteAmount.toLocaleString('es-ES')} €` : '—'}`,
                              `Cobrado informado: ${(p.collabPaidTotal || 0).toLocaleString('es-ES')} €`,
                              `Comisión pactada: ${typeof p.commissionFixedAmount === 'number' ? `${p.commissionFixedAmount} € fijo + ` : ''}${typeof p.commissionPercent === 'number' ? `${p.commissionPercent}%` : '—'}`,
                              `Estado comisión: ${p.commissionStatus || '—'}`,
                            ];
                            for (const r of rows) {
                              doc.text(r, 16, y);
                              y += 6.2;
                            }
                            if (ms.length > 0) {
                              y += 4;
                              doc.setFont('helvetica', 'bold');
                              doc.text('Hitos de obra:', 16, y);
                              y += 6;
                              doc.setFont('helvetica', 'normal');
                              for (const m of ms) {
                                doc.text(`${m.completed ? '[x]' : '[ ]'} ${m.title}`, 18, y);
                                y += 5.5;
                              }
                            }
                            doc.save(`proyecto-${p.referenceId}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_'));
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-[#F5F6F7] px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#e8edf3]"
                        >
                          <Download className="h-3 w-3" />
                          Descargar ficha PDF
                        </button>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Recent submissions */}
              <div className="pt-4">
                <h2 className="mb-3 text-base font-bold text-[#14263D]">Mis comunicaciones enviadas</h2>
                {submissions.length === 0 ? (
                  <p className="border border-[#14263D]/12 bg-white p-4 text-xs text-[#5a6470]">
                    Aún no has enviado reportes desde el portal.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {submissions.map((s) => (
                      <div key={s.id} className="border border-[#14263D]/12 bg-white p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-[#14263D]">
                            {PORTAL_SUBMISSION_TYPE_LABELS[s.type]} · {s.title}
                            {s.referenceId ? ` (${s.referenceId})` : ''}
                          </div>
                          <span
                            className={`border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              s.status === 'aprobada'
                                ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
                                : s.status === 'rechazada'
                                  ? 'border-[#9b1c1c]/25 bg-[#fef2f2] text-[#9b1c1c]'
                                  : 'border-[#C69A57]/45 bg-[#faf4e8] text-[#8a6328]'
                            }`}
                          >
                            {s.status}
                          </span>
                        </div>
                        {s.adminNote && (
                          <p className="mt-1 text-[11px] text-[#005AA7]">
                            Respuesta admin: {s.adminNote}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Submission Form */}
            <div>
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="space-y-3 border border-[#14263D]/15 bg-white p-5"
              >
                <div className="flex items-center gap-2 border-b border-[#14263D]/10 pb-3">
                  <FileCheck2 className="h-4 w-4 text-[#005AA7]" />
                  <h2 className="text-sm font-bold text-[#14263D]">Enviar actualización</h2>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Tipo de comunicación
                  </label>
                  <select
                    value={subType}
                    onChange={(e) => setSubType(e.target.value as PortalSubmissionType)}
                    className="w-full border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs text-[#14263D]"
                  >
                    {(Object.keys(PORTAL_SUBMISSION_TYPE_LABELS) as PortalSubmissionType[]).map((k) => (
                      <option key={k} value={k}>
                        {PORTAL_SUBMISSION_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Expediente relacionado (opcional)
                  </label>
                  <select
                    value={selectedLeadId}
                    onChange={(e) => setSelectedLeadId(e.target.value)}
                    className="w-full border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs text-[#14263D]"
                  >
                    <option value="">— General / Documentación —</option>
                    {projects.map((p) => (
                      <option key={p.leadId} value={p.leadId}>
                        {p.referenceId} · {p.serviceType}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Título / resumen *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej. Primer pago señal cliente"
                    className="w-full border border-[#14263D]/20 px-2.5 py-2 text-xs text-[#14263D]"
                  />
                </div>

                {(subType === 'cobro_cliente' || subType === 'propuesta_ampliacion') && (
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Importe sin IVA (€)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full border border-[#14263D]/20 px-2.5 py-2 text-xs tabular-nums text-[#14263D]"
                    />
                  </div>
                )}

                {subType === 'cobro_cliente' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                        Fecha cobro
                      </label>
                      <input
                        type="date"
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        className="w-full border border-[#14263D]/20 px-2 py-2 text-xs text-[#14263D]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                        Medio
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full border border-[#14263D]/20 bg-white px-2 py-2 text-xs text-[#14263D]"
                      >
                        {COMMISSION_PAYMENT_METHOD_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {(subType === 'cobro_cliente' || subType === 'documento_cumplimiento') && (
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Referencia justificante / enlace HTTPS
                    </label>
                    <input
                      type="text"
                      value={receiptRef}
                      onChange={(e) => setReceiptRef(e.target.value)}
                      placeholder="Ej. Justificante transferencia o URL Drive"
                      className="w-full border border-[#14263D]/20 px-2.5 py-2 text-xs text-[#14263D]"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Detalles / notas
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full border border-[#14263D]/20 px-2.5 py-2 text-xs text-[#14263D]"
                  />
                </div>

                {loadError && (
                  <p className="border border-[#9b1c1c]/25 bg-[#fef2f2] p-2 text-xs text-[#9b1c1c]">
                    {loadError}
                  </p>
                )}
                {feedback && (
                  <p className="flex items-start gap-1.5 border border-[#15803d]/30 bg-[#f4fbf6] p-2 text-xs text-[#15803d]">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {feedback}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 bg-[#14263D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
                >
                  {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Enviar a administración
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
