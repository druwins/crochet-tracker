import { describe, expect, it } from 'vitest';
import {
  clampPageNumber,
  commitPageDraft,
  parseInRangePageDraft,
  sanitizePageDraft,
  stepPageNumber,
} from './pageInput';

describe('pageInput helpers', () => {
  it('strips non-digit characters while allowing empty strings', () => {
    expect(sanitizePageDraft('')).toBe('');
    expect(sanitizePageDraft('22')).toBe('22');
    expect(sanitizePageDraft('p. 16-22')).toBe('1622');
    expect(sanitizePageDraft('  -4 ')).toBe('4');
  });

  it('does not snap partial or empty drafts when typing 22 with min=16', () => {
    // Clearing "17" -> ""
    expect(parseInRangePageDraft('', 16, 120)).toBeNull();
    // Typing first digit "2" on the way to "22"
    expect(parseInRangePageDraft('2', 16, 120)).toBeNull();
    // Typing second digit -> "22" is valid and immediately recognized
    expect(parseInRangePageDraft('22', 16, 120)).toBe(22);
    // Above max returns null until commit
    expect(parseInRangePageDraft('220', 16, 120)).toBeNull();
  });

  it('clamps out-of-range values on commit and falls back when empty', () => {
    // Empty draft reverts to clamped fallback instead of snapping to min unexpectedly
    expect(commitPageDraft('', 17, 16, 120)).toBe(17);
    expect(commitPageDraft('', 10, 16, 120)).toBe(16);
    // Below min clamps to min on commit
    expect(commitPageDraft('2', 17, 16, 120)).toBe(16);
    // Above max clamps to max on commit
    expect(commitPageDraft('999', 17, 16, 120)).toBe(120);
    // Valid draft commits cleanly
    expect(commitPageDraft('22', 17, 16, 120)).toBe(22);
  });

  it('steps within [min, max] bounds', () => {
    expect(stepPageNumber(16, 1, 16, 120)).toBe(17);
    expect(stepPageNumber(16, -1, 16, 120)).toBe(16);
    expect(stepPageNumber(120, 1, 16, 120)).toBe(120);
    expect(stepPageNumber(10, 1, 16, 120)).toBe(17);
  });

  it('clamps safely even when max < min', () => {
    expect(clampPageNumber(5, 16, 10)).toBe(16);
  });
});
