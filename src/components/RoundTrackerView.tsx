import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Edit3,
  Info,
  Link2,
  Minus,
  Plus,
  RefreshCw,
  Repeat2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  MAX_PART_REPEATS,
  completeCurrentPartPiece,
  createId,
  formatRowRepeatRange,
  getPartActivePieceNumber,
  getPartCompletedRepeats,
  getPartEffectiveTotalRounds,
  getPartRepeatCount,
  getRoundStepUnit,
  isPartCompleted,
  isValidRowRepeatRule,
  parseFoundationChainInfo,
  resolvePartRoundStep,
  setPartCompletedRepeats,
  togglePartCompleted,
  updatePartRepeatCount,
  type ProjectPart,
  type RoundStep,
  type RowRepeatRule,
} from '../types';
import { findMatchingStitches } from '../data/stitchGuide';
import { useRoundStartedInfo } from '../lib/roundTime';

interface RoundTrackerViewProps {
  part: ProjectPart;
  accentColor: string;
  hasPatternDoc: boolean;
  onSelectRound: (roundNumber: number) => void;
  onUpdatePart: (updated: ProjectPart) => void;
  onCompletePiece?: () => void;
  onOpenImportModal: () => void;
  onSwitchToPattern: () => void;
  onOpenStitchGuide?: (stitchId: string) => void;
}

const REPEAT_QUICK_PRESETS = [1, 2, 4, 6, 8] as const;

