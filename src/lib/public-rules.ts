/**
 * Grading rules contain the exact checks (selectors, regex patterns, attribute names, expected
 * values). They are evaluated on the server only. The student's browser only needs the
 * human-readable parts to show the checklist and to re-localize feedback, so this helper keeps
 * an allow-list of display fields and drops everything else.
 *
 * The array length and order are preserved, because saved feedback refers to rules by index.
 */
const DISPLAY_FIELDS = [
  'file',
  'target',
  'name',
  'name_en',
  'title',
  'message',
  'message_en',
  'successMessage',
  'successMessage_en',
] as const;

type PublicDiagnostic = { message?: string; message_en?: string };
export type PublicRule = Partial<Record<(typeof DISPLAY_FIELDS)[number], string>> & {
  diagnostics?: PublicDiagnostic[];
};

function pickStrings(source: Record<string, unknown>, keys: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string') out[key] = value;
  }
  return out;
}

export function toPublicRule(rule: unknown): PublicRule {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) return {};
  const source = rule as Record<string, unknown>;
  const publicRule: PublicRule = pickStrings(source, DISPLAY_FIELDS);
  if (Array.isArray(source.diagnostics)) {
    publicRule.diagnostics = source.diagnostics.map((diag) =>
      diag && typeof diag === 'object' && !Array.isArray(diag)
        ? pickStrings(diag as Record<string, unknown>, ['message', 'message_en'])
        : {}
    );
  }
  return publicRule;
}

/** Returns a JSON string safe to send to the browser, or null when there is nothing to show. */
export function toPublicRules(validationRulesJson: string | null | undefined): string | null {
  if (!validationRulesJson) return null;
  try {
    const parsed: unknown = JSON.parse(validationRulesJson);
    if (!Array.isArray(parsed)) return null;
    return JSON.stringify(parsed.map(toPublicRule));
  } catch {
    return null;
  }
}