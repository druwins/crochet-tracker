import React, { useEffect, useState } from 'react';
import { Archive, Award, CheckCircle2, RotateCcw } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  getProjectTimesMade,
  hasAnyProjectProgress,
  type CompleteProjectRunOptions,
  type CrochetProject,
} from '../types';

interface FinishProjectModalProps {
  open: boolean;
  project: CrochetProject;
  onClose: () => void;
  onConfirm: (options: CompleteProjectRunOptions) => void;
}

export const FinishProjectModal: React.FC<FinishProjectModalProps> = ({
  open,
  project,
  onClose,
  onConfirm,
}) => {
  const currentMade = getProjectTimesMade(project);
  const hasProgress = hasAnyProjectProgress(project);

  const [incrementTimesMade, setIncrementTimesMade] = useState(true);
  const [clearProgress, setClearProgress] = useState(true);
  const [markInactive, setMarkInactive] = useState(true);

  useEffect(() => {
    if (open) {
      setIncrementTimesMade(true);
      setClearProgress(hasProgress);
      setMarkInactive(true);
    }
  }, [open, hasProgress]);

  const nextMade = incrementTimesMade ? currentMade + 1 : currentMade;
  const nothingSelected = !incrementTimesMade && !clearProgress && !markInactive;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm({
      incrementTimesMade,
      clearProgress,
      markInactive,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      title="Finish Project"
      subtitle={project.name}
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="finish-project-summary">
          <div className="finish-made-badge">
            <Award size={18} aria-hidden="true" />
            <span>
              Made <strong>{currentMade}</strong> {currentMade === 1 ? 'time' : 'times'}
              {incrementTimesMade && (
                <>
                  {' → '}
                  <strong>{nextMade}</strong>
                </>
              )}
            </span>
          </div>
          <p className="muted-note">
            Your pattern rounds, row loops, hooks, yarns, notes, and abbreviations stay saved so
            you can restart this project anytime.
          </p>
        </div>

        <div className="finish-options-list">
          <label className="finish-option-card">
            <input
              type="checkbox"
              checked={incrementTimesMade}
              onChange={(e) => setIncrementTimesMade(e.target.checked)}
            />
            <span className="finish-option-body">
              <strong className="finish-option-title">
                <CheckCircle2 size={14} aria-hidden="true" />
                Count as made (+1)
              </strong>
              <span className="finish-option-desc">
                Log this completed project (total will be {nextMade}×).
              </span>
            </span>
          </label>

          <label className="finish-option-card">
            <input
              type="checkbox"
              checked={clearProgress}
              onChange={(e) => setClearProgress(e.target.checked)}
            />
            <span className="finish-option-body">
              <strong className="finish-option-title">
                <RotateCcw size={14} aria-hidden="true" />
                Clear current progress
              </strong>
              <span className="finish-option-desc">
                Reset all parts back to Row/Round 1 and 0 stitches for the next time you make it.
              </span>
            </span>
          </label>

          <label className="finish-option-card">
            <input
              type="checkbox"
              checked={markInactive}
              onChange={(e) => setMarkInactive(e.target.checked)}
            />
            <span className="finish-option-body">
              <strong className="finish-option-title">
                <Archive size={14} aria-hidden="true" />
                Mark as Inactive
              </strong>
              <span className="finish-option-desc">
                Hide from Active Projects on the home screen (available anytime under Inactive or All).
              </span>
            </span>
          </label>
        </div>

        <div className="dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={nothingSelected}>
            <CheckCircle2 size={16} />
            <span>
              {markInactive
                ? 'Finish & Mark Inactive'
                : clearProgress
                  ? 'Log Made & Reset'
                  : 'Log Made'}
            </span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
