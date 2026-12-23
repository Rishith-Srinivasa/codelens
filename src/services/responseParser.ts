import { z } from 'zod';
import type { DiagnosticItem } from '../types/codelens';

/**
 * Strips leading/trailing Markdown code fences safely without modifying JSON string contents.
 */
export function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json|JSON)?\s*\r?\n([\s\S]*?)\r?\n```$/);
  if (fenced) return fenced[1].trim();

  const singleLineFenced = trimmed.match(/^```(?:json|JSON)?\s*([\s\S]*?)```$/);
  if (singleLineFenced) return singleLineFenced[1].trim();

  return trimmed;
}

export type ParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/**
 * Safely parses raw model text as JSON and validates it strictly against a Zod schema.
 */
export function parseAndValidateJson<T>(
  rawText: string,
  schema: z.ZodType<T>
): ParseResult<T> {
  const cleaned = stripCodeFences(rawText);

  let jsonValue: unknown;
  try {
    jsonValue = JSON.parse(cleaned);
  } catch (err) {
    // Allow minor prose only if there is a single clear outer JSON object {...}
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        jsonValue = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
        return { ok: false, error: `Invalid JSON: ${message}` };
      }
    } else {
      const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
      return { ok: false, error: `Invalid JSON: ${message}` };
    }
  }

  const parsed = schema.safeParse(jsonValue);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 6)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    return { ok: false, error: `Schema validation failed: ${issues}` };
  }

  return { ok: true, data: parsed.data };
}

function normalizeForComparison(text: string): string {
  return text.replace(/\r\n/g, '\n').trimEnd();
}

/**
 * Verifies that a diagnostic's originalSnippet matches the exact line range [lineStart, lineEnd]
 * in the source code (allowing only CRLF/LF and trailing-newline differences).
 */
export function verifyDiagnosticSnippet(
  code: string,
  diag: Pick<DiagnosticItem, 'lineStart' | 'lineEnd' | 'originalSnippet'>
): boolean {
  if (!diag.originalSnippet && diag.originalSnippet !== '') return false;
  if (diag.lineStart < 1 || diag.lineEnd < diag.lineStart) return false;

  const lines = code.replace(/\r\n/g, '\n').split('\n');
  if (diag.lineStart > lines.length || diag.lineEnd > lines.length) {
    return false;
  }

  const targetSlice = lines.slice(diag.lineStart - 1, diag.lineEnd).join('\n');
  const normTarget = normalizeForComparison(targetSlice);
  const normSnippet = normalizeForComparison(diag.originalSnippet);

  if (normSnippet.length === 0) {
    return normTarget.length === 0;
  }

  return normTarget === normSnippet;
}

/**
 * Applies a verified diagnostic patch strictly to lines [lineStart, lineEnd].
 * Returns null if the snippet does not match those lines.
 */
export function applyDiagnosticPatch(
  code: string,
  diag: Pick<DiagnosticItem, 'lineStart' | 'lineEnd' | 'originalSnippet' | 'replacement'>
): string | null {
  if (!verifyDiagnosticSnippet(code, diag)) {
    return null;
  }

  const eol = code.includes('\r\n') ? '\r\n' : '\n';
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  const replacementLines = diag.replacement.replace(/\r\n/g, '\n').split('\n');

  lines.splice(diag.lineStart - 1, diag.lineEnd - diag.lineStart + 1, ...replacementLines);
  return lines.join(eol);
}