export const RoundTrackerView: React.FC<RoundTrackerViewProps> = ({
  part,
  accentColor,
  hasPatternDoc,
  onSelectRound,
  onUpdatePart,
  onCompletePiece,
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
  const [editingRepeat, setEditingRepeat] = useState(false);
  const [draftRepeat, setDraftRepeat] = useState('2');
  const [editingRowLoop, setEditingRowLoop] = useState(false);
  const [draftLoopStart, setDraftLoopStart] = useState('2');
  const [draftLoopEnd, setDraftLoopEnd] = useState('3');
  const [draftLoopMode, setDraftLoopMode] = useState<'open' | 'target'>('open');
  const [draftLoopTarget, setDraftLoopTarget] = useState('');
  const [draftLoopEndOn, setDraftLoopEndOn] = useState('');
  const [draftLoopNote, setDraftLoopNote] = useState('');
  const [stepAnim, setStepAnim] = useState<{ key: number; dir: 'next' | 'prev' } | null>(null);

  const repeatCount = getPartRepeatCount(part);
  const completedRepeats = getPartCompletedRepeats(part);
  const activePiece = getPartActivePieceNumber(part);
  const partDone = isPartCompleted(part);
  const roundStartedInfo = useRoundStartedInfo(part.roundStartedAt);
  const validRowRepeat = isValidRowRepeatRule(part.rowRepeat, part.rounds)
    ? part.rowRepeat
    : undefined;
  const prevStepSnapshotRef = useRef({
    partId: part.id,
    round: part.currentRound,
    completedRepeats,
  });

  // Resolve current, previous, and next round entries (including virtual repeated rows)
  const currentStep = resolvePartRoundStep(part, part.currentRound);
  const matchedStitches = currentStep ? findMatchingStitches(currentStep.instruction) : [];
  const stepUnit = getRoundStepUnit(currentStep?.label ?? part.rounds[0]?.label);
  const stepUnitCap = stepUnit === 'row' ? 'Row' : 'Round';
  const stepUnitPluralCap = stepUnit === 'row' ? 'Rows' : 'Rounds';

  const currentIdx = part.rounds.findIndex((r) => r.number === part.currentRound);
  const prevStep =
    part.currentRound > 1
      ? resolvePartRoundStep(part, part.currentRound - 1) ??
        (currentIdx > 0 ? part.rounds[currentIdx - 1] : undefined)
      : undefined;
  const nextStep =
    resolvePartRoundStep(part, part.currentRound + 1) ??
    (currentIdx >= 0 && currentIdx < part.rounds.length - 1
      ? part.rounds[currentIdx + 1]
      : undefined);

  const totalRounds = part.rounds.length;
  const effectiveTotal = getPartEffectiveTotalRounds(part);
  const progressPct =
    effectiveTotal !== null && effectiveTotal > 0
      ? Math.min(100, Math.round((Math.min(part.currentRound, effectiveTotal) / effectiveTotal) * 100))
      : 0;
  const currentFoundation = parseFoundationChainInfo(currentStep?.beforeNote);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [part.currentRound, part.id]);

  useEffect(() => {
    setEditingRepeat(false);
    setEditingRowLoop(false);
  }, [part.id]);

  useEffect(() => {
    const prev = prevStepSnapshotRef.current;
    if (prev.partId === part.id) {
      if (completedRepeats > prev.completedRepeats || part.currentRound > prev.round) {
        setStepAnim((curr) => ({ key: (curr?.key ?? 0) + 1, dir: 'next' }));
      } else if (part.currentRound < prev.round) {
        setStepAnim((curr) => ({ key: (curr?.key ?? 0) + 1, dir: 'prev' }));
      }
    } else {
      setStepAnim(null);
    }
    prevStepSnapshotRef.current = {
      partId: part.id,
      round: part.currentRound,
      completedRepeats,
    };
  }, [part.id, part.currentRound, completedRepeats]);

  const openRepeatEditor = () => {
    setDraftRepeat(String(repeatCount > 1 ? repeatCount : 2));
    setEditingRepeat((v) => !v);
    setEditingRowLoop(false);
  };

  const openRowLoopEditor = () => {
    if (validRowRepeat) {
      setDraftLoopStart(String(validRowRepeat.startRound));
      setDraftLoopEnd(String(validRowRepeat.endRound));
      setDraftLoopMode(validRowRepeat.targetEndRound !== undefined ? 'target' : 'open');
      setDraftLoopTarget(
        validRowRepeat.targetEndRound !== undefined ? String(validRowRepeat.targetEndRound) : ''
      );
      setDraftLoopEndOn(
        validRowRepeat.endOnRound !== undefined ? String(validRowRepeat.endOnRound) : ''
      );
      setDraftLoopNote(validRowRepeat.note || '');
    } else {
      const nums = part.rounds.map((r) => r.number);
      const defaultStart = nums.length >= 2 ? nums[Math.min(1, nums.length - 1)] : (nums[0] ?? 1);
      const defaultEnd = nums[nums.length - 1] ?? defaultStart;
      setDraftLoopStart(String(defaultStart));
      setDraftLoopEnd(String(defaultEnd));
      setDraftLoopMode('open');
      setDraftLoopTarget('');
      setDraftLoopEndOn('');
      setDraftLoopNote('');
    }
    setEditingRowLoop((v) => !v);
    setEditingRepeat(false);
  };

  const handleSaveRowLoop = (e: React.FormEvent) => {
    e.preventDefault();
    const start = parseInt(draftLoopStart, 10);
    const end = parseInt(draftLoopEnd, 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) return;

    const targetParsed =
      draftLoopMode === 'target' ? parseInt(draftLoopTarget, 10) : Number.NaN;
    const targetEndRound =
      Number.isFinite(targetParsed) && targetParsed > end ? targetParsed : undefined;

    const endOnParsed = parseInt(draftLoopEndOn, 10);
    const endOnRound =
      Number.isFinite(endOnParsed) && endOnParsed >= start && endOnParsed <= end
        ? endOnParsed
        : undefined;

    const nextRule: RowRepeatRule = {
      startRound: start,
      endRound: end,
      ...(targetEndRound !== undefined ? { targetEndRound } : {}),
      ...(endOnRound !== undefined ? { endOnRound } : {}),
      ...(draftLoopNote.trim() ? { note: draftLoopNote.trim() } : {}),
    };

    if (!isValidRowRepeatRule(nextRule, part.rounds)) return;
    onUpdatePart({
      ...part,
      rowRepeat: nextRule,
    });
    setEditingRowLoop(false);
  };

  const handleClearRowLoop = () => {
    const { rowRepeat: _removed, ...rest } = part;
    onUpdatePart(rest);
    setEditingRowLoop(false);
  };

  const applyRepeatTarget = (target: number) => {
    const safe = Math.max(1, Math.min(MAX_PART_REPEATS, Math.floor(target) || 1));
    onUpdatePart(updatePartRepeatCount(part, safe));
    setEditingRepeat(false);
  };

  const handleRepeatFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(draftRepeat, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      applyRepeatTarget(parsed);
    }
  };

  const handleFinishCurrentPiece = () => {
    if (onCompletePiece) {
      onCompletePiece();
    } else {
      onUpdatePart(completeCurrentPartPiece(part).updated);
    }
  };

  const handlePipClick = (pieceNum: number) => {
    const nextDone = pieceNum <= completedRepeats ? pieceNum - 1 : pieceNum;
    onUpdatePart(setPartCompletedRepeats(part, nextDone));
  };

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
        {stepAnim?.dir === 'next' && (
          <div key={`spot-flash-${stepAnim.key}`} className="focus-card-flash" aria-hidden="true" />
        )}
        <div className="spotlight-top">
          <div className="spotlight-badge-row">
            <span
              key={stepAnim ? `spot-pill-${stepAnim.key}` : 'spot-pill-init'}
              className={`round-pill ${stepAnim ? 'is-pulsing' : ''}`}
            >
              {currentStep ? currentStep.label : `${stepUnitCap} ${part.currentRound}`}
            </span>
            {effectiveTotal !== null && effectiveTotal > 0 ? (
              <span className="round-of-total">
                of {effectiveTotal} ({progressPct}%)
              </span>
            ) : validRowRepeat ? (
              <span className="round-of-total">Repeating</span>
            ) : null}
            {currentStep?.isRepeatVirtual && currentStep.repeatSourceLabel && (
              <span
                className="repeat-source-pill"
                title={`Following ${currentStep.repeatSourceLabel} (cycle #${currentStep.repeatCycle})`}
              >
                <RefreshCw size={11} aria-hidden="true" />
                Like {currentStep.repeatSourceLabel}
                {currentStep.repeatCycle ? ` · #${currentStep.repeatCycle}` : ''}
              </span>
            )}
            {currentStep?.isRepeatVirtual && currentStep.matchesEndOnRound && (
              <span className="repeat-stop-pill">Good stopping {stepUnit}</span>
            )}
            {currentStep?.stitchCount && (
              <span className="stitch-pill large">{currentStep.stitchCount}</span>
            )}
            {roundStartedInfo && (
              <time
                dateTime={roundStartedInfo.iso}
                className={`round-started-pill ${roundStartedInfo.isFresh ? 'is-fresh' : ''}`}
                title={roundStartedInfo.exactTitle}
                aria-live="off"
              >
                <Clock size={12} aria-hidden="true" />
                <span>{roundStartedInfo.label}</span>
              </time>
            )}
          </div>

          {repeatCount > 1 ? (
            partDone ? (
              <button
                type="button"
                className="done-toggle-pill is-done"
                title="All pieces done — tap to reopen last piece"
                onClick={() => onUpdatePart(togglePartCompleted(part))}
              >
                <CheckCircle2 size={15} />
                <span>All {repeatCount} Done</span>
              </button>
            ) : (
              <button
                type="button"
                className="done-toggle-pill is-piece-action"
                title={
                  completedRepeats < repeatCount - 1
                    ? `Mark piece #${activePiece} complete and reset to first round for #${activePiece + 1}`
                    : `Mark final piece #${activePiece} complete`
                }
                onClick={handleFinishCurrentPiece}
              >
                <CheckCircle2 size={15} />
                <span>
                  {completedRepeats < repeatCount - 1
                    ? `Finish #${activePiece} → #${activePiece + 1}`
                    : `Finish #${activePiece}`}
                </span>
              </button>
            )
          ) : (
            <button
              type="button"
              className={`done-toggle-pill ${partDone ? 'is-done' : ''}`}
              onClick={() => onUpdatePart(togglePartCompleted(part))}
            >
              <CheckCircle2 size={15} />
              <span>{partDone ? 'Part Done' : 'Mark Done'}</span>
            </button>
          )}
        </div>

        {/* Multi-Piece Section Repeat Tracker */}
        {repeatCount > 1 && (
          <div className={`repeat-tracker-bar ${partDone ? 'is-done' : ''}`}>
            <div className="repeat-tracker-top">
              <div className="repeat-tracker-title">
                <Repeat2 size={14} className="accent-icon" aria-hidden="true" />
                <span>
                  {partDone ? (
                    <>
                      All <strong>{repeatCount}</strong> pieces done
                    </>
                  ) : (
                    <>
                      Piece <strong>{activePiece}</strong> of <strong>{repeatCount}</strong>
                    </>
                  )}
                </span>
                {!partDone && completedRepeats > 0 && (
                  <span className="repeat-done-sub">· {completedRepeats} done</span>
                )}
              </div>

              <div className="repeat-tracker-controls">
                <button
                  type="button"
                  className="repeat-step-btn"
                  aria-label="Decrease completed pieces"
                  title="Decrease completed pieces"
                  disabled={completedRepeats <= 0}
                  onClick={() => onUpdatePart(setPartCompletedRepeats(part, completedRepeats - 1))}
                >
                  <Minus size={13} />
                </button>
                <span className="repeat-count-readout" aria-live="polite">
                  {completedRepeats}/{repeatCount}
                </span>
                <button
                  type="button"
                  className="repeat-step-btn"
                  aria-label="Increase completed pieces"
                  title="Increase completed pieces"
                  disabled={completedRepeats >= repeatCount}
                  onClick={() => onUpdatePart(setPartCompletedRepeats(part, completedRepeats + 1))}
                >
                  <Plus size={13} />
                </button>
                <button
                  type="button"
                  className={`repeat-target-btn ${editingRepeat ? 'is-active' : ''}`}
                  aria-label="Change how many times to make this section"
                  aria-expanded={editingRepeat}
                  title="Edit target count"
                  onClick={openRepeatEditor}
                >
                  ×{repeatCount}
                </button>
              </div>
            </div>

            {repeatCount <= 12 ? (
              <div className="repeat-pips-row" role="group" aria-label="Piece completion checklist">
                {Array.from({ length: repeatCount }, (_, idx) => {
                  const pieceNum = idx + 1;
                  const isDonePip = idx < completedRepeats;
                  const isCurrentPip = idx === completedRepeats && !partDone;
                  return (
                    <button
                      key={pieceNum}
                      type="button"
                      className={`repeat-pip ${isDonePip ? 'is-done' : ''} ${isCurrentPip ? 'is-current' : ''}`}
                      aria-pressed={isDonePip}
                      aria-label={
                        isDonePip
                          ? `Piece ${pieceNum} completed — tap to undo`
                          : `Mark through piece ${pieceNum} completed`
                      }
                      onClick={() => handlePipClick(pieceNum)}
                    >
                      {isDonePip ? <Check size={12} strokeWidth={3} /> : pieceNum}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="repeat-large-bar">
                <div className="repeat-large-track" aria-hidden="true">
                  <div
                    className="repeat-large-fill"
                    style={{ width: `${Math.round((completedRepeats / repeatCount) * 100)}%` }}
                  />
                </div>
                <span className="repeat-large-caption">
                  {Math.round((completedRepeats / repeatCount) * 100)}% of {repeatCount}
                </span>
              </div>
            )}

            {editingRepeat && (
              <form className="repeat-editor-inline" onSubmit={handleRepeatFormSubmit}>
                <span className="repeat-editor-label">Make how many?</span>
                <div className="repeat-preset-row">
                  {REPEAT_QUICK_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`pill-btn ${repeatCount === n ? 'is-active' : ''}`}
                      onClick={() => applyRepeatTarget(n)}
                    >
                      {n === 1 ? '1 (Single)' : `×${n}`}
                    </button>
                  ))}
                </div>
                <div className="repeat-editor-custom">
                  <input
                    type="number"
                    min={1}
                    max={MAX_PART_REPEATS}
                    className="text-input repeat-num-input"
                    aria-label="Custom repeat count"
                    value={draftRepeat}
                    onChange={(e) => setDraftRepeat(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setEditingRepeat(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Repeating Row/Round Cycle Banner */}
        {validRowRepeat && (
          <div className="row-loop-bar">
            <div className="row-loop-top">
              <div className="row-loop-title">
                <RefreshCw size={13} className="accent-icon" aria-hidden="true" />
                <span>
                  Repeats <strong>{formatRowRepeatRange(validRowRepeat, stepUnit)}</strong>
                  {validRowRepeat.targetEndRound !== undefined
                    ? ` → ${stepUnitCap} ${validRowRepeat.targetEndRound}`
                    : ' · until desired size'}
                </span>
              </div>
              <button
                type="button"
                className="btn-link-inline"
                onClick={openRowLoopEditor}
              >
                {editingRowLoop ? 'Close' : 'Edit'}
              </button>
            </div>
            {validRowRepeat.note && <p className="row-loop-note">{validRowRepeat.note}</p>}
          </div>
        )}

        <div
          key={stepAnim ? `${part.id}-${stepAnim.key}` : part.id}
          className={`spotlight-step-stage ${stepAnim ? `is-anim-${stepAnim.dir}` : ''}`}
        >
          {currentStep ? (
            <div className="spotlight-body">
              {currentStep.beforeNote &&
                (currentFoundation ? (
                  <div className="spotlight-callout is-before is-foundation">
                    <div className="spotlight-foundation-head">
                      <span className="spotlight-callout-label is-foundation">
                        <Link2 size={14} aria-hidden="true" />
                        Foundation Chain
                      </span>
                      {currentFoundation.chainCount && (
                        <span className="foundation-count-pill">
                          {currentFoundation.chainCount}
                        </span>
                      )}
                    </div>
                    <p className="spotlight-callout-text">{currentFoundation.displayText}</p>
                  </div>
                ) : (
                  <div className="spotlight-callout is-before">
                    <span className="spotlight-callout-label">
                      <Info size={13} />
                      Before {currentStep.label}
                    </span>
                    <p className="spotlight-callout-text">{currentStep.beforeNote}</p>
                  </div>
                ))}
              {!currentStep.beforeNote && prevStep?.afterNote && !currentStep.isRepeatVirtual && (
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
        </div>

        {effectiveTotal !== null && effectiveTotal > 0 && (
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
          {part.name} {stepUnitPluralCap} {totalRounds > 0 ? `(${totalRounds})` : ''}
        </h3>
        <div className="inline-btns">
          {totalRounds > 0 && (
            <button
              type="button"
              className={`btn btn-ghost btn-sm ${editingRowLoop || validRowRepeat ? 'is-active' : ''}`}
              title="Repeat a range of rows or rounds (e.g. repeat Rows 2–3 until desired size)"
              aria-expanded={editingRowLoop}
              onClick={openRowLoopEditor}
            >
              <RefreshCw size={14} />
              {validRowRepeat ? formatRowRepeatRange(validRowRepeat, stepUnit) : `${stepUnitCap} Loop`}
            </button>
          )}
          {repeatCount === 1 && (
            <button
              type="button"
              className={`btn btn-ghost btn-sm ${editingRepeat ? 'is-active' : ''}`}
              title="Repeat this section multiple times (e.g. 2 legs, 6 sun rays)"
              aria-expanded={editingRepeat}
              onClick={openRepeatEditor}
            >
              <Repeat2 size={15} />
              Pieces
            </button>
          )}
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

      {/* Inline row/round repeat cycle configurator */}
      {editingRowLoop && totalRounds > 0 && (
        <form className="inline-round-form row-loop-form" onSubmit={handleSaveRowLoop}>
          <span className="repeat-editor-label">
            Repeat a cycle of {stepUnit === 'row' ? 'rows' : 'rounds'} in &ldquo;{part.name}&rdquo;
          </span>
          <div className="two-col-fields">
            <label className="field-label">
              <span>From {stepUnitCap}</span>
              <select
                className="text-input"
                value={draftLoopStart}
                onChange={(e) => {
                  setDraftLoopStart(e.target.value);
                  const nextStart = parseInt(e.target.value, 10);
                  const currEnd = parseInt(draftLoopEnd, 10);
                  if (Number.isFinite(nextStart) && Number.isFinite(currEnd) && currEnd < nextStart) {
                    setDraftLoopEnd(String(nextStart));
                  }
                }}
              >
                {part.rounds.map((r) => (
                  <option key={r.id} value={r.number}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              <span>Through {stepUnitCap}</span>
              <select
                className="text-input"
                value={draftLoopEnd}
                onChange={(e) => setDraftLoopEnd(e.target.value)}
              >
                {part.rounds
                  .filter((r) => r.number >= (parseInt(draftLoopStart, 10) || 1))
                  .map((r) => (
                    <option key={r.id} value={r.number}>
                      {r.label}
                    </option>
                  ))}
              </select>
            </label>
          </div>

          <div className="segmented-inline">
            <button
              type="button"
              className={draftLoopMode === 'open' ? 'is-active' : ''}
              onClick={() => setDraftLoopMode('open')}
            >
              Until desired size
            </button>
            <button
              type="button"
              className={draftLoopMode === 'target' ? 'is-active' : ''}
              onClick={() => setDraftLoopMode('target')}
            >
              Stop at specific {stepUnit}
            </button>
          </div>

          <div className="two-col-fields">
            {draftLoopMode === 'target' && (
              <label className="field-label">
                <span>Final {stepUnitCap} #</span>
                <input
                  type="number"
                  min={(parseInt(draftLoopEnd, 10) || 1) + 1}
                  max={999}
                  className="text-input"
                  placeholder="e.g. 25"
                  value={draftLoopTarget}
                  onChange={(e) => setDraftLoopTarget(e.target.value)}
                />
              </label>
            )}
            <label className="field-label">
              <span>End after (optional)</span>
              <select
                className="text-input"
                value={draftLoopEndOn}
                onChange={(e) => setDraftLoopEndOn(e.target.value)}
              >
                <option value="">Any {stepUnit}</option>
                {part.rounds
                  .filter(
                    (r) =>
                      r.number >= (parseInt(draftLoopStart, 10) || 1) &&
                      r.number <= (parseInt(draftLoopEnd, 10) || 999)
                  )
                  .map((r) => (
                    <option key={r.id} value={r.number}>
                      {r.label}
                    </option>
                  ))}
              </select>
            </label>
          </div>

          <input
            type="text"
            className="text-input"
            placeholder='Optional reminder (e.g. until 8" tall, about 24–28 rows)'
            value={draftLoopNote}
            onChange={(e) => setDraftLoopNote(e.target.value)}
          />

          <div className="inline-round-form-row">
            {validRowRepeat && (
              <button
                type="button"
                className="btn btn-ghost btn-sm danger-text"
                onClick={handleClearRowLoop}
              >
                Remove Loop
              </button>
            )}
            <span style={{ flex: 1 }} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setEditingRowLoop(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Save Loop
            </button>
          </div>
        </form>
      )}

      {/* Inline repeat-count picker when converting a single part into a multi-piece section */}
      {repeatCount === 1 && editingRepeat && (
        <form className="inline-round-form" onSubmit={handleRepeatFormSubmit}>
          <span className="repeat-editor-label">
            How many times should you make &ldquo;{part.name}&rdquo;?
          </span>
          <div className="repeat-preset-row">
            {REPEAT_QUICK_PRESETS.filter((n) => n > 1).map((n) => (
              <button
                key={n}
                type="button"
                className="pill-btn"
                onClick={() => applyRepeatTarget(n)}
              >
                Make {n}
              </button>
            ))}
          </div>
          <div className="inline-round-form-row">
            <input
              type="number"
              min={1}
              max={MAX_PART_REPEATS}
              className="text-input repeat-num-input"
              aria-label="Number of times to make this section"
              placeholder="e.g. 6"
              value={draftRepeat}
              onChange={(e) => setDraftRepeat(e.target.value)}
              autoFocus
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setEditingRepeat(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              Set Count
            </button>
          </div>
        </form>
      )}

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
            const isExactCurrent = step.number === part.currentRound;
            const isRepeatMatchCurrent = Boolean(
              currentStep?.isRepeatVirtual && currentStep.repeatSourceNumber === step.number
            );
            const isCurrent = isExactCurrent || isRepeatMatchCurrent;
            const isInLoop = Boolean(
              validRowRepeat &&
                step.number >= validRowRepeat.startRound &&
                step.number <= validRowRepeat.endRound
            );
            const isPast =
              part.completed ||
              (!isCurrent &&
                step.number < part.currentRound &&
                !(isInLoop && currentStep?.isRepeatVirtual));
            const isEditing = editingRoundId === step.id;
            const nextIsCurrent = part.rounds[idx + 1]?.number === part.currentRound;
            const afterNoteIsActive = isExactCurrent || nextIsCurrent;
            const afterNoteIsPast = part.completed || (isPast && !afterNoteIsActive);
            const stepFoundation = parseFoundationChainInfo(step.beforeNote);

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
                    className={`between-round-note ${stepFoundation ? 'is-foundation' : ''} ${isExactCurrent ? 'is-active' : ''} ${isPast && !isExactCurrent ? 'is-past' : ''}`}
                    style={
                      isExactCurrent || stepFoundation
                        ? ({ '--project-accent': accentColor } as React.CSSProperties)
                        : undefined
                    }
                  >
                    {stepFoundation ? (
                      <Link2 size={15} className="between-round-note-icon is-foundation" aria-hidden="true" />
                    ) : (
                      <Info size={14} className="between-round-note-icon" aria-hidden="true" />
                    )}
                    <div className="between-round-note-body">
                      {stepFoundation && (
                        <div className="foundation-inline-head">
                          <span className="foundation-inline-tag">Foundation Chain</span>
                          {stepFoundation.chainCount && (
                            <span className="foundation-count-pill compact">
                              {stepFoundation.chainCount}
                            </span>
                          )}
                        </div>
                      )}
                      <span>{stepFoundation ? stepFoundation.displayText : step.beforeNote}</span>
                    </div>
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
                  className={`round-row ${isCurrent ? 'is-current' : ''} ${isPast ? 'is-past' : ''} ${isInLoop ? 'is-in-loop' : ''}`}
                  style={
                    isCurrent || isInLoop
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
                    <span className="round-label-col">
                      {step.label}
                      {isRepeatMatchCurrent && currentStep && (
                        <span className="round-loop-active-badge">Now {currentStep.label}</span>
                      )}
                      {isInLoop && !isRepeatMatchCurrent && (
                        <span className="round-loop-tag" title="Part of repeating cycle">
                          <RefreshCw size={10} aria-hidden="true" />
                        </span>
                      )}
                    </span>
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
