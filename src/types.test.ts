import { describe, expect, it } from 'vitest';
import {
  areAllProjectPartsCompleted,
  completeCurrentPartPiece,
  completeProjectRun,
  findNextIncompletePart,
  finishAndRestartPartPiece,
  formatRowRepeatRange,
  formatSuppliesSummary,
  getPartActivePieceNumber,
  getPartCompletedRepeats,
  getPartEffectiveTotalRounds,
  getPartOverallProgressPct,
  getPartRepeatCount,
  getProjectHooks,
  getProjectTimesMade,
  getProjectYarns,
  getRoundStepUnit,
  hasAnyProjectProgress,
  isPartCompleted,
  isPartInOpenRepeatZone,
  isPartOnLastRound,
  isProjectInactive,
  parseFoundationChainInfo,
  parseStitchCountDisplay,
  resetProjectProgress,
  resolvePartRoundStep,
  restartProjectRun,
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

describe('row repeat cycle and foundation chain helpers', () => {
  const rowPart: ProjectPart = {
    id: 'dishrag',
    name: 'Dishrag',
    currentRound: 1,
    stitchCounter: 0,
    completed: false,
    rounds: [
      { id: 'r1', number: 1, label: 'Row 1', instruction: 'sc across', stitchCount: '27' },
      { id: 'r2', number: 2, label: 'Row 2', instruction: 'dc & sc ridge', stitchCount: '27' },
      { id: 'r3', number: 3, label: 'Row 3', instruction: 'ch 1, sk 1, sc', stitchCount: '27' },
    ],
    rowRepeat: {
      startRound: 2,
      endRound: 3,
      endOnRound: 3,
      note: 'Until 8" tall',
    },
  };

  it('resolves virtual repeated rows cyclically for open-ended row repeats', () => {
    expect(getPartEffectiveTotalRounds(rowPart)).toBeNull();
    expect(isPartOnLastRound({ ...rowPart, currentRound: 3 })).toBe(false);
    expect(isPartInOpenRepeatZone({ ...rowPart, currentRound: 2 })).toBe(false);
    expect(isPartInOpenRepeatZone({ ...rowPart, currentRound: 3 })).toBe(true);
    expect(formatRowRepeatRange({ startRound: 2, endRound: 3 }, 'row')).toBe('Rows 2–3');

    const row4 = resolvePartRoundStep(rowPart, 4);
    expect(row4).toMatchObject({
      number: 4,
      label: 'Row 4',
      instruction: 'dc & sc ridge',
      isRepeatVirtual: true,
      repeatSourceLabel: 'Row 2',
      repeatSourceNumber: 2,
      repeatCycle: 2,
      matchesEndOnRound: false,
    });

    const row5 = resolvePartRoundStep(rowPart, 5);
    expect(row5).toMatchObject({
      number: 5,
      label: 'Row 5',
      instruction: 'ch 1, sk 1, sc',
      isRepeatVirtual: true,
      repeatSourceLabel: 'Row 3',
      repeatSourceNumber: 3,
      repeatCycle: 2,
      matchesEndOnRound: true,
    });
  });

  it('respects targetEndRound for bounded row repeat cycles', () => {
    const bounded: ProjectPart = {
      ...rowPart,
      currentRound: 7,
      rowRepeat: { startRound: 2, endRound: 3, targetEndRound: 7 },
    };

    expect(getPartEffectiveTotalRounds(bounded)).toBe(7);
    expect(isPartOnLastRound(bounded)).toBe(true);
    expect(isPartInOpenRepeatZone(bounded)).toBe(false);
    expect(resolvePartRoundStep(bounded, 7)?.repeatSourceLabel).toBe('Row 3');
    expect(resolvePartRoundStep(bounded, 8)).toBeUndefined();
    expect(getPartOverallProgressPct({ ...bounded, currentRound: 4 })).toBe(57);
  });

  it('detects foundation chain notes and extracts chain counts cleanly', () => {
    expect(parseFoundationChainInfo('Foundation: Chain 28 (or any even number).')).toEqual({
      isFoundation: true,
      chainCount: '28 ch',
      displayText: 'Chain 28 (or any even number).',
    });

    expect(
      parseFoundationChainInfo('Start with pink yarn. Make a foundation chain of 7 ch.')
    ).toEqual({
      isFoundation: true,
      chainCount: '7 ch',
      displayText: 'Start with pink yarn. Make a foundation chain of 7 ch.',
    });

    expect(parseFoundationChainInfo('Fsc 20')).toEqual({
      isFoundation: true,
      chainCount: '20 fsc',
      displayText: 'Fsc 20',
    });

    expect(parseFoundationChainInfo('With ivory:')).toBeNull();
    expect(parseFoundationChainInfo('Stuff firmly before closing.')).toBeNull();
  });
});

describe('project completion, timesMade, and inactive lifecycle helpers', () => {
  it('completes a project run by incrementing timesMade, clearing progress, and marking inactive', () => {
    const project = makeBaseProject({
      activePartId: 'p2',
      parts: [
        makePart({
          id: 'p1',
          name: 'Body',
          currentRound: 4,
          stitchCounter: 12,
          completed: true,
        }),
        makePart({
          id: 'p2',
          name: 'Arms',
          currentRound: 3,
          stitchCounter: 5,
          repeatCount: 2,
          completedRepeats: 2,
          completed: true,
        }),
      ],
    });

    expect(getProjectTimesMade(project)).toBe(0);
    expect(isProjectInactive(project)).toBe(false);
    expect(areAllProjectPartsCompleted(project)).toBe(true);
    expect(hasAnyProjectProgress(project)).toBe(true);

    const finished = completeProjectRun(project, {
      incrementTimesMade: true,
      clearProgress: true,
      markInactive: true,
    });

    expect(getProjectTimesMade(finished)).toBe(1);
    expect(isProjectInactive(finished)).toBe(true);
    expect(typeof finished.lastMadeAt).toBe('number');
    expect(finished.activePartId).toBe('p1');
    expect(hasAnyProjectProgress(finished)).toBe(false);
    expect(finished.parts[0]).toMatchObject({
      currentRound: 1,
      stitchCounter: 0,
      completed: false,
    });
    expect(finished.parts[1]).toMatchObject({
      currentRound: 1,
      stitchCounter: 0,
      completed: false,
      repeatCount: 2,
      completedRepeats: 0,
    });

    // Restarting brings it back to Active while preserving timesMade & rounds
    const restarted = restartProjectRun(finished);
    expect(isProjectInactive(restarted)).toBe(false);
    expect(getProjectTimesMade(restarted)).toBe(1);
    expect(restarted.parts[0].rounds).toHaveLength(4);
  });

  it('restarts an inactive completed project with cleared progress while keeping in-progress state if paused mid-way', () => {
    const pausedMidway = makeBaseProject({
      inactive: true,
      timesMade: 2,
      activePartId: 'p1',
      parts: [makePart({ id: 'p1', currentRound: 3, stitchCounter: 4, completed: false })],
    });

    const resumed = restartProjectRun(pausedMidway);
    expect(isProjectInactive(resumed)).toBe(false);
    expect(resumed.parts[0].currentRound).toBe(3);
    expect(resumed.parts[0].stitchCounter).toBe(4);

    const resetExplicit = resetProjectProgress(resumed);
    expect(resetExplicit.parts[0].currentRound).toBe(1);
    expect(resetExplicit.parts[0].stitchCounter).toBe(0);
    expect(getProjectTimesMade(resetExplicit)).toBe(2);
  });
});
