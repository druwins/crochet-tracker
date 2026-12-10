import { describe, expect, it } from 'vitest';
import { extractOrderedTextFromSpans, type PdfTextSpan } from './pdfLayout';
import { parseCrochetPatternText } from './patternParser';

function span(x: number, y: number, str: string, width?: number, height = 10): PdfTextSpan {
  return {
    x,
    y,
    width: width ?? str.length * 5.2,
    height,
    str,
  };
}

describe('extractOrderedTextFromSpans (column-aware PDF text extraction)', () => {
  it('reads a 2-column crochet pattern left column first, then right column', () => {
    const pageWidth = 612;
    const spans: PdfTextSpan[] = [
      // Left column (x = 45..270) and Right column (x = 325..555) on identical y baselines
      span(45, 700, 'HEAD'),
      span(325, 700, 'R6: (3 sc, inc) x 6 (30)'),
      span(45, 682, 'R1: 6 sc in magic ring (6)'),
      span(325, 682, 'R7-9: sc around (30)'),
      span(45, 664, 'R2: inc in each st around (12)'),
      span(325, 664, 'R10: (3 sc, dec) x 6 (24)'),
      span(45, 646, 'R3: (1 sc, inc) x 6 (18)'),
      span(325, 646, 'R11: (2 sc, dec) x 6 (18)'),
      span(45, 628, 'R4: (2 sc, inc) x 6 (24)'),
      span(325, 628, 'R12: (1 sc, dec) x 6 (12)'),
      span(45, 610, 'R5: sc in each st around (24)'),
      span(325, 610, 'R13: dec x 6, fasten off (6)'),
    ];

    const text = extractOrderedTextFromSpans(spans, pageWidth);
    const lines = text.split('\n');

    expect(lines).toEqual([
      'HEAD',
      'R1: 6 sc in magic ring (6)',
      'R2: inc in each st around (12)',
      'R3: (1 sc, inc) x 6 (18)',
      'R4: (2 sc, inc) x 6 (24)',
      'R5: sc in each st around (24)',
      'R6: (3 sc, inc) x 6 (30)',
      'R7-9: sc around (30)',
      'R10: (3 sc, dec) x 6 (24)',
      'R11: (2 sc, dec) x 6 (18)',
      'R12: (1 sc, dec) x 6 (12)',
      'R13: dec x 6, fasten off (6)',
    ]);

    const parsed = parseCrochetPatternText(text, { expandRanges: true });
    expect(parsed.rounds.map((r) => r.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
    ]);
  });

  it('preserves full-width title banners above 2-column content and centered footers below', () => {
    const pageWidth = 612;
    const spans: PdfTextSpan[] = [
      // Full-width centered title crossing x = 306
      span(140, 750, 'BARNABY THE WOODLAND BEAR', 330, 18),
      // Two columns underneath
      span(45, 700, 'R1: 6 sc in MR (6)'),
      span(325, 700, 'R5: (3 sc, inc) x 6 (30)'),
      span(45, 682, 'R2: inc x 6 (12)'),
      span(325, 682, 'R6: sc around (30)'),
      span(45, 664, 'R3: (1 sc, inc) x 6 (18)'),
      span(325, 664, 'R7: (3 sc, dec) x 6 (24)'),
      span(45, 646, 'R4: (2 sc, inc) x 6 (24)'),
      span(325, 646, 'R8: (2 sc, dec) x 6 (18)'),
      // Centered footer crossing x = 306
      span(285, 40, 'Page 14', 45, 9),
    ];

    const lines = extractOrderedTextFromSpans(spans, pageWidth).split('\n');
    expect(lines[0]).toBe('BARNABY THE WOODLAND BEAR');
    expect(lines[1]).toBe('R1: 6 sc in MR (6)');
    expect(lines[4]).toBe('R4: (2 sc, inc) x 6 (24)');
    expect(lines[5]).toBe('R5: (3 sc, inc) x 6 (30)');
    expect(lines[lines.length - 1]).toBe('Page 14');
  });

  it('handles 2-column pages where a photo takes up most of the right column', () => {
    const pageWidth = 612;
    const spans: PdfTextSpan[] = [
      span(45, 700, 'R1: 6 sc in magic ring (6)'),
      span(45, 682, 'R2: inc x 6 (12)'),
      span(45, 664, 'R3: (1 sc, inc) x 6 (18)'),
      span(45, 646, 'R4: (2 sc, inc) x 6 (24)'),
      span(45, 628, 'R5: (3 sc, inc) x 6 (30)'),
      span(45, 610, 'R6: sc around (30)'),
      span(45, 592, 'R7: sc around (30)'),
      span(45, 574, 'R8: (3 sc, dec) x 6 (24)'),
      // Photo ends around y=570; only 3 rows of text sit in bottom-right column
      span(325, 574, 'BODY'),
      span(45, 556, 'R9: (2 sc, dec) x 6 (18)'),
      span(325, 556, 'R1: 6 sc in magic ring (6)'),
      span(45, 538, 'R10: (1 sc, dec) x 6 (12)'),
      span(325, 538, 'R2: inc x 6 (12)'),
    ];

    const lines = extractOrderedTextFromSpans(spans, pageWidth).split('\n');
    expect(lines.indexOf('R10: (1 sc, dec) x 6 (12)')).toBeLessThan(lines.indexOf('BODY'));
    expect(lines[lines.length - 1]).toBe('R2: inc x 6 (12)');
  });

  it('keeps single-column pages with right-aligned stitch counts intact on each line', () => {
    const pageWidth = 612;
    const spans: PdfTextSpan[] = [
      span(50, 700, 'R1: 6 sc in magic ring', 120),
      span(520, 700, '(6)', 18),
      span(50, 682, 'R2: inc in every stitch around the ring', 210),
      span(515, 682, '(12)', 22),
      span(50, 664, 'R3: *1 sc, inc* repeat 6 times around', 200),
      span(515, 664, '(18)', 22),
      span(50, 646, 'R4: *2 sc, inc* repeat 6 times around', 200),
      span(515, 646, '(24)', 22),
    ];

    const lines = extractOrderedTextFromSpans(spans, pageWidth).split('\n');
    expect(lines).toEqual([
      'R1: 6 sc in magic ring (6)',
      'R2: inc in every stitch around the ring (12)',
      'R3: *1 sc, inc* repeat 6 times around (18)',
      'R4: *2 sc, inc* repeat 6 times around (24)',
    ]);
  });

  it('preserves native PDF stream order (matching copy-paste) when Column 1 precedes Column 2', () => {
    const pageWidth = 612;
    // Emulates InDesign / Canva / Word PDFs where copy-paste already reads Col 1 then Col 2
    const spans: PdfTextSpan[] = [
      // Full-width intro lines at top
      span(45, 760, 'HEN AMIGURUMI PATTERN', 260, 14),
      span(45, 740, 'Materials: Worsted cotton yarn, 3.5 mm hook, safety eyes, fiberfill.', 480),
      // Entire Column 1 in stream order (even with a tight 10pt gutter to Col 2!)
      span(45, 700, 'BODY', 35),
      span(45, 684, 'R1:', 18),
      span(66, 684, '6 sc in magic ring (6)', 130),
      span(45, 668, 'R2: inc in each st around (12)', 240),
      span(45, 652, 'R3: (1 sc, inc) x 6 (18)', 240),
      // Stream jumps UPWARD to Column 2 (x = 295, only 10pt after Col 1's 285!)
      span(295, 700, 'WINGS (make 2)', 95),
      span(295, 684, 'R1: 6 sc in magic ring (6)', 160),
      span(295, 668, 'R2: (1 sc, inc) x 3 (9)', 150),
      span(295, 652, 'R3-4: sc around (9)', 130),
    ];

    const lines = extractOrderedTextFromSpans(spans, pageWidth, 'auto').split('\n');
    expect(lines).toEqual([
      'HEN AMIGURUMI PATTERN',
      'Materials: Worsted cotton yarn, 3.5 mm hook, safety eyes, fiberfill.',
      'BODY',
      'R1: 6 sc in magic ring (6)',
      'R2: inc in each st around (12)',
      'R3: (1 sc, inc) x 6 (18)',
      'WINGS (make 2)',
      'R1: 6 sc in magic ring (6)',
      'R2: (1 sc, inc) x 3 (9)',
      'R3-4: sc around (9)',
    ]);
  });

  it('splits 2-column pattern underneath a tall full-width intro even when spans are row-interleaved', () => {
    const pageWidth = 612;
    const spans: PdfTextSpan[] = [
      // 7 full-width intro lines (>50% of page!) crossing the center
      span(45, 760, 'FULL WIDTH PATTERN TITLE FOR THIS COLLECTION PAGE', 480),
      span(45, 744, 'Yarn: Use worsted weight cotton yarn in main and contrast shades.', 480),
      span(45, 728, 'Hooks: 3.5 mm for the body and 2.75 mm for small detail pieces.', 480),
      span(45, 712, 'Gauge: 18 sc and 20 rows = 4 inches in continuous spiral rounds.', 480),
      span(45, 696, 'Notions: 9 mm safety eyes, stitch marker, yarn needle, stuffing.', 480),
      span(45, 680, 'Notes: Work in continuous rounds without joining unless stated.', 480),
      span(45, 664, 'Abbreviations: sc = single crochet, inc = increase, dec = decrease.', 480),
      // Interleaved 2-column block at the bottom with tight 12pt gutter (288 -> 300)
      span(45, 630, 'R1: 6 sc in magic ring (6)', 243),
      span(300, 630, 'R5: (3 sc, inc) x 6 (30)', 240),
      span(45, 614, 'R2: inc in each st around (12)', 243),
      span(300, 614, 'R6: sc in each st around (30)', 240),
      span(45, 598, 'R3: (1 sc, inc) x 6 (18)', 243),
      span(300, 598, 'R7: (3 sc, dec) x 6 (24)', 240),
      span(45, 582, 'R4: (2 sc, inc) x 6 (24)', 243),
      span(300, 582, 'R8: (2 sc, dec) x 6 (18)', 240),
    ];

    const lines = extractOrderedTextFromSpans(spans, pageWidth, 'auto').split('\n');
    expect(lines.slice(-8)).toEqual([
      'R1: 6 sc in magic ring (6)',
      'R2: inc in each st around (12)',
      'R3: (1 sc, inc) x 6 (18)',
      'R4: (2 sc, inc) x 6 (24)',
      'R5: (3 sc, inc) x 6 (30)',
      'R6: sc in each st around (30)',
      'R7: (3 sc, dec) x 6 (24)',
      'R8: (2 sc, dec) x 6 (18)',
    ]);
  });
});
