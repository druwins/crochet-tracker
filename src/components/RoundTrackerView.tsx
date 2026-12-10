import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  Info,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { createId, type ProjectPart, type RoundStep } from '../types';
import { findMatchingStitches } from '../data/stitchGuide';

interface RoundTrackerViewProps {
  part: ProjectPart;
  accentColor: string;
  hasPatternDoc: boolean;
  onSelectRound: (roundNumber: number) => void;
  onUpdatePart: (updated: ProjectPart) => void;
  onOpenImportModal: () => void;
  onSwitchToPattern: () => void;
  onOpenStitchGuide?: (stitchId: string) => void;
}

export const RoundTrackerView: React.FC<RoundTrackerViewProps> = ({
  part,
  accentColor,
  hasPatternDoc,
  onSelectRound,
  onUpdatePart,
  onOpenImportModal,
  onSwitchToPattern,
  onOpenStitchGuide,
}) => {
  const activeRowRef = useRef<HTMLDivElement | null>(null);
  const [editingRoundId, setEditingRoundId] = useState<string | null>(null);
  const [editInstruction, setEditInstruction] = useState('');
  const [editStitchCount, setEditStitchCount] = useState('');
  const [editBeforeNote, setEditBeforeNote] = useState('');
  const [editAfterNote, setEditAfterNote] = useState('');
  const [addingRound, setAddingRound] = useState(false);
  const [newInstruction, setNewInstruction] = useState('');
  const [newStitchCount, setNewStitchCount] = useState('');

  // Find current, previous, and next round entries (matching by number or 1-based index)
  const currentIdx = part.rounds.findIndex((r) => r.number === part.currentRound);
  const resolvedIdx =
    currentIdx >= 0
      ? currentIdx
      : part.currentRound >= 1 && part.currentRound <= part.rounds.length
        ? part.currentRound - 1
        : -1;

  const currentStep = resolvedIdx >= 0 ? part.rounds[resolvedIdx] : undefined;
  const matchedStitches = currentStep ? findMatchingStitches(currentStep.instruction) : [];
  const prevStep = resolvedIdx > 0 ? part.rounds[resolvedIdx - 1] : undefined;
  const nextStep =
    resolvedIdx >= 0 && resolvedIdx < part.rounds.length - 1
      ? part.rounds[resolvedIdx + 1]
      : undefined;

  const totalRounds = part.rounds.length;
  const progressPct =
    totalRounds > 0
      ? Math.min(100, Math.round((Math.min(part.currentRound, totalRounds) / totalRounds) * 100))
      : 0;

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [part.currentRound, part.id]);

  const startEdit = (step: RoundStep) => {
    setEditingRoundId(step.id);
    setEditInstruction(step.instruction);
    setEditStitchCount(step.stitchCount || '');
    setEditBeforeNote(step.beforeNote || '');
    setEditAfterNote(step.afterNote || '');
  };

  const saveEdit = (stepId: string) => {
    const trimmed = editInstruction.trim();
    if (!trimmed) return;
    onUpdatePart({
      ...part,
      rounds: part.rounds.map((r) =>
        r.id === stepId
          ? {
              ...r,
              instruction: trimmed,
              stitchCount: editStitchCount.trim() || undefined,
              beforeNote: editBeforeNote.trim() || undefined,
              afterNote: editAfterNote.trim() || undefined,
            }
          : r
      ),
    });
    setEditingRoundId(null);
  };

  const deleteRound = (stepId: string) => {
    const filtered = part.rounds.filter((r) => r.id !== stepId);
    onUpdatePart({ ...part, rounds: filtered });
  };

  const handleAddRound = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newInstruction.trim();
    if (!trimmed) return;
    const nextNum =
      part.rounds.length > 0
        ? Math.max(...part.rounds.map((r) => r.number)) + 1
        : Math.max(1, part.currentRound);
    const step: RoundStep = {
      id: createId('rnd'),
      number: nextNum,
      label: `R${nextNum}`,
      instruction: trimmed,
      stitchCount: newStitchCount.trim() || undefined,
    };
    onUpdatePart({
      ...part,
      rounds: [...part.rounds, step],
    });
    setNewInstruction('');
    setNewStitchCount('');
    setAddingRound(false);
  };

  return (
    <div className="rounds-view">
      {/* Current Round Spotlight Card */}
      <section
        className="spotlight-card"
        style={{ '--project-accent': accentColor } as React.CSSProperties}
      >
        <div className="spotlight-top">
          <div className="spotlight-badge-row">
            <span className="round-pill">
              {currentStep ? currentStep.label : `Round ${part.currentRound}`}
            </span>
            {totalRounds > 0 && (
              <span className="round-of-total">
                of {totalRounds} ({progressPct}%)
              </span>
            )}
            {currentStep?.stitchCount && (
              <span className="stitch-pill large">{currentStep.stitchCount}</span>
            )}
          </div>

          <button
            type="button"
            className={`done-toggle-pill ${part.completed ? 'is-done' : ''}`}
            onClick={() => onUpdatePart({ ...part, completed: !part.completed })}
          >
            <CheckCircle2 size={15} />
            <span>{part.completed ? 'Part Done' : 'Mark Done'}</span>
          </button>
        </div>

        {currentStep ? (
          <div className="spotlight-body">
            {currentStep.beforeNote && (
              <div className="spotlight-callout is-before">
                <span className="spotlight-callout-label">
                  <Info size={13} />
                  Before {currentStep.label}
                </span>
                <p className="spotlight-callout-text">{currentStep.beforeNote}</p>
              </div>
            )}
            {!currentStep.beforeNote && prevStep?.afterNote && (
              <div className="spotlight-callout is-reminder">
                <span className="spotlight-callout-label">
                  <Info size={13} />
                  Before {currentStep.label} (after {prevStep.label})
                </span>
                <p className="spotlight-callout-text">{prevStep.afterNote}</p>
              </div>
            )}
            <p className="spotlight-instruction">{currentStep.instruction}</p>
            {currentStep.note && <p className="spotlight-note">{currentStep.note}</p>}
            {currentStep.afterNote && (
              <div className="spotlight-callout is-after">
                <span className="spotlight-callout-label">
                  <Info size={13} />
                  After {currentStep.label}
                </span>
                <p className="spotlight-callout-text">{currentStep.afterNote}</p>
              </div>
            )}
            {onOpenStitchGuide && matchedStitches.length > 0 && (
              <div className="stitch-hint-row" aria-label="Stitches in this round">
                {matchedStitches.slice(0, 5).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className="stitch-hint-chip"
                    onClick={() => onOpenStitchGuide(st.id)}
                    title={`How to work ${st.name}`}
                  >
                    {st.abbreviation || st.name} ?
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="spotlight-body is-empty-step">
            <div className="big-free-round">Round {part.currentRound}</div>
            <p className="muted-note">
              {totalRounds === 0
                ? 'Free-counting mode. Paste or extract rounds from your pattern to see stitch instructions right here.'
                : `Past the last listed round (${totalRounds}). Keep counting or add more rounds below.`}
            </p>
            {totalRounds === 0 && (
              <div className="spotlight-quick-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onOpenImportModal}
                >
                  <ClipboardPaste size={15} />
                  Paste Pattern Rounds
                </button>
                {hasPatternDoc && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={onSwitchToPattern}
                  >
                    <Sparkles size={15} />
                    Extract from Pattern
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {totalRounds > 0 && (
          <div className="spotlight-progress-track" aria-hidden="true">
            <div className="spotlight-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        )}

        {/* Adjacent Round Peeks */}
        {(prevStep || nextStep) && (
          <div className="adjacent-peeks">
            {prevStep && (
              <button
                type="button"
                className="peek-row is-prev"
                onClick={() => onSelectRound(prevStep.number)}
              >
                <span className="peek-dir">Prev · {prevStep.label}</span>
                <span className="peek-text">{prevStep.instruction}</span>
              </button>
            )}
            {nextStep && (
              <button
                type="button"
                className="peek-row is-next"
                onClick={() => onSelectRound(nextStep.number)}
              >
                <span className="peek-dir">Next · {nextStep.label}</span>
                <span className="peek-text">{nextStep.instruction}</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Round Checklist Header */}
      <div className="section-bar">
        <h3>
          {part.name} Rounds {totalRounds > 0 ? `(${totalRounds})` : ''}
        </h3>
        <div className="inline-btns">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setAddingRound((v) => !v)}
          >
            <Plus size={15} />
            Add
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenImportModal}
          >
            <ClipboardPaste size={15} />
            Import
          </button>
        </div>
      </div>

      {/* Add single round inline form */}
      {addingRound && (
        <form className="inline-round-form" onSubmit={handleAddRound}>
          <input
            type="text"
            className="text-input"
            placeholder="Stitch instruction (e.g. (2 sc, inc) x 6)"
            value={newInstruction}
            onChange={(e) => setNewInstruction(e.target.value)}
            autoFocus
          />
          <div className="inline-round-form-row">
            <input
              type="text"
              className="text-input stitch-input"
              placeholder="Stitches (e.g. 24)"
              value={newStitchCount}
              onChange={(e) => setNewStitchCount(e.target.value)}
            />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAddingRound(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!newInstruction.trim()}>
              Add Round
            </button>
          </div>
        </form>
      )}

      {/* Checklist Items */}
      {part.rounds.length > 0 && (
        <div className="rounds-checklist">
          {part.rounds.map((step, idx) => {
            const isCurrent = step.number === part.currentRound;
            const isPast = step.number < part.currentRound || part.completed;
            const isEditing = editingRoundId === step.id;
            const nextIsCurrent = part.rounds[idx + 1]?.number === part.currentRound;
            const afterNoteIsActive = isCurrent || nextIsCurrent;
            const afterNoteIsPast = part.completed || (isPast && !afterNoteIsActive);

            if (isEditing) {
              return (
                <div key={step.id} className="round-row is-editing">
                  <div className="round-edit-stack">
                    <span className="round-label-col">{step.label}</span>
                    {(idx === 0 || Boolean(step.beforeNote)) && (
                      <textarea
                        rows={2}
                        className="text-input round-edit-note-input"
                        placeholder={`Instruction before ${step.label} (optional)`}
                        value={editBeforeNote}
                        onChange={(e) => setEditBeforeNote(e.target.value)}
                      />
                    )}
                    <input
                      type="text"
                      className="text-input"
                      value={editInstruction}
                      onChange={(e) => setEditInstruction(e.target.value)}
                    />
                    <textarea
                      rows={2}
                      className="text-input round-edit-note-input"
                      placeholder={`Instruction after ${step.label} (optional — e.g. color change, safety eyes, stuffing)`}
                      value={editAfterNote}
                      onChange={(e) => setEditAfterNote(e.target.value)}
                    />
                    <div className="inline-round-form-row">
                      <input
                        type="text"
                        className="text-input stitch-input"
                        placeholder="Stitches"
                        value={editStitchCount}
                        onChange={(e) => setEditStitchCount(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEditingRoundId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => saveEdit(step.id)}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <React.Fragment key={step.id}>
                {step.beforeNote && (
                  <div
                    className={`between-round-note ${isCurrent ? 'is-active' : ''} ${isPast && !isCurrent ? 'is-past' : ''}`}
                    style={
                      isCurrent
                        ? ({ '--project-accent': accentColor } as React.CSSProperties)
                        : undefined
                    }
                  >
                    <Info size={14} className="between-round-note-icon" aria-hidden="true" />
                    <span className="between-round-note-body">{step.beforeNote}</span>
                    <button
                      type="button"
                      className="icon-btn subtle"
                      aria-label={`Edit note before ${step.label}`}
                      onClick={() => startEdit(step)}
                    >
                      <Edit3 size={13} />
                    </button>
                  </div>
                )}

                <div
                  ref={isCurrent ? activeRowRef : null}
                  className={`round-row ${isCurrent ? 'is-current' : ''} ${isPast ? 'is-past' : ''}`}
                  style={
                    isCurrent
                      ? ({ '--project-accent': accentColor } as React.CSSProperties)
                      : undefined
                  }
                >
                  <button
                    type="button"
                    className="round-row-main"
                    onClick={() => onSelectRound(step.number)}
                  >
                    <span className="round-status-dot" aria-hidden="true">
                      {isPast && !isCurrent ? <Check size={13} strokeWidth={3} /> : null}
                    </span>
                    <span className="round-label-col">{step.label}</span>
                    <span className="round-instruction-col">{step.instruction}</span>
                    {step.stitchCount && <span className="stitch-pill">{step.stitchCount}</span>}
                  </button>
                  <div className="round-row-actions">
                    <button
                      type="button"
                      className="icon-btn subtle"
                      aria-label={`Edit ${step.label}`}
                      onClick={() => startEdit(step)}
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn subtle danger-text"
                      aria-label={`Delete ${step.label}`}
                      onClick={() => deleteRound(step.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {step.afterNote && (
                  <div
                    className={`between-round-note ${afterNoteIsActive ? 'is-active' : ''} ${afterNoteIsPast ? 'is-past' : ''}`}
                    style={
                      afterNoteIsActive
                        ? ({ '--project-accent': accentColor } as React.CSSProperties)
                        : undefined
                    }
                  >
                    <Info size={14} className="between-round-note-icon" aria-hidden="true" />
                    <span className="between-round-note-body">{step.afterNote}</span>
                    <button
                      type="button"
                      className="icon-btn subtle"
                      aria-label={`Edit note after ${step.label}`}
                      onClick={() => startEdit(step)}
                    >
                      <Edit3 size={13} />
                    </button>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
};
