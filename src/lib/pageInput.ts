/**
 * Pure helpers for touch-friendly numeric page inputs.
 *
 * Key mobile UX invariant: while the user is actively typing, we NEVER clamp
 * or overwrite partial/empty input (e.g. clearing "17" to "" or typing "2"
 * on the way to "22" when min is 16). Clamping only happens when committing
 * on blur/Enter or when stepping with -/+ buttons.
 */

export function clampPageNumber(value: number, min: number, max: number): number {
  const safeMin = Number.isFinite(min) ? Math.floor(min) : 1;
  const safeMax = Number.isFinite(max) ? Math.max(safeMin, Math.floor(max)) : safeMin;
  if (!Number.isFinite(value)) return safeMin;
  return Math.max(safeMin, Math.min(Math.floor(value), safeMax));
}

/** Strips any non-digit characters so mobile keyboards/pastes stay clean digits. */
export function sanitizePageDraft(raw: string): string {
  return raw.replace(/\D+/g, '');
}

/**
 * Returns the parsed integer ONLY if the draft is non-empty and already within
 * [min, max]. Returns null for empty strings or out-of-range partial numbers
 * (like "2" while typing "22" when min is 16) so callers never snap the input.
 */
export function parseInRangePageDraft(draft: string, min: number, max: number): number | null {
  const cleaned = sanitizePageDraft(draft);
  if (!cleaned) return null;
  const parsed = parseInt(cleaned, 10);
  if (Number.isNaN(parsed)) return null;
  const safeMin = Math.floor(min);
  const safeMax = Math.max(safeMin, Math.floor(max));
  if (parsed < safeMin || parsed > safeMax) return null;
  return parsed;
}

/**
 * Resolves a draft string when the user commits (blur / Enter / submit).
 * Empty drafts fall back to `fallbackValue` (clamped into [min, max]);
 * numeric drafts are clamped into [min, max].
 */
export function commitPageDraft(
  draft: string,
  fallbackValue: number,
  min: number,
  max: number
): number {
  const cleaned = sanitizePageDraft(draft);
  if (!cleaned) {
    return clampPageNumber(fallbackValue, min, max);
  }
  const parsed = parseInt(cleaned, 10);
  if (Number.isNaN(parsed)) {
    return clampPageNumber(fallbackValue, min, max);
  }
  return clampPageNumber(parsed, min, max);
}

/** Steps a page number by `delta` (+1 / -1), clamped into [min, max]. */
export function stepPageNumber(
  currentValue: number,
  delta: number,
  min: number,
  max: number
): number {
  const base = clampPageNumber(currentValue, min, max);
  return clampPageNumber(base + delta, min, max);
}
