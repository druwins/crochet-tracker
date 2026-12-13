export type FocusInstructionDensity = 'short' | 'medium' | 'long' | 'xlong';

/**
 * Picks a typography density tier for a round instruction in Focus Mode so short
 * rounds remain bold and glanceable while multi-clause instructions scale down
 * smoothly to fit comfortably (especially in landscape or alongside notes).
 */
export function getFocusInstructionDensity(
  instruction: string,
  additionalTextLength = 0
): FocusInstructionDensity {
  const normalized = instruction.trim().replace(/\s+/g, ' ');
  const len = normalized.length;
  const extra = Math.max(0, additionalTextLength);

  if (len > 200 || (len > 150 && extra > 120)) return 'xlong';
  if (len > 105 || (len > 75 && extra > 120)) return 'long';
  if (len > 48 || (len > 36 && extra > 140)) return 'medium';
  return 'short';
}
