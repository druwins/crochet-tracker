import { describe, expect, it } from 'vitest';
import {
  completeCurrentPartPiece,
  findNextIncompletePart,
  finishAndRestartPartPiece,
  formatSuppliesSummary,
  getPartActivePieceNumber,
  getPartCompletedRepeats,
  getPartOverallProgressPct,
  getPartRepeatCount,
  getProjectHooks,
  getProjectYarns,
  getRoundStepUnit,
  isPartCompleted,
  parseStitchCountDisplay,
  setPartCompletedRepeats,
  togglePartCompleted,
  updatePartRepeatCount,
  type CrochetProject,
  type ProjectPart,
} from './types';

function makePart(overrides: Partial<ProjectPart> = {}): ProjectPart {
  return {
    id: 'part1',
    name: 'Sun Rays',
    currentRound: 1,
    stitchCounter: 0,
    rounds: [
      { id: 'r1', number: 1, label: 'R1', instruction: '6 sc in MR' },
      { id: 'r2', number: 2, label: 'R2', instruction: 'inc x 6' },
      { id: 'r3', number: 3, label: 'R3', instruction: 'sc around' },
      { id: 'r4', number: 4, label: 'R4', instruction: 'dec x 6' },
    ],
    completed: false,
    ...overrides,
  };
}

