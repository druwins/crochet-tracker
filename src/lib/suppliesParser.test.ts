import { describe, expect, it } from 'vitest';
import {
  extractAbbreviationsFromText,
  extractSuppliesFromText,
  mergeAbbreviations,
  mergeExtractedHooks,
  mergeExtractedYarns,
  mergeNotionsIntoNotes,
} from './suppliesParser';

describe('extractSuppliesFromText', () => {
  it('extracts hooks, yarns, and notions from a multi-line web "You will need:" block', () => {
    const text = `
You will need:
Approx 180g Red Heart Hygge in Rust
Approx 50g of Ivory worsted weight yarn (I used I Love this Yarn from Hobby Lobby)
Crochet Hook in Size 4mm
Tapestry Needle (I recommend a large one for the bulky yarn.)
Polyfil
12mm safety eyes
stitch marker

Abbreviations
SC- single crochet
    `;

    const supplies = extractSuppliesFromText(text);
    expect(supplies.hooks).toEqual([{ size: '4.0 mm (G-6)' }]);
    expect(supplies.yarns).toEqual([
      { name: 'Red Heart Hygge (Approx 180g)', color: 'Rust' },
      {
        name: 'I Love this Yarn from Hobby Lobby (Approx 50g)',
        weight: '4 — Medium (Worsted)',
        color: 'Ivory',
      },
    ]);
    // 12mm safety eyes must NOT become a 12mm hook, and Tapestry Needle (... bulky yarn) must NOT become a yarn
    expect(supplies.notions).toEqual([
      'Tapestry Needle (I recommend a large one for the bulky yarn.)',
      'Polyfil',
      '12mm safety eyes',
      'Stitch marker',
    ]);
  });

  it('extracts supplies from book-style comma-separated and bulleted MATERIALS sections', () => {
    const commaBook = `
YOU WILL NEED
Fingering weight yarn, 2.5 mm hook, safety eyes

HEAD
Rnd 1: 6 sc in MR [6]
    `;
    const commaResult = extractSuppliesFromText(commaBook);
    expect(commaResult.hooks).toEqual([{ size: '2.5 mm' }]);
    expect(commaResult.yarns).toEqual([{ weight: '1 — Super Fine (Fingering)' }]);
    expect(commaResult.notions).toEqual(['Safety eyes']);

    const bulletBook = `
MATERIALS
• Sport weight cotton yarn in light gray, pink, and white
• 3.5 mm and 2.5 mm crochet hooks
• 8 mm safety eyes
• Fiberfill stuffing
• Yarn needle and stitch marker

HEAD
Rnd 1: 6 sc in MR [6]
    `;
    const bulletResult = extractSuppliesFromText(bulletBook);
    expect(bulletResult.hooks).toEqual([{ size: '3.5 mm (E-4)' }, { size: '2.5 mm' }]);
    expect(bulletResult.yarns).toEqual([
      {
        weight: '2 — Fine (Sport)',
        material: 'Cotton',
        color: 'light gray, pink, and white',
      },
    ]);
    expect(bulletResult.notions).toEqual([
      '8 mm safety eyes',
      'Fiberfill stuffing',
      'Yarn needle and stitch marker',
    ]);
  });

  it('extracts inline Hook/Yarn metadata lines even without a supplies heading', () => {
    const text = `
COZY BEAR
Hook: 3.5 mm | Yarn: Worsted cotton

HEAD
R1: 6 sc in MR (6)
    `;
    const supplies = extractSuppliesFromText(text);
    expect(supplies.hooks).toEqual([{ size: '3.5 mm (E-4)' }]);
    expect(supplies.yarns).toEqual([
      { weight: '4 — Medium (Worsted)', material: 'Cotton' },
    ]);
  });

  it('merges hooks, yarns, and notions into existing project supplies without duplicates', () => {
    const mergedHooks = mergeExtractedHooks(
      [{ id: 'h1', size: '4mm' }],
      [{ size: '4.0 mm (G-6)' }, { size: '3.5 mm (E-4)' }]
    );
    expect(mergedHooks).toHaveLength(2);
    expect(mergedHooks[1].size).toBe('3.5 mm (E-4)');

    const mergedYarns = mergeExtractedYarns(
      [{ id: 'y1', name: 'Red Heart Hygge (Approx 180g)', color: 'Rust' }],
      [
        { name: 'Red Heart Hygge (Approx 180g)', color: 'Rust' },
        { color: 'Ivory', weight: '4 — Medium (Worsted)' },
      ]
    );
    expect(mergedYarns).toHaveLength(2);

    const mergedNotes = mergeNotionsIntoNotes('Existing project note.', [
      'Polyfil',
      '12mm safety eyes',
    ]);
    expect(mergedNotes).toBe('Existing project note.\n\nOther materials:\n• Polyfil\n• 12mm safety eyes');

    // Re-merging identical notions does not duplicate them
    const mergedAgain = mergeNotionsIntoNotes(mergedNotes, ['Polyfil', 'Stitch marker']);
    expect(mergedAgain).toContain('• Stitch marker');
    expect(mergedAgain.match(/Polyfil/g)).toHaveLength(1);

    const withDetails = mergeNotionsIntoNotes(
      '',
      ['Tapestry needle'],
      ['Target Size: Roughly 8" x 8"']
    );
    expect(withDetails).toBe('Target Size: Roughly 8" x 8"\n\nOther materials:\n• Tapestry needle');
  });

  it('extracts and merges stitch abbreviations without duplicates', () => {
    const text = `
Stitch Abbreviations (US Terms)
ch: chain
sc: single crochet
dc: double crochet
sk: skip

Row 1: sc across
    `;
    const extracted = extractAbbreviationsFromText(text);
    expect(extracted).toEqual([
      { abbr: 'ch', meaning: 'chain' },
      { abbr: 'sc', meaning: 'single crochet' },
      { abbr: 'dc', meaning: 'double crochet' },
      { abbr: 'sk', meaning: 'skip' },
    ]);

    const merged = mergeAbbreviations(
      [{ abbr: 'SC', meaning: 'single crochet' }],
      extracted
    );
    expect(merged).toHaveLength(4);
    expect(merged.map((a) => a.abbr)).toEqual(['SC', 'ch', 'dc', 'sk']);
  });
});
