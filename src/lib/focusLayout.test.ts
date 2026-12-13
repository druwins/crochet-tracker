import { describe, expect, it } from 'vitest';
import { getFocusInstructionDensity } from './focusLayout';

describe('getFocusInstructionDensity', () => {
  it('keeps brief round instructions in the short hero tier', () => {
    expect(getFocusInstructionDensity('6 sc in magic ring')).toBe('short');
    expect(getFocusInstructionDensity('(2 sc, inc) x 6')).toBe('short');
    // Even with a long additional note, very short instructions stay bold
    expect(getFocusInstructionDensity('sc in each st around', 220)).toBe('short');
  });

  it('steps down moderately long instructions to medium', () => {
    const med = 'sc in next 4 sts, (inc, 2 sc) x 3, hdc in next 4 sts, sl st';
    expect(getFocusInstructionDensity(med)).toBe('medium');

    // Borderline length with substantial additional instructions steps to medium
    const borderline = 'sc in next 8 sts, (2 sc, inc) x 3, 4 sc';
    expect(getFocusInstructionDensity(borderline, 0)).toBe('short');
    expect(getFocusInstructionDensity(borderline, 180)).toBe('medium');
  });

  it('steps down multi-clause instructions to long', () => {
    const longInst =
      'With Color A: 4 sc, change to Color B: (bobble st, 3 sc) x 4, change back to Color A: hdc in next 4 sts, 2 dc in next st, sc to end';
    expect(getFocusInstructionDensity(longInst)).toBe('long');

    const withLongNote =
      'sc in next 6 sts, (inc, 2 sc) x 4, hdc in next 4 sts, dc in next 4 sts, sc to end';
    expect(getFocusInstructionDensity(withLongNote, 160)).toBe('long');
  });

  it('uses xlong tier for paragraph-length instructions', () => {
    const veryLong =
      'Ch 1, turn. Working in BLO: sc in first 4 sts, hdc in next 3 sts, (2 dc in next st, dc in next 2 sts) x 4, switch to contrast yarn on last yarn over, tr in next 2 sts, ch 2, sk 2 sts, (puff st, ch 1, sk 1 st) x 5, sc in remaining 8 sts across the row.';
    expect(getFocusInstructionDensity(veryLong)).toBe('xlong');
  });

  it('normalizes extra whitespace before measuring', () => {
    expect(getFocusInstructionDensity('   6 sc   in   magic   ring   ')).toBe('short');
  });
});
