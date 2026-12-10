import React, { useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { ProjectPart } from '../types';

interface CounterDockProps {
  part: ProjectPart;
  accentColor: string;
  showInstructionTicker: boolean;
  onChangeRound: (nextRound: number) => void;
  onChangeStitchCounter: (nextCount: number) => void;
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
  onChangeRound,
  onChangeStitchCounter,
}) => {
  const [editingNumber, setEditingNumber] = useState(false);
  const [draftRound, setDraftRound] = useState(String(part.currentRound));

  const currentStep =
    part.rounds.find((r) => r.number === part.currentRound) ??
    (part.currentRound >= 1 && part.currentRound <= part.rounds.length
      ? part.rounds[part.currentRound - 1]
      : undefined);

  const stepDown = () => {
    if (part.currentRound <= 1) return;
    hapticTap(8);
    onChangeRound(part.currentRound - 1);
  };

  const stepUp = () => {
    hapticTap(14);
    onChangeRound(part.currentRound + 1);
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
        </div>
      )}

      {/* Main thumb controls */}
      <div className="dock-controls">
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
              <span className="dock-round-caption">ROUND</span>
              <span className="dock-round-value">
                {part.currentRound}
                {part.rounds.length > 0 && (
                  <small className="dock-round-total">/{part.rounds.length}</small>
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

        <button
          type="button"
          className="dock-btn-plus"
          aria-label="Next round"
          onClick={stepUp}
        >
          <Plus size={22} strokeWidth={2.6} />
          <span>Next Round</span>
        </button>
      </div>
    </div>
  );
};
