import { AlertTriangle, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { saveAdminContractTemplate } from '../../services/contractsStore';
import {
  AVAILABLE_TEMPLATE_VARIABLES,
  CONTRACT_TYPE_LABELS,
  CONTRACT_TYPE_OPTIONS,
  type ContractOptionalClause,
  type ContractTemplateRecord,
  type ContractType,
} from '../../utils/contractTemplates';

interface ContractTemplateEditorModalProps {
  template: ContractTemplateRecord | null;
  cloneMode?: boolean;
  onSaved: () => void;
  onClose: () => void;
}

export function ContractTemplateEditorModal({
  template,
  cloneMode = false,
  onSaved,
  onClose,
}: ContractTemplateEditorModalProps) {
  const isEditingExisting = Boolean(template && !cloneMode);

  const [code, setCode] = useState(
    cloneMode && template ? `${template.code}-COP` : template?.code || '',
  );
  const [name, setName] = useState(
    cloneMode && template ? `${template.name} (Copia)` : template?.name || '',
  );
  const [type, setType] = useState<ContractType>(template?.type || 'contrato_marco');
  const [version, setVersion] = useState(
    cloneMode && template ? '1.1' : template?.version || '1.0',
  );
  const [active, setActive] = useState(template ? template.active : true);
  const [requiresLegalReview, setRequiresLegalReview] = useState(
    template ? template.requiresLegalReview : true,
  );
  const [legalWarning, setLegalWarning] = useState(
    template?.legalWarning ||
      'BORRADOR SUJETO A REVISIÓN JURÍDICA. Revisa esta plantilla con tu asesor legal antes de su firma.',
  );
  const [changeLog, setChangeLog] = useState(template?.changeLog || '');
  const [body, setBody] = useState(template?.body || '');
  const [optionalClauses, setOptionalClauses] = useState<ContractOptionalClause[]>(
    template?.optionalClauses || [],
  );
  const [newClauseTitle, setNewClauseTitle] = useState('');
  const [newClauseText, setNewClauseText] = useState('');
  const [showVars, setShowVars] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleAddClause = () => {
    if (!newClauseTitle.trim() || !newClauseText.trim()) return;
    setOptionalClauses((prev) => [
      ...prev,
      {
        id: `opc_${Date.now().toString(36)}`,
        title: newClauseTitle.trim().slice(0, 120),
        text: newClauseText.trim().slice(0, 2000),
        defaultEnabled: false,
      },
    ]);
    setNewClauseTitle('');
    setNewClauseText('');
  };

  const handleSave = async () => {
    setError(null);
    if (code.trim().length < 2 || name.trim().length < 2 || body.trim().length < 20) {
      setError('Código, nombre y contenido del cuerpo son obligatorios.');
      return;
    }
    setSaving(true);
    try {
      await saveAdminContractTemplate(
        {
          code: code.trim().toUpperCase(),
          name: name.trim(),
          type,
          version: version.trim() || '1.0',
          active,
          requiresLegalReview,
          legalWarning: legalWarning.trim(),
          body: body.trim(),
          optionalClauses,
          changeLog: changeLog.trim(),
        },
        isEditingExisting ? template!.id : undefined,
      );
      onSaved();
    } catch {
      setError('No se pudo guardar la plantilla.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1b2c]/70 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Editor de plantilla contractual"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-4xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#14263D]/12 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-[#14263D]">
              {isEditingExisting
                ? `Editar plantilla ${template?.code}`
                : cloneMode
                  ? `Clonar plantilla ${template?.code}`
                  : 'Nueva plantilla contractual'}
            </h2>
            <p className="text-xs text-[#5a6470]">
              Cambiar una plantilla nunca altera los contratos ya generados o firmados anteriormente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Código *</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PL-MARCO-V2"
                maxLength={40}
                className={`${inputClass} font-mono uppercase`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Nombre *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={160}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Versión *</label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.0"
                maxLength={24}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Tipo de documento
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as ContractType)}
                className={inputClass}
              >
                {CONTRACT_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {CONTRACT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex cursor-pointer items-center gap-2 self-end border border-[#14263D]/12 bg-[#F5F6F7] px-3 py-2 text-xs font-semibold text-[#14263D]">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 accent-[#15803d]"
              />
              Plantilla activa
            </label>
            <label className="flex cursor-pointer items-center gap-2 self-end border border-[#C69A57]/40 bg-[#faf7f1] px-3 py-2 text-xs font-semibold text-[#8a6328]">
              <input
                type="checkbox"
                checked={requiresLegalReview}
                onChange={(e) => setRequiresLegalReview(e.target.checked)}
                className="h-4 w-4 accent-[#8a6328]"
              />
              Mostrar aviso revisión legal
            </label>
          </div>

          {requiresLegalReview && (
            <div className="flex items-start gap-2 border border-[#C69A57]/45 bg-[#faf7f1] p-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6328]" />
              <div className="flex-1">
                <label className="mb-1 block text-[11px] font-semibold text-[#8a6328]">
                  Texto de advertencia legal visible en vista previa y PDF
                </label>
                <input
                  type="text"
                  value={legalWarning}
                  onChange={(e) => setLegalWarning(e.target.value)}
                  maxLength={600}
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-[#14263D]">
                Cuerpo de la plantilla (admite variables {'{{clave}}'}) *
              </label>
              <button
                type="button"
                onClick={() => setShowVars((v) => !v)}
                className="cursor-pointer text-[11px] font-semibold text-[#005AA7] hover:underline"
              >
                {showVars ? 'Ocultar variables' : 'Ver variables disponibles'}
              </button>
            </div>
            {showVars && (
              <div className="mb-2 grid max-h-40 grid-cols-2 gap-1 overflow-y-auto border border-[#14263D]/12 bg-[#F5F6F7] p-2.5 text-[10px] sm:grid-cols-3">
                {AVAILABLE_TEMPLATE_VARIABLES.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => setBody((prev) => `${prev}{{${v.key}}}`)}
                    className="cursor-pointer truncate border border-[#14263D]/10 bg-white px-2 py-1 text-left hover:bg-[#e6f0fa]"
                    title={`Insertar {{${v.key}}} — ${v.label}`}
                  >
                    <span className="font-mono font-bold text-[#005AA7]">{`{{${v.key}}}`}</span>
                    <span className="ml-1 text-[#5a6470]">{v.label}</span>
                  </button>
                ))}
              </div>
            )}
            <textarea
              rows={13}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className={`${inputClass} resize-y font-mono text-[11px] leading-relaxed`}
            />
          </div>

          {/* Optional clauses editor */}
          <div className="space-y-2 border border-[#14263D]/12 bg-[#F5F6F7] p-3">
            <p className="text-xs font-bold text-[#14263D]">
              Cláusulas opcionales ({optionalClauses.length})
            </p>
            {optionalClauses.map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-2 border border-[#14263D]/12 bg-white p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#14263D]">{c.title}</p>
                  <p className="text-[11px] text-[#5a6470]">{c.text}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setOptionalClauses((prev) => prev.filter((item) => item.id !== c.id))
                  }
                  aria-label="Eliminar cláusula opcional"
                  className="cursor-pointer p-1 text-[#9b1c1c] hover:bg-[#fef2f2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={newClauseTitle}
                onChange={(e) => setNewClauseTitle(e.target.value)}
                placeholder="Título cláusula opcional"
                className={`${inputClass} sm:col-span-4`}
              />
              <input
                type="text"
                value={newClauseText}
                onChange={(e) => setNewClauseText(e.target.value)}
                placeholder="Texto de la cláusula (admite {{variables}})..."
                className={`${inputClass} sm:col-span-6`}
              />
              <button
                type="button"
                onClick={handleAddClause}
                className="inline-flex cursor-pointer items-center justify-center gap-1 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Registro de cambios / motivo de versión
            </label>
            <input
              type="text"
              value={changeLog}
              onChange={(e) => setChangeLog(e.target.value)}
              placeholder="Ej. Actualización de cláusula de protección comercial tras revisión legal"
              maxLength={1200}
              className={inputClass}
            />
          </div>

          {error && <p className="text-xs font-semibold text-[#9b1c1c]">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Guardar plantilla
          </button>
        </div>
      </div>
    </div>
  );
}
