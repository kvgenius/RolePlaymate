/**
 * Friendly names for Ollama models, kept in RolePlaymate's own config and never sent to Ollama.
 * Ollama has no display-name field, and the app's guess (the model family) is the same for many
 * community fine-tunes ("Llama" for Rocinante, Cydonia, Mag-Mell...), so the user can name them.
 */
export const MODEL_ALIAS_MAX_LENGTH = 60;

/** Trims, collapses runs of whitespace, and caps the length. Empty means "no alias". */
export function sanitizeModelAlias(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, MODEL_ALIAS_MAX_LENGTH).trim();
}

/** Keeps only string -> non-empty string entries, so a hand-edited config can't break the list. */
export function sanitizeModelAliases(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [model, alias] of Object.entries(raw as Record<string, unknown>)) {
    const clean = sanitizeModelAlias(alias);
    if (model && clean) out[model] = clean;
  }
  return out;
}
