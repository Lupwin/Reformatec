/**
 * Safe JSON serialization helpers that prevent silent mid-token truncation
 * when persisting serialized fields into size-capped Firestore string attributes.
 */

export function serializeJsonWithLimit(
  value: unknown,
  maxChars: number,
  fieldLabel: string,
): string {
  const json = JSON.stringify(value);
  if (json.length > maxChars) {
    throw new Error(
      `El campo "${fieldLabel}" supera el límite seguro de ${maxChars} caracteres (${json.length}). Reduce o divide los registros antes de guardar para evitar pérdida de datos.`,
    );
  }
  return json;
}

/**
 * Guarantees valid JSON for non-blocking audit log metadata while staying within
 * the Firestore field limit.
 */
export function serializeAuditDetailsSafe(
  details: Record<string, unknown>,
  maxChars = 4000,
): string {
  const json = JSON.stringify(details);
  if (json.length <= maxChars) return json;
  const compact: Record<string, unknown> = {
    _truncated: true,
    _originalLength: json.length,
    keys: Object.keys(details).slice(0, 30),
  };
  const previewBudget = Math.max(200, maxChars - JSON.stringify(compact).length - 40);
  compact.preview = json.slice(0, previewBudget);
  return JSON.stringify(compact);
}
