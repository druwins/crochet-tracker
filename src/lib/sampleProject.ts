import { createId, type CrochetProject } from '../types';
import { parseCrochetPatternText } from './patternParser';

const SAMPLE_PATTERN_TEXT = `COZY MEADOW BEAR
Hook: 3.5 mm | Yarn: Worsted cotton (Oatmeal & Espresso)

HEAD
R1: 6 sc in magic ring (6)
R2: inc in each st around (12)
R3: (1 sc, inc) x 6 (18)
R4: (2 sc, inc) x 6 (24)
R5: (3 sc, inc) x 6 (30)
R6-10: sc in each st around (30)
R11: (3 sc, dec) x 6 (24)
R12: (2 sc, dec) x 6 (18)
R13: (1 sc, dec) x 6. Insert 8mm safety eyes between R8 and R9, stuff firmly (12)
R14: dec x 6, fasten off leaving tail (6)

BODY
R1: 6 sc in magic ring (6)
R2: inc x 6 (12)
R3: (1 sc, inc) x 6 (18)
R4: (2 sc, inc) x 6 (24)
R5-9: sc in each st around (24)
R10: (2 sc, dec) x 6 (18)
R11-12: sc in each st around, stuff firmly (18)

EARS (make 2)
R1: 6 sc in magic ring (6)
R2: (1 sc, inc) x 3 (9)
R3-4: sc in each st around, flatten and leave tail for sewing (9)

ARMS (make 2)
R1: 6 sc in magic ring (6)
R2: (1 sc, inc) x 3 (9)
R3-7: sc in each st around, lightly stuff bottom half (9)
`;

export function buildSampleProject(): CrochetProject {
  const parsed = parseCrochetPatternText(SAMPLE_PATTERN_TEXT, { expandRanges: true });
  const now = Date.now();
  const parts = parsed.sections.map((section, idx) => ({
    id: createId('part'),
    name: section.name,
    currentRound: idx === 0 ? 4 : 1,
    stitchCounter: 0,
    rounds: section.rounds,
    completed: false,
    ...(idx === 0 ? { roundStartedAt: now } : {}),
    ...(section.repeatCount && section.repeatCount > 1
      ? { repeatCount: section.repeatCount, completedRepeats: 0 }
      : {}),
  }));

  return {
    id: createId('proj'),
    name: 'Cozy Meadow Bear (Sample)',
    hooks: [
      { id: createId('hook'), size: '3.5 mm (E-4)', note: 'Head & body' },
      { id: createId('hook'), size: '2.75 mm (C-2)', note: 'Ears & muzzle' },
    ],
    yarns: [
      {
        id: createId('yarn'),
        name: 'Main body',
        weight: '4 — Medium (Worsted)',
        color: 'Oatmeal',
        material: 'Cotton',
      },
      {
        id: createId('yarn'),
        name: 'Nose & embroidery',
        weight: '4 — Medium (Worsted)',
        color: 'Espresso',
        material: 'Cotton',
      },
      {
        id: createId('yarn'),
        name: 'Scarf accent',
        weight: '3 — Light (DK)',
        color: 'Sage Green',
        material: 'Wool / Acrylic Blend',
      },
    ],
    notes: 'Safety eyes: 8mm between R8–R9, 6 sts apart.',
    accentColor: '#c25e44',
    pattern: {
      kind: 'text',
      fileName: 'cozy-meadow-bear.txt',
      textContent: SAMPLE_PATTERN_TEXT,
    },
    patternPosition: {
      scrollRatio: 0,
      markerRatio: 0.32,
      markerVisible: false,
    },
    parts,
    activePartId: parts[0]?.id ?? createId('part'),
    createdAt: now,
    updatedAt: now,
  };
}
