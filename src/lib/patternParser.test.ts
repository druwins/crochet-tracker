import { describe, expect, it } from 'vitest';
import {
  applyParseDecisions,
  convertRawLinesToSteps,
  parseCrochetPatternText,
  parsePartNameAndRepeat,
  parseRowRepeatLine,
} from './patternParser';

describe('parseCrochetPatternText', () => {
  it('parses standard amigurumi rounds with stitch counts and expands ranges', () => {
    const text = `
HEAD
R1: 6 sc in magic ring (6)
R2: inc x 6 (12)
R3-5: sc in each st around (12)
R6: (1 sc, dec) x 4 [8 sts]
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.sections).toHaveLength(1);
    expect(result.sections[0].name).toBe('Head');
    expect(result.rounds).toHaveLength(6);
    expect(result.rounds[0]).toMatchObject({
      number: 1,
      label: 'R1',
      instruction: '6 sc in magic ring',
      stitchCount: '6',
    });
    expect(result.rounds[2]).toMatchObject({
      number: 3,
      label: 'R3',
      instruction: 'sc in each st around',
      stitchCount: '12',
      note: 'From R3–5',
    });
    expect(result.rounds[4]).toMatchObject({
      number: 5,
      label: 'R5',
      instruction: 'sc in each st around',
      stitchCount: '12',
    });
    expect(result.rounds[5]).toMatchObject({
      number: 6,
      label: 'R6',
      instruction: '(1 sc, dec) x 4',
      stitchCount: '8 sts',
    });
  });

  it('keeps ranges collapsed when expandRanges is false', () => {
    const text = `Rnd 4-7: sc around (24)`;
    const result = parseCrochetPatternText(text, { expandRanges: false });

    expect(result.rounds).toHaveLength(1);
    expect(result.rounds[0]).toMatchObject({
      number: 4,
      label: 'Rnd 4–7',
      instruction: 'sc around',
      stitchCount: '24',
    });
  });

  it('detects multiple part sections and joins multi-line wrapped rounds', () => {
    const text = `
BODY
Row 1: ch 10, sc in 2nd ch from hook
and across to end (9)
Row 2: ch 1, turn, sc across (9)

ARMS (make 2)
1. 6 sc in MR (6)
2. inc in each st (12)
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.sections.map((s) => s.name)).toEqual(['Body', 'Arms']);
    expect(result.sections[0].repeatCount).toBeUndefined();
    expect(result.sections[1].repeatCount).toBe(2);
    expect(result.sections[0].rounds).toHaveLength(2);
    expect(result.sections[0].rounds[0].instruction).toBe(
      'ch 10, sc in 2nd ch from hook and across to end'
    );
    expect(result.sections[1].rounds).toHaveLength(2);
  });

  it('parses book-style round headers without colons and standalone headers', () => {
    const text = `
Round 1  6 sc in magic ring (6)
Round 2  inc in each st around (12)
Rounds 3-4  sc in each st around (12)
Round 5
(1 sc, dec) x 4 (8)
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.rounds).toHaveLength(5);
    expect(result.rounds[0]).toMatchObject({
      number: 1,
      label: 'Rnd 1',
      instruction: '6 sc in magic ring',
      stitchCount: '6',
    });
    expect(result.rounds[4]).toMatchObject({
      number: 5,
      label: 'Rnd 5',
      instruction: '(1 sc, dec) x 4',
      stitchCount: '8',
    });
  });

  it('parses ALL-CAPS part headings with yarn/make notes and ignores non-part blocks & photo callouts', () => {
    const text = `
YOU WILL NEED
Fingering weight yarn, 2.5 mm hook, safety eyes

HEAD (in light gray yarn)
Rnd 1: start 6 sc in a magic ring [6]
Rnd 2: inc in all 6 st [12]

SHOES (make 2, in pink yarn, using a C-2 / 3 mm crochet hook)
Rnd 1: skip first ch, sc in next 5 ch [14]
Rnd 2: inc in next st [20]

ASSEMBLY
– Sew the ears to the head.
Rnd 18
11 st apart
Rnd 20
Back side
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.sections.map((s) => s.name)).toEqual(['Head', 'Shoes']);
    expect(result.sections[0].repeatCount).toBeUndefined();
    expect(result.sections[1].repeatCount).toBe(2);
    expect(result.sections[0].rounds).toHaveLength(2);
    expect(result.sections[1].rounds).toHaveLength(2);
    expect(result.rounds).toHaveLength(4);
  });

  it('preserves between-round instructions without breaking stitch counts or duplicating across expanded ranges', () => {
    const text = `
HEAD
Rnd 1: 6 sc in magic ring [6]
Rnd 2: inc in all 6 st [12]
Change to white yarn.
Rnd 3-5: sc in all 12 st [12]
Insert 8mm safety eyes between Rnd 3 and Rnd 4, 5 sts apart.
Stuff the head firmly.
Rnd 6: dec x 6 [6]
Fasten off, leaving a long tail for sewing.
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.sections).toHaveLength(1);
    expect(result.sections[0].name).toBe('Head');
    expect(result.rounds).toHaveLength(6);

    // Rnd 2 keeps its stitch count and gets the color change as afterNote
    expect(result.rounds[1]).toMatchObject({
      label: 'Rnd 2',
      instruction: 'inc in all 6 st',
      stitchCount: '12',
      afterNote: 'Change to white yarn.',
    });

    // Expanded Rnd 3 and Rnd 4 do NOT get the after-range note; only Rnd 5 does
    expect(result.rounds[2].afterNote).toBeUndefined();
    expect(result.rounds[3].afterNote).toBeUndefined();
    expect(result.rounds[4]).toMatchObject({
      label: 'Rnd 5',
      instruction: 'sc in all 12 st',
      stitchCount: '12',
      note: 'From Rnd 3–5',
      afterNote: 'Insert 8mm safety eyes between Rnd 3 and Rnd 4, 5 sts apart.\nStuff the head firmly.',
    });

    // Finishing instruction attaches to last round without breaking [6]
    expect(result.rounds[5]).toMatchObject({
      label: 'Rnd 6',
      instruction: 'dec x 6',
      stitchCount: '6',
      afterNote: 'Fasten off, leaving a long tail for sewing.',
    });
  });

  it('preserves between-round instructions separated by blank lines', () => {
    const text = `
R1: 6 sc in magic ring (6)
R2: inc x 6 (12)

Switch to pink yarn and work the next round in BLO.

R3: sc around (12)
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.rounds).toHaveLength(3);
    expect(result.rounds[1]).toMatchObject({
      label: 'R2',
      instruction: 'inc x 6',
      stitchCount: '12',
      afterNote: 'Switch to pink yarn and work the next round in BLO.',
    });
    expect(result.rounds[2]).toMatchObject({
      label: 'R3',
      instruction: 'sc around',
      stitchCount: '12',
    });
  });

  it('does not turn wrapped round references or numbered prose steps into bogus rounds', () => {
    const text = `
HEAD
Rnd 14: (2 sc, dec) x 6 (18)
Insert the safety eyes between
Rnd 8 and Rnd 9, 6 stitches apart.
Rnd 15: (1 sc, dec) x 6 (12)
Insert safety eyes between Rnd 6 and
Rnd 7.
1. Stuff the head firmly with fiberfill.
2. Fasten off and leave a long tail.
Rnd 16: dec x 6 (6)
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.rounds.map((r) => r.label)).toEqual(['Rnd 14', 'Rnd 15', 'Rnd 16']);
    expect(result.rounds[0]).toMatchObject({
      label: 'Rnd 14',
      instruction: '(2 sc, dec) x 6',
      stitchCount: '18',
      afterNote: 'Insert the safety eyes between Rnd 8 and Rnd 9, 6 stitches apart.',
    });
    expect(result.rounds[1]).toMatchObject({
      label: 'Rnd 15',
      instruction: '(1 sc, dec) x 6',
      stitchCount: '12',
      afterNote:
        'Insert safety eyes between Rnd 6 and Rnd 7.\n1. Stuff the head firmly with fiberfill.\n2. Fasten off and leave a long tail.',
    });
  });

  it('does not misclassify heading-like instructions as new part sections', () => {
    const text = `
BODY
Rnd 1: 6 sc in MR (6)
Color change:
With white yarn:
Rnd 2: inc x 6 (12)
STUFF FIRMLY
Rnd 3: sc around (12)
Fasten Off
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.sections).toHaveLength(1);
    expect(result.sections[0].name).toBe('Body');
    expect(result.rounds).toHaveLength(3);
    expect(result.rounds[0].afterNote).toBe('Color change: With white yarn:');
    expect(result.rounds[1].afterNote).toBe('STUFF FIRMLY');
    expect(result.rounds[2].afterNote).toBe('Fasten Off');
  });

  it('captures pre-round setup instructions as beforeNote while ignoring pattern metadata', () => {
    const text = `
COZY BEAR
Hook: 3.5 mm | Yarn: Worsted cotton
Copyright 2026 Studio

SHOES (make 2)
Start with pink yarn. Make a foundation chain of 7 ch.
Rnd 1: skip first ch, sc in next 5 ch, 3 sc in last ch, sc in next 4 ch, inc [14]
Rnd 2: inc in next st [20]
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.sections).toHaveLength(1);
    expect(result.sections[0].name).toBe('Shoes');
    expect(result.sections[0].repeatCount).toBe(2);
    expect(result.rounds[0]).toMatchObject({
      label: 'Rnd 1',
      stitchCount: '14',
      beforeNote: 'Start with pink yarn. Make a foundation chain of 7 ch.',
    });
  });

  it('splits inline finishing notes after a stitch count and handles rounds without stitch counts', () => {
    const text = `
R1: 6 sc in magic ring
R2: inc in each st around
Change to blue yarn.
R3: (1 sc, inc) x 6 (18)
R4: dec x 9 (9). Fasten off, leaving a long tail for sewing.
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.rounds).toHaveLength(4);
    expect(result.rounds[1]).toMatchObject({
      label: 'R2',
      instruction: 'inc in each st around',
      afterNote: 'Change to blue yarn.',
    });
    expect(result.rounds[3]).toMatchObject({
      label: 'R4',
      instruction: 'dec x 9',
      stitchCount: '9',
      afterNote: 'Fasten off, leaving a long tail for sewing.',
    });
  });

  it('still joins genuine multi-line wrapped rounds containing mid-round color changes', () => {
    const text = `
Rnd 12: sc in next 6 st,
change to white yarn, sc in next 6 st [12]
Rnd 13: sc in all 12 st [12]
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(result.rounds).toHaveLength(2);
    expect(result.rounds[0]).toMatchObject({
      label: 'Rnd 12',
      instruction: 'sc in next 6 st, change to white yarn, sc in next 6 st',
      stitchCount: '12',
    });
    expect(result.rounds[0].afterNote).toBeUndefined();
  });

  it('detects section repeat counts from headings, pre-round lines, and finishing notes', () => {
    const text = `
SUN RAYS (make 6)
R1: 6 sc in MR (6)
R2: (1 sc, inc) x 3 (9)

LEGS x2
R1: 6 sc in MR (6)

Wings (Make two)
R1: 6 sc in MR (6)

Petals
Make 8
R1: 6 sc in MR (6)

Ears
Make 2 in beige yarn.
R1: 6 sc in MR (6)

Tail Fin
R1: 6 sc in MR (6)
Make a second one the same way.
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(
      result.sections.map((s) => ({ name: s.name, repeatCount: s.repeatCount }))
    ).toEqual([
      { name: 'Sun Rays', repeatCount: 6 },
      { name: 'Legs', repeatCount: 2 },
      { name: 'Wings', repeatCount: 2 },
      { name: 'Petals', repeatCount: 8 },
      { name: 'Ears', repeatCount: 2 },
      { name: 'Tail Fin', repeatCount: 2 },
    ]);

    // Pure count line "Make 8" is consumed cleanly without cluttering beforeNote,
    // while "Make 2 in beige yarn." is preserved as a beforeNote so yarn color isn't lost.
    expect(result.sections[3].rounds[0].beforeNote).toBeUndefined();
    expect(result.sections[4].rounds[0].beforeNote).toBe('Make 2 in beige yarn.');
    expect(result.sections[5].rounds[0].afterNote).toBe('Make a second one the same way.');
  });

  it('does not mistake stitch counts like "Make 2 sc" for a section repeat count', () => {
    const text = `
HEAD
Make 2 sc in next st if needed.
R1: 6 sc in MR (6)
    `;
    const result = parseCrochetPatternText(text, { expandRanges: true });
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0].repeatCount).toBeUndefined();
  });

  it('parses user-entered part names with repeat suffixes via parsePartNameAndRepeat', () => {
    expect(parsePartNameAndRepeat('Sun Rays (make 6)')).toEqual({
      name: 'Sun Rays',
      repeatCount: 6,
    });
    expect(parsePartNameAndRepeat('Legs x2')).toEqual({ name: 'Legs', repeatCount: 2 });
    expect(parsePartNameAndRepeat('Arms - make 2')).toEqual({ name: 'Arms', repeatCount: 2 });
    expect(parsePartNameAndRepeat('Petals 12x')).toEqual({ name: 'Petals', repeatCount: 12 });
    expect(parsePartNameAndRepeat('Head')).toEqual({ name: 'Head' });
  });

  it('parses a messy web/blog amigurumi pattern with newsletter noise, slashed/connector headings, and supplies', () => {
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
SC INC- single crochet increase (2 SC in each stitch)

Want more Free patterns?
Join the newsletter for weekly free patterns, tips, and heads up on any sales!
Email Address

Subscribe
Nose/Mouth
Round 1: SC 5 in magic circle.
Round 2: SC INC in each around. (10)
Rounds 3-4: SC in each around. (10)
Fasten off and leave a long tail to sew on to the face.

Body and Head
Round 1: In a magic circle, 6 SC.
Round 2: SC INC in each around. (12)
Rounds 3-4: SC in each around. (12)
Begin stuffing here.
Round 5: INV DEC around. (6)
Fasten off and carefully sew the remaining hole closed.

Stuff the first half of the leg only.
Leg
With ivory:
Round 1: 6 SC in a magic ring
Round 2: SC INC in each around. (12)
Change to body color.
Round 3: SC in each around. (12)

Stuff the first half of the arm only.
Arm
With ivory:
Round 1: 6 SC in a magic ring
Round 2: SC INC in each around. (12)

Horns (make two)
Round 1: In a magic circle, 6 SC.
Round 2-3: SC in each around.

Ears (make two)
Round 1: In a magic circle, 6 SC.
Round 2: SC in each around. (6)
Fasten off and sew the bottom edges together.

Attaching the Hair
I begin by cutting yarn about 5 inches long. Repeat until the area between the horns is filled.
    `;

    const result = parseCrochetPatternText(text, { expandRanges: true });

    expect(
      result.sections.map((s) => ({
        name: s.name,
        rounds: s.rounds.length,
        repeatCount: s.repeatCount,
      }))
    ).toEqual([
      { name: 'Nose/Mouth', rounds: 4, repeatCount: undefined },
      { name: 'Body and Head', rounds: 5, repeatCount: undefined },
      { name: 'Leg', rounds: 3, repeatCount: undefined },
      { name: 'Arm', rounds: 2, repeatCount: undefined },
      { name: 'Horns', rounds: 3, repeatCount: 2 },
      { name: 'Ears', rounds: 2, repeatCount: 2 },
    ]);

    // Pre-heading stuffing notes attach cleanly to Leg and Arm instead of previous parts
    expect(result.sections[1].rounds[4].afterNote).toBe(
      'Fasten off and carefully sew the remaining hole closed.'
    );
    expect(result.sections[2].rounds[0].beforeNote).toBe(
      'Stuff the first half of the leg only.\nWith ivory:'
    );
    expect(result.sections[3].rounds[0].beforeNote).toBe(
      'Stuff the first half of the arm only.\nWith ivory:'
    );

    // Prose-only "Attaching the Hair" does not pollute Ears' final round note
    expect(result.sections[5].rounds[1].afterNote).toBe(
      'Fasten off and sew the bottom edges together.'
    );

    // Supplies extracted from "You will need:"
    expect(result.supplies).toBeDefined();
    expect(result.supplies?.hooks).toEqual([{ size: '4.0 mm (G-6)' }]);
    expect(result.supplies?.yarns).toEqual([
      { name: 'Red Heart Hygge (Approx 180g)', color: 'Rust' },
      {
        name: 'I Love this Yarn from Hobby Lobby (Approx 50g)',
        weight: '4 — Medium (Worsted)',
        color: 'Ivory',
      },
    ]);
    expect(result.supplies?.notions).toEqual([
      'Tapestry Needle (I recommend a large one for the bulky yarn.)',
      'Polyfil',
      '12mm safety eyes',
      'Stitch marker',
    ]);
  });

  it('parses dishrag pattern with materials & gauge, abbreviations, foundation chain, row repeat cycle, and border finishing steps', () => {
    const text = `
Materials & Gauge
Yarn: [Caron All Day Cotton](https://www.amazon.com/dp/B0D98MCFGH?ref=ppx_yo2ov_dt_b_fed_asin_title&th=1#) (#4 Worsted, 100% mercerized cotton; about 50–65 yards per square dishrag)
Hook: 4.5 mm or 5.0 mm crochet hook (use 4.0 mm if you want a firmer, denser scrub)
Target Size: Roughly 8" x 8" (adjust starting chain count in multiples of 2 to change width)
Stitch Abbreviations (US Terms)
ch: chain
sc: single crochet
dc: double crochet
sk: skip
Dishrag Pattern (Textured Ridge Stitch)
Foundation: Chain 28 (or any even number).
Row 1: Work 1 sc in the 2nd ch from hook. Ch 1, sk next ch, 1 sc in next ch. Repeat from * to * across until 1 ch remains; work 1 sc in the last ch. Turn (14 sc and 13 ch-1 spaces).
Row 2: Ch 1 (does not count as a stitch), 1 sc in first sc. Work 1 dc into the skipped stitch below the ch-1 space (or directly into the ch-1 space for a softer weave), then 1 sc in the next sc. Repeat from * to * to end. Turn.
Row 3: Ch 1, 1 sc in first sc. Ch 1, sk next stitch, 1 sc in next stitch. Repeat from * to * across, ending with 1 sc in the last stitch. Turn.
Repeat: Repeat Rows 2 and 3 until the square measures about 7.5"–8" tall (around 24–28 rows total), ending after a Row 3 repeat.
Simple Border & Finishing
Edging Round: Ch 1 and work sc evenly around all four edges, placing (sc, ch 2, sc) in each corner to keep the square flat. Join with a slip stitch to the first sc.
Optional Hanging Loop: At one corner, ch 10–12, slip stitch back into the base of the chain, and fasten off.
Weave Ends: Weave in tails securely on both sides so they hold up through machine washing and drying on low heat.
    `;

    const result = parseCrochetPatternText(text, { expandRanges: true });

    // Both main pattern and Simple Border & Finishing are preserved as sections
    expect(result.sections.map((s) => s.name)).toEqual([
      'Dishrag Pattern',
      'Simple Border & Finishing',
    ]);

    // Dishrag Pattern has Rows 1–3, clean foundation beforeNote (no abbreviations!), and auto-detected rowRepeat
    const body = result.sections[0];
    expect(body.rounds.map((r) => r.label)).toEqual(['Row 1', 'Row 2', 'Row 3']);
    expect(body.rounds[0].beforeNote).toBe('Foundation: Chain 28 (or any even number).');
    expect(body.rounds[2].afterNote).toBeUndefined();
    expect(body.rowRepeat).toEqual({
      startRound: 2,
      endRound: 3,
      endOnRound: 3,
      note: 'Until the square measures about 7.5"–8" tall (around 24–28 rows total), ending after a Row 3 repeat.',
    });

    // Simple Border & Finishing is preserved with all 3 named steps
    const border = result.sections[1];
    expect(border.rounds.map((r) => ({ number: r.number, label: r.label }))).toEqual([
      { number: 1, label: 'Edging Round' },
      { number: 2, label: 'Optional Hanging Loop' },
      { number: 3, label: 'Weave Ends' },
    ]);
    expect(border.rounds[0].instruction).toContain('sc evenly around all four edges');
    expect(border.rounds[1].instruction).toContain('ch 10–12');
    expect(border.rounds[2].instruction).toContain('Weave in tails securely');

    // Supplies, hooks, markdown-linked yarn, target size detail, and abbreviations extracted cleanly
    expect(result.supplies?.hooks).toEqual([
      { size: '4.5 mm (7)' },
      { size: '5.0 mm (H-8)' },
      { size: '4.0 mm (G-6)', note: 'use 4.0 mm if you want a firmer, denser scrub' },
    ]);
    expect(result.supplies?.yarns).toEqual([
      {
        name: 'Caron All Day Cotton (about 50–65 yards)',
        weight: '4 — Medium (Worsted)',
        material: 'Cotton',
        url: 'https://www.amazon.com/dp/B0D98MCFGH?ref=ppx_yo2ov_dt_b_fed_asin_title&th=1#',
      },
    ]);
    expect(result.supplies?.details).toEqual([
      'Target Size: Roughly 8" x 8" (adjust starting chain count in multiples of 2 to change width)',
    ]);
    expect(result.supplies?.abbreviations).toEqual([
      { abbr: 'ch', meaning: 'chain' },
      { abbr: 'sc', meaning: 'single crochet' },
      { abbr: 'dc', meaning: 'double crochet' },
      { abbr: 'sk', meaning: 'skip' },
    ]);
  });

  it('parses varied row/round repeat cycle directives via parseRowRepeatLine', () => {
    expect(parseRowRepeatLine('Repeat Rows 2–3 for 10 more times.')).toEqual({
      startRound: 2,
      endRound: 3,
      targetEndRound: 23,
      note: 'For 10 more times.',
    });
    expect(parseRowRepeatLine('Repeat Rounds 3 to 5 until Round 20.')).toEqual({
      startRound: 3,
      endRound: 5,
      targetEndRound: 20,
      note: 'Until Round 20.',
    });
    expect(parseRowRepeatLine('Repeat Row 2 until 15 rows total.')).toEqual({
      startRound: 2,
      endRound: 2,
      targetEndRound: 15,
      note: 'Until 15 rows total.',
    });
    expect(parseRowRepeatLine('Repeat from * to * across.')).toBeNull();
  });

  it('reports confidence and surfaces unparsed finishing/section lines for user decisions instead of silently dropping them', () => {
    const clean = parseCrochetPatternText(`
HEAD
R1: 6 sc in MR (6)
R2: inc x 6 (12)
    `);
    expect(clean.confidence).toBe('high');
    expect(clean.unparsedLines).toEqual([]);

    const ambiguous = parseCrochetPatternText(`
BODY
Row 1: sc across (10)

Border
Work sc evenly around all four edges.
Weave in ends securely.
    `);
    expect(ambiguous.confidence).toBe('review');
    expect(ambiguous.unparsedLines).toHaveLength(2);
    expect(ambiguous.unparsedLines[0]).toMatchObject({
      sectionName: 'Border',
      text: 'Work sc evenly around all four edges.',
      suggestedAction: 'step',
    });

    const applied = applyParseDecisions(ambiguous, {
      [ambiguous.unparsedLines[0].id]: 'step',
      [ambiguous.unparsedLines[1].id]: 'note',
    });
    expect(applied.sections.map((s) => s.name)).toEqual(['Body', 'Border']);
    expect(applied.sections[1].rounds).toHaveLength(1);
    expect(applied.sections[1].rounds[0]).toMatchObject({
      label: 'Step 1',
      instruction: 'Work sc evenly around all four edges.',
      afterNote: 'Weave in ends securely.',
    });
  });

  it('converts arbitrary lines deterministically via convertRawLinesToSteps for manual entry', () => {
    const steps = convertRawLinesToSteps(
      `
• sc in 2nd ch from hook and across (14)
Edging Round: sc evenly around all four edges
Weave in ends
      `,
      'Row '
    );
    expect(steps).toHaveLength(3);
    expect(steps[0]).toMatchObject({
      number: 1,
      label: 'Row 1',
      instruction: 'sc in 2nd ch from hook and across',
      stitchCount: '14',
    });
    expect(steps[1]).toMatchObject({
      number: 2,
      label: 'Edging Round',
      instruction: 'sc evenly around all four edges',
    });
    expect(steps[2]).toMatchObject({
      number: 3,
      label: 'Row 3',
      instruction: 'Weave in ends',
    });
  });
});
