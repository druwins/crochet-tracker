import React, { useState } from 'react';
import { Check, ChevronRight, Clock, Minus, Plus, Repeat2, RotateCcw } from 'lucide-react';
import {
  formatRowRepeatRange,
  getPartActivePieceNumber,
  getPartCompletedRepeats,
  getPartEffectiveTotalRounds,
  getPartRepeatCount,
  getRoundStepUnit,
  isPartCompleted,
  isPartInOpenRepeatZone,
  isPartOnLastRound,
  isValidRowRepeatRule,
  resolvePartRoundStep,
  type ProjectPart,
} from '../types';
import { useRoundStartedInfo } from '../lib/roundTime';

interface CounterDockProps {
  part: ProjectPart;
  accentColor: string;
  showInstructionTicker: boolean;
  nextPartName?: string;
  onChangeRound: (nextRound: number) => void;
  onChangeStitchCounter: (nextCount: number) => void;
  onCompletePiece?: () => void;
  onFinishAndNext?: () => void;
  onFinishAndRestart?: () => void;
}

function hapticTap(ms = 12) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
  }
}

export const CounterDock: React.FC<CounterDockProps> = ({
  part,
  accentColor,
  showInstructionTicker,
  nextPartName,
  onChangeRound,
  onChangeStitchCounter,
  onCompletePiece,
  onFinishAndNext,
  onFinishAndRestart,
}) => {
  const [editingNumber, setEditingNumber] = useState(false);
  const [draftRound, setDraftRound] = useState(String(part.currentRound));
  const [burstState, setBurstState] = useState<{ key: number; target: 'primary' | 'secondary' }>({
    key: 0,
    target: 'primary',
  });

  const repeatCount = getPartRepeatCount(part);
  const completedRepeats = getPartCompletedRepeats(part);
  const activePiece = getPartActivePieceNumber(part);
  const partDone = isPartCompleted(part);
  const roundStartedInfo = useRoundStartedInfo(
    showInstructionTicker ? part.roundStartedAt : undefined
  );

  const currentStep = resolvePartRoundStep(part, part.currentRound);
  const validRowRepeat = isValidRowRepeatRule(part.rowRepeat, part.rounds)
    ? part.rowRepeat
    : undefined;
  const effectiveTotal = getPartEffectiveTotalRounds(part);
  const stepUnit = getRoundStepUnit(currentStep?.label ?? part.rounds[0]?.label);
  const stepUnitCap = stepUnit === 'row' ? 'Row' : 'Round';

  const isOnLastListedRound = isPartOnLastRound(part);
  const inOpenRepeatZone = isPartInOpenRepeatZone(part);
  const hasMoreRepeatsInPart = repeatCount > 1 && completedRepeats < repeatCount - 1;
  const showFinishSplit =
    isOnLastListedRound && Boolean(onFinishAndNext) && Boolean(onFinishAndRestart);
  const showOpenRepeatSplit =
    !showFinishSplit && inOpenRepeatZone && Boolean(onFinishAndNext);

  const triggerBurst = (target: 'primary' | 'secondary' = 'primary') => {
    setBurstState((prev) => ({ key: prev.key + 1, target }));
  };

  const stepDown = () => {
    if (part.currentRound <= 1) return;
    hapticTap(8);
    onChangeRound(part.currentRound - 1);
  };

  const stepUp = () => {
    hapticTap(14);
    triggerBurst('primary');
    onChangeRound(part.currentRound + 1);
  };

  const handleFinishNext = (target: 'primary' | 'secondary' = 'primary') => {
    hapticTap(16);
    triggerBurst(target);
    onFinishAndNext?.();
  };

  const handleFinishRestart = (target: 'primary' | 'secondary' = 'secondary') => {
    hapticTap(16);
    triggerBurst(target);
    onFinishAndRestart?.();
  };

  const commitManualRound = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(draftRound, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      onChangeRound(parsed);
    }
    setEditingNumber(false);
  };

  return (
    <div
      className="counter-dock"
      style={{ '--project-accent': accentColor } as React.CSSProperties}
    >
      {/* Compact current-round ticker when viewing the full PDF/EPUB pattern */}
      {showInstructionTicker && (
        <div className="dock-ticker">
          <span className="dock-ticker-part">{part.name}</span>
          {repeatCount > 1 && (
            <span
              className={`dock-repeat-pill ${partDone ? 'is-done' : ''}`}
              title={`${completedRepeats} of ${repeatCount} pieces completed`}
            >
              <Repeat2 size={11} aria-hidden="true" />
              {partDone ? `${repeatCount}/${repeatCount}` : `#${activePiece}/${repeatCount}`}
            </span>
          )}
          {currentStep ? (
            <>
              <span className="dock-ticker-label">{currentStep.label}:</span>
              <span className="dock-ticker-text">{currentStep.instruction}</span>
              {(currentStep.beforeNote || currentStep.afterNote) && (
                <span
                  className="dock-note-pill"
                  title={[currentStep.beforeNote, currentStep.afterNote].filter(Boolean).join('\n')}
                >
                  Note
                </span>
              )}
              {currentStep.stitchCount && (
                <span className="stitch-pill">{currentStep.stitchCount}</span>
              )}
            </>
          ) : (
            <span className="dock-ticker-text muted">
              Round {part.currentRound}
              {part.rounds.length > 0 ? ` of ${part.rounds.length}` : ''}
            </span>
          )}
          {roundStartedInfo && (
            <time
              dateTime={roundStartedInfo.iso}
              className={`dock-started-pill ${roundStartedInfo.isFresh ? 'is-fresh' : ''}`}
              title={roundStartedInfo.exactTitle}
              aria-live="off"
            >
              <Clock size={11} aria-hidden="true" />
              <span>{roundStartedInfo.shortLabel}</span>
            </time>
          )}
          {repeatCount > 1 && !partDone && onCompletePiece && (
            <button
              type="button"
              className="dock-piece-done-btn"
              title={`Finish piece #${activePiece} and reset to first round`}
              onClick={() => {
                hapticTap(14);
                onCompletePiece();
              }}
            >
              <Check size={12} strokeWidth={3} />
              <span>#{activePiece}</span>
            </button>
          )}
        </div>
      )}

      {/* Main thumb controls */}
      <div className={`dock-controls ${showFinishSplit || showOpenRepeatSplit ? 'has-finish-split' : ''}`}>
        <button
          type="button"
          className="dock-btn-minus"
          aria-label="Previous round"
          disabled={part.currentRound <= 1}
          onClick={stepDown}
        >
          <Minus size={22} />
        </button>

        <div className="dock-center">
          {editingNumber ? (
            <form onSubmit={commitManualRound} className="dock-round-form">
              <input
                type="number"
                min={1}
                className="dock-round-input"
                value={draftRound}
                onChange={(e) => setDraftRound(e.target.value)}
                onBlur={commitManualRound}
                autoFocus
              />
            </form>
          ) : (
            <button
              type="button"
              className="dock-round-readout"
              onClick={() => {
                setDraftRound(String(part.currentRound));
                setEditingNumber(true);
              }}
              title="Tap to jump to a specific round"
            >
              <span className="dock-round-caption">
                {repeatCount > 1
                  ? partDone
                    ? `DONE ${repeatCount}/${repeatCount} · ${stepUnit === 'row' ? 'ROW' : 'RND'}`
                    : `PIECE ${activePiece}/${repeatCount} · ${stepUnit === 'row' ? 'ROW' : 'RND'}`
                  : validRowRepeat
                    ? `↻ ${formatRowRepeatRange(validRowRepeat, stepUnit).toUpperCase()}`
                    : stepUnit === 'row'
                      ? 'ROW'
                      : 'ROUND'}
              </span>
              <span className="dock-round-value">
                {part.currentRound}
                {effectiveTotal !== null && effectiveTotal > 0 && (
                  <small className="dock-round-total">/{effectiveTotal}</small>
                )}
              </span>
            </button>
          )}

          {/* Optional subtle stitch / repeat mini-counter */}
          <div className="stitch-mini-counter" title="Stitch / repeat counter within this round">
            <button
              type="button"
              className="mini-tap-btn"
              onClick={() => {
                hapticTap(6);
                onChangeStitchCounter(part.stitchCounter + 1);
              }}
            >
              St: <strong>{part.stitchCounter}</strong>
            </button>
            {part.stitchCounter > 0 && (
              <button
                type="button"
                className="mini-reset-btn"
                aria-label="Reset stitch counter"
                onClick={() => onChangeStitchCounter(0)}
              >
                <RotateCcw size={11} />
              </button>
            )}
          </div>
        </div>

        {showFinishSplit ? (
          <div className="dock-finish-split">
            {hasMoreRepeatsInPart ? (
              <>
                <button
                  type="button"
                  className="dock-btn-plus is-piece-finish"
                  aria-label={`Finish piece ${activePiece} and restart for piece ${activePiece + 1}`}
                  title={`Finish #${activePiece} and restart at first round for #${activePiece + 1}`}
                  onClick={() => handleFinishRestart('primary')}
                >
                  {burstState.key > 0 && burstState.target === 'primary' && (
                    <>
                      <span key={`dock-ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                      <span key={`dock-stars-${burstState.key}`} className="round-starburst is-compact" aria-hidden="true">
                        <span className="starburst-ray" style={{ '--ray-angle': '0deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '45deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '90deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '135deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '180deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '225deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '270deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '315deg' } as React.CSSProperties} />
                      </span>
                    </>
                  )}
                  <RotateCcw size={17} strokeWidth={2.5} />
                  <span>Finish &amp; Restart</span>
                </button>
                {nextPartName && (
                  <button
                    type="button"
                    className="dock-finish-alt-btn"
                    aria-label={`Finish piece ${activePiece} and switch to ${nextPartName}`}
                    title={`Finish #${activePiece} & switch to ${nextPartName}`}
                    onClick={() => handleFinishNext('secondary')}
                  >
                    {burstState.key > 0 && burstState.target === 'secondary' && (
                      <>
                        <span key={`dock-ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                        <span key={`dock-stars-${burstState.key}`} className="round-starburst is-compact" aria-hidden="true">
                          <span className="starburst-ray" style={{ '--ray-angle': '0deg' } as React.CSSProperties} />
                          <span className="starburst-ray" style={{ '--ray-angle': '45deg' } as React.CSSProperties} />
                          <span className="starburst-ray" style={{ '--ray-angle': '90deg' } as React.CSSProperties} />
                          <span className="starburst-ray" style={{ '--ray-angle': '135deg' } as React.CSSProperties} />
                          <span className="starburst-ray" style={{ '--ray-angle': '180deg' } as React.CSSProperties} />
                          <span className="starburst-ray" style={{ '--ray-angle': '225deg' } as React.CSSProperties} />
                          <span className="starburst-ray" style={{ '--ray-angle': '270deg' } as React.CSSProperties} />
                          <span className="starburst-ray" style={{ '--ray-angle': '315deg' } as React.CSSProperties} />
                        </span>
                      </>
                    )}
                    <ChevronRight size={17} strokeWidth={2.6} />
                    <span>Next</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="dock-btn-plus is-piece-finish"
                  aria-label={
                    nextPartName
                      ? partDone
                        ? `Move to ${nextPartName}`
                        : `Finish ${part.name} and move to ${nextPartName}`
                      : `Finish ${part.name}`
                  }
                  title={
                    nextPartName
                      ? `${partDone ? 'Switch to' : 'Finish and move to'} ${nextPartName}`
                      : `Finish ${part.name}`
                  }
                  onClick={() => handleFinishNext('primary')}
                >
                  {burstState.key > 0 && burstState.target === 'primary' && (
                    <>
                      <span key={`dock-ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                      <span key={`dock-stars-${burstState.key}`} className="round-starburst is-compact" aria-hidden="true">
                        <span className="starburst-ray" style={{ '--ray-angle': '0deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '45deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '90deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '135deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '180deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '225deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '270deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '315deg' } as React.CSSProperties} />
                      </span>
                    </>
                  )}
                  <Check size={18} strokeWidth={2.8} />
                  <span>
                    {partDone
                      ? nextPartName
                        ? 'Next Part'
                        : 'Finished'
                      : nextPartName
                        ? 'Finish & Next'
                        : 'Finish'}
                  </span>
                </button>
                <button
                  type="button"
                  className="dock-finish-alt-btn"
                  aria-label={`Finish ${part.name} and restart at first round`}
                  title={`Finish & restart ${part.name} from the first round`}
                  onClick={() => handleFinishRestart('secondary')}
                >
                  {burstState.key > 0 && burstState.target === 'secondary' && (
                    <>
                      <span key={`dock-ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                      <span key={`dock-stars-${burstState.key}`} className="round-starburst is-compact" aria-hidden="true">
                        <span className="starburst-ray" style={{ '--ray-angle': '0deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '45deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '90deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '135deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '180deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '225deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '270deg' } as React.CSSProperties} />
                        <span className="starburst-ray" style={{ '--ray-angle': '315deg' } as React.CSSProperties} />
                      </span>
                    </>
                  )}
                  <RotateCcw size={16} strokeWidth={2.3} />
                  <span>Restart</span>
                </button>
              </>
            )}
          </div>
        ) : showOpenRepeatSplit ? (
          <div className="dock-finish-split">
            <button
              type="button"
              className="dock-btn-plus"
              aria-label={`Next ${stepUnit}`}
              onClick={stepUp}
            >
              {burstState.key > 0 && burstState.target === 'primary' && (
                <>
                  <span key={`dock-ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                  <span key={`dock-stars-${burstState.key}`} className="round-starburst is-compact" aria-hidden="true">
                    <span className="starburst-ray" style={{ '--ray-angle': '0deg' } as React.CSSProperties} />
                    <span className="starburst-ray" style={{ '--ray-angle': '45deg' } as React.CSSProperties} />
                    <span className="starburst-ray" style={{ '--ray-angle': '90deg' } as React.CSSProperties} />
                    <span className="starburst-ray" style={{ '--ray-angle': '135deg' } as React.CSSProperties} />
                    <span className="starburst-ray" style={{ '--ray-angle': '180deg' } as React.CSSProperties} />
                    <span className="starburst-ray" style={{ '--ray-angle': '225deg' } as React.CSSProperties} />
                    <span className="starburst-ray" style={{ '--ray-angle': '270deg' } as React.CSSProperties} />
                    <span className="starburst-ray" style={{ '--ray-angle': '315deg' } as React.CSSProperties} />
                  </span>
                </>
              )}
              <Plus size={20} strokeWidth={2.6} />
              <span>Next {stepUnitCap}</span>
            </button>
            <button
              type="button"
              className={`dock-finish-alt-btn ${currentStep?.matchesEndOnRound ? 'is-recommended' : ''}`}
              aria-label={
                nextPartName
                  ? `Finish ${part.name} and move to ${nextPartName}`
                  : `Finish ${part.name}`
              }
              title={
                nextPartName
                  ? `Done repeating — move to ${nextPartName}`
                  : `Mark ${part.name} complete`
              }
              onClick={() => handleFinishNext('secondary')}
            >
              <Check size={16} strokeWidth={2.6} />
              <span>{nextPartName ? 'Done →' : 'Done'}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="dock-btn-plus"
            aria-label={`Next ${stepUnit}`}
            onClick={stepUp}
          >
            {burstState.key > 0 && burstState.target === 'primary' && (
              <>
                <span key={`dock-ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                <span key={`dock-stars-${burstState.key}`} className="round-starburst is-compact" aria-hidden="true">
                  <span className="starburst-ray" style={{ '--ray-angle': '0deg' } as React.CSSProperties} />
                  <span className="starburst-ray" style={{ '--ray-angle': '45deg' } as React.CSSProperties} />
                  <span className="starburst-ray" style={{ '--ray-angle': '90deg' } as React.CSSProperties} />
                  <span className="starburst-ray" style={{ '--ray-angle': '135deg' } as React.CSSProperties} />
                  <span className="starburst-ray" style={{ '--ray-angle': '180deg' } as React.CSSProperties} />
                  <span className="starburst-ray" style={{ '--ray-angle': '225deg' } as React.CSSProperties} />
                  <span className="starburst-ray" style={{ '--ray-angle': '270deg' } as React.CSSProperties} />
                  <span className="starburst-ray" style={{ '--ray-angle': '315deg' } as React.CSSProperties} />
                </span>
              </>
            )}
            <Plus size={22} strokeWidth={2.6} />
            <span>Next {stepUnitCap}</span>
          </button>
        )}
      </div>
    </div>
  );
};