function makeBaseProject(overrides: Partial<CrochetProject> = {}): CrochetProject {
  return {
    id: 'p1',
    name: 'Test',
    accentColor: '#c25e44',
    pattern: { kind: 'none' },
    patternPosition: {},
    parts: [],
    activePartId: 'part1',
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

describe('project hooks and yarns helpers', () => {
  it('formats multi-hook and multi-yarn summaries concisely', () => {
    const proj = makeBaseProject({
      hooks: [
        { id: 'h1', size: '3.5 mm', note: 'Body' },
        { id: 'h2', size: '2.75 mm', note: 'Details' },
      ],
      yarns: [
        { id: 'y1', color: 'Oatmeal', weight: '4 — Medium (Worsted)', material: 'Cotton' },
        { id: 'y2', color: 'Sage', weight: '3 — Light (DK)', material: 'Wool' },
        { id: 'y3', color: 'Cream', weight: '5 — Bulky', material: 'Acrylic' },
      ],
    });

    expect(formatSuppliesSummary(proj)).toBe('3.5 mm, 2.75 mm · 3 yarns (Oatmeal, Sage…)');
  });

  it('falls back cleanly to legacy single hookSize and yarnInfo fields', () => {
    const legacy = makeBaseProject({
      hookSize: '4.0 mm',
      yarnInfo: 'Cotton DK',
    });

    expect(getProjectHooks(legacy)).toEqual([{ id: 'legacy_hook', size: '4.0 mm' }]);
    expect(getProjectYarns(legacy)).toEqual([{ id: 'legacy_yarn', name: 'Cotton DK' }]);
    expect(formatSuppliesSummary(legacy)).toBe('4.0 mm · Cotton DK');
  });
});

describe('project part repeat tracking helpers', () => {
  it('defaults legacy parts cleanly to a single piece', () => {
    const part = makePart();
    expect(getPartRepeatCount(part)).toBe(1);
    expect(getPartCompletedRepeats(part)).toBe(0);
    expect(getPartActivePieceNumber(part)).toBe(1);
    expect(isPartCompleted(part)).toBe(false);

    const donePart = makePart({ completed: true });
    expect(getPartCompletedRepeats(donePart)).toBe(1);
    expect(isPartCompleted(donePart)).toBe(true);
  });

  it('completes pieces one by one, resetting round & stitch counter until the final piece', () => {
    const start = makePart({
      repeatCount: 6,
      completedRepeats: 0,
      currentRound: 4,
      stitchCounter: 9,
    });

    const first = completeCurrentPartPiece(start);
    expect(first.finishedAll).toBe(false);
    expect(first.completedCount).toBe(1);
    expect(first.totalCount).toBe(6);
    expect(first.updated.completedRepeats).toBe(1);
    expect(first.updated.completed).toBe(false);
    expect(first.updated.currentRound).toBe(1);
    expect(first.updated.stitchCounter).toBe(0);
    expect(typeof first.updated.roundStartedAt).toBe('number');
    expect(getPartActivePieceNumber(first.updated)).toBe(2);

    const onLastPiece = { ...first.updated, completedRepeats: 5, currentRound: 4 };
    const finalRes = completeCurrentPartPiece(onLastPiece);
    expect(finalRes.finishedAll).toBe(true);
    expect(finalRes.completedCount).toBe(6);
    expect(finalRes.updated.completedRepeats).toBe(6);
    expect(finalRes.updated.completed).toBe(true);
    expect(finalRes.updated.currentRound).toBe(4);
    expect(isPartCompleted(finalRes.updated)).toBe(true);
  });

  it('keeps completed in sync when updating repeatCount or toggling completion', () => {
    const part = makePart({ repeatCount: 6, completedRepeats: 4, completed: false });

    // Lowering target to 4 marks it done
    const lowered = updatePartRepeatCount(part, 4);
    expect(lowered.repeatCount).toBe(4);
    expect(lowered.completedRepeats).toBe(4);
    expect(lowered.completed).toBe(true);

    // Raising target back to 6 reopens it cleanly
    const raised = updatePartRepeatCount(lowered, 6);
    expect(raised.repeatCount).toBe(6);
    expect(raised.completedRepeats).toBe(4);
    expect(raised.completed).toBe(false);

    // Setting back to 1 clears repeat fields while preserving completed state
    const single = updatePartRepeatCount(raised, 1);
    expect(single.repeatCount).toBeUndefined();
    expect(single.completedRepeats).toBeUndefined();
    expect(single.completed).toBe(true);

    // Toggling completion on a completed repeated part safely steps back by 1 piece
    const allDone = setPartCompletedRepeats(raised, 6);
    expect(allDone.completed).toBe(true);
    const undoneOne = togglePartCompleted(allDone);
    expect(undoneOne.completedRepeats).toBe(5);
    expect(undoneOne.completed).toBe(false);
  });

  it('calculates overall progress percentage across repeats and rounds', () => {
    const midway = makePart({ repeatCount: 2, completedRepeats: 1, currentRound: 2 });
    // 1*4 + 2 = 6 out of 8 total round steps = 75%
    expect(getPartOverallProgressPct(midway)).toBe(75);

    const freeCount = makePart({
      rounds: [],
      repeatCount: 6,
      completedRepeats: 3,
      currentRound: 5,
    });
    expect(getPartOverallProgressPct(freeCount)).toBe(50);
  });

  it('finishAndRestartPartPiece credits finished piece and resets to first round', () => {
    // Single-piece part -> becomes 1/2 done, reset to R1 for #2
    const single = makePart({ currentRound: 4, stitchCounter: 9, completed: false });
    const res1 = finishAndRestartPartPiece(single);
    expect(res1.completedCount).toBe(1);
    expect(res1.totalCount).toBe(2);
    expect(res1.updated.repeatCount).toBe(2);
    expect(res1.updated.completedRepeats).toBe(1);
    expect(res1.updated.completed).toBe(false);
    expect(res1.updated.currentRound).toBe(1);
    expect(res1.updated.stitchCounter).toBe(0);
    expect(typeof res1.updated.roundStartedAt).toBe('number');

    // Multi-piece part on piece #1 of 3 -> 1/3 done, reset to R1 for #2
    const multiMid = makePart({ repeatCount: 3, completedRepeats: 0, currentRound: 4 });
    const res2 = finishAndRestartPartPiece(multiMid);
    expect(res2.completedCount).toBe(1);
    expect(res2.totalCount).toBe(3);
    expect(res2.updated.currentRound).toBe(1);

    // Multi-piece part on final piece #2 of 2 -> expands to 2/3 done, reset to R1 for #3
    const multiLast = makePart({ repeatCount: 2, completedRepeats: 1, currentRound: 4 });
    const res3 = finishAndRestartPartPiece(multiLast);
    expect(res3.completedCount).toBe(2);
    expect(res3.totalCount).toBe(3);
    expect(res3.updated.completed).toBe(false);
    expect(res3.updated.currentRound).toBe(1);

    // Already completed single-piece part -> keeps 1 done, adds #2 at R1
    const alreadyDone = makePart({ currentRound: 4, completed: true });
    const res4 = finishAndRestartPartPiece(alreadyDone);
    expect(res4.completedCount).toBe(1);
    expect(res4.totalCount).toBe(2);
    expect(res4.updated.completed).toBe(false);
    expect(res4.updated.currentRound).toBe(1);
  });

  it('findNextIncompletePart finds next unfinished part wrapping around', () => {
    const p1 = makePart({ id: 'p1', name: 'Head', completed: false });
    const p2 = makePart({ id: 'p2', name: 'Body', completed: true });
    const p3 = makePart({ id: 'p3', name: 'Ears', completed: false });

    expect(findNextIncompletePart([p1, p2, p3], 'p1')?.id).toBe('p3');
    expect(findNextIncompletePart([p1, p2, p3], 'p3')?.id).toBe('p1');
    expect(findNextIncompletePart([p2], 'p2')).toBeNull();
    expect(
      findNextIncompletePart(
        [
          makePart({ id: 'a', completed: true }),
          makePart({ id: 'b', completed: true }),
        ],
        'a'
      )
    ).toBeNull();
  });
});

describe('stitch count display helpers', () => {
  it('parses numeric and unit stitch counts cleanly', () => {
    expect(parseStitchCountDisplay(undefined)).toBeNull();
    expect(parseStitchCountDisplay('   ')).toBeNull();
    expect(parseStitchCountDisplay('24')).toEqual({
      raw: '24',
      value: '24',
      unit: 'stitches',
      numeric: 24,
    });
    expect(parseStitchCountDisplay('1')).toEqual({
      raw: '1',
      value: '1',
      unit: 'stitch',
      numeric: 1,
    });
    expect(parseStitchCountDisplay('8 sts')).toEqual({
      raw: '8 sts',
      value: '8',
      unit: 'stitches',
      numeric: 8,
    });
    expect(parseStitchCountDisplay('1 st')).toEqual({
      raw: '1 st',
      value: '1',
      unit: 'stitch',
      numeric: 1,
    });
    expect(parseStitchCountDisplay('18 sc')).toEqual({
      raw: '18 sc',
      value: '18',
      unit: 'sc',
      numeric: 18,
    });
    expect(parseStitchCountDisplay('18-20 sts')).toEqual({
      raw: '18-20 sts',
      value: '18–20',
      unit: 'stitches',
    });
    expect(parseStitchCountDisplay('12 sc, 2 ch')).toEqual({
      raw: '12 sc, 2 ch',
      value: '12 sc, 2 ch',
      unit: null,
    });
  });

  it('distinguishes row labels from round labels', () => {
    expect(getRoundStepUnit('Row 1')).toBe('row');
    expect(getRoundStepUnit('Rows 4–6')).toBe('row');
    expect(getRoundStepUnit('Rnd 3')).toBe('round');
    expect(getRoundStepUnit('R4')).toBe('round');
    expect(getRoundStepUnit(undefined)).toBe('round');
  });
});
