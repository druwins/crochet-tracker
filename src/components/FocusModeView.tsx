import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Info,
  Link2,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  Repeat2,
  RotateCcw,
  RotateCw,
  Sun,
  X,
} from 'lucide-react';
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
  parseFoundationChainInfo,
  parseStitchCountDisplay,
  resolvePartRoundStep,
  type CrochetProject,
  type ProjectPart,
  type ResolvedRoundStep,
} from '../types';
import { findMatchingStitches } from '../data/stitchGuide';
import { getFocusInstructionDensity } from '../lib/focusLayout';
import { useRoundStartedInfo } from '../lib/roundTime';

const FOCUS_DIM_STORAGE_KEY = 'loopline-focus-dim';

interface FocusModeViewProps {
  project: CrochetProject;
  activePart: ProjectPart;
  wakeLockActive: boolean;
  wakeLockEnabled: boolean;
  onToggleWakeLock: () => void;
  onSelectPart: (partId: string) => void;
  onChangeRound: (nextRound: number) => void;
  onChangeStitchCounter: (nextCount: number) => void;
  onTogglePartDone: () => void;
  onCompletePiece: () => void;
  onFinishAndNext: () => void;
  onFinishAndRestart: () => void;
  nextPartName?: string;
  onSetCompletedRepeats: (nextCompleted: number) => void;
  onOpenStitchGuide?: (stitchId: string) => void;
  onNotify: (message: string) => void;
  toast?: string | null;
  onClose: () => void;
}

type OrientationWithLock = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
};

function hapticTap(ms = 12) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(ms);
  }
}

function getSavedDimPreference(): boolean {
  try {
    return localStorage.getItem(FOCUS_DIM_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface FocusCalloutProps {
  variant: 'before' | 'reminder' | 'after' | 'foundation';
  label: string;
  text: string;
  badge?: string;
}

const FocusCallout: React.FC<FocusCalloutProps> = ({ variant, label, text, badge }) => {
  const calloutRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLParagraphElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [text, label]);

  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;

    const measure = () => {
      if (!bodyRef.current || expanded) return;
      const overflows = bodyRef.current.scrollHeight > bodyRef.current.clientHeight + 2;
      setIsTruncated(overflows);
    };

    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, expanded]);

  const canToggle = isTruncated || expanded;

  const handleToggle = () => {
    setExpanded((prev) => {
      const next = !prev;
      if (next) {
        requestAnimationFrame(() => {
          calloutRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
      }
      return next;
    });
  };

  return (
    <div
      ref={calloutRef}
      className={`focus-callout is-${variant} ${expanded ? 'is-expanded' : ''} ${canToggle ? 'is-collapsible' : ''}`}
    >
      <div className="focus-callout-head">
        <span className="focus-callout-label">
          {variant === 'foundation' ? (
            <Link2 size={14} aria-hidden="true" />
          ) : (
            <Info size={14} aria-hidden="true" />
          )}
          <span>{label}</span>
          {badge && <span className="foundation-count-pill compact">{badge}</span>}
        </span>
        {canToggle && (
          <button
            type="button"
            className="focus-callout-toggle"
            aria-expanded={expanded}
            onClick={handleToggle}
          >
            <span>{expanded ? 'Less' : 'More'}</span>
            {expanded ? (
              <ChevronUp size={14} aria-hidden="true" />
            ) : (
              <ChevronDown size={14} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      <p ref={bodyRef} className={`focus-callout-body ${expanded ? '' : 'is-clamped'}`}>
        {text}
      </p>
    </div>
  );
};

export const FocusModeView: React.FC<FocusModeViewProps> = ({
  project,
  activePart,
  wakeLockActive,
  wakeLockEnabled,
  onToggleWakeLock,
  onSelectPart,
  onChangeRound,
  onChangeStitchCounter,
  onTogglePartDone,
  onCompletePiece,
  onFinishAndNext,
  onFinishAndRestart,
  nextPartName,
  onSetCompletedRepeats,
  onOpenStitchGuide,
  onNotify,
  toast,
  onClose,
}) => {
  const enteredFullscreenRef = useRef(false);
  const instructionScrollRef = useRef<HTMLDivElement | null>(null);
  const stitchInputRef = useRef<HTMLInputElement | null>(null);
  const cancelStitchEditRef = useRef(false);
  const [dimMode, setDimMode] = useState<boolean>(getSavedDimPreference);
  const [landscapeLocked, setLandscapeLocked] = useState(false);
  const [editingStitches, setEditingStitches] = useState(false);
  const [draftStitches, setDraftStitches] = useState('');
  const [stepAnim, setStepAnim] = useState<{ key: number; dir: 'next' | 'prev' } | null>(null);
  const [burstState, setBurstState] = useState<{ key: number; target: 'primary' | 'secondary' }>({
    key: 0,
    target: 'primary',
  });

  const repeatCount = getPartRepeatCount(activePart);
  const completedRepeats = getPartCompletedRepeats(activePart);
  const activePiece = getPartActivePieceNumber(activePart);
  const partDone = isPartCompleted(activePart);
  const roundStartedInfo = useRoundStartedInfo(activePart.roundStartedAt);

  const validRowRepeat = isValidRowRepeatRule(activePart.rowRepeat, activePart.rounds)
    ? activePart.rowRepeat
    : undefined;
  const currentStep = resolvePartRoundStep(activePart, activePart.currentRound);
  const currentIdx = activePart.rounds.findIndex((r) => r.number === activePart.currentRound);
  const prevStep: ResolvedRoundStep | undefined =
    activePart.currentRound > 1
      ? resolvePartRoundStep(activePart, activePart.currentRound - 1) ??
        (currentIdx > 0 ? activePart.rounds[currentIdx - 1] : undefined)
      : undefined;
  const nextStep: ResolvedRoundStep | undefined =
    resolvePartRoundStep(activePart, activePart.currentRound + 1) ??
    (currentIdx >= 0 && currentIdx < activePart.rounds.length - 1
      ? activePart.rounds[currentIdx + 1]
      : undefined);

  const totalRounds = activePart.rounds.length;
  const effectiveTotal = getPartEffectiveTotalRounds(activePart);
  const firstRoundLabel = activePart.rounds[0]?.label ?? 'R1';
  const isLastListedRound = isPartOnLastRound(activePart);
  const inOpenRepeatZone = isPartInOpenRepeatZone(activePart);
  const hasMoreRepeatsInPart = repeatCount > 1 && completedRepeats < repeatCount - 1;
  const nextRestartPieceNum = partDone ? completedRepeats + 1 : completedRepeats + 2;
  const progressPct =
    effectiveTotal !== null && effectiveTotal > 0
      ? Math.min(
          100,
          Math.round((Math.min(activePart.currentRound, effectiveTotal) / effectiveTotal) * 100)
        )
      : 0;
  const matchedStitches = currentStep ? findMatchingStitches(currentStep.instruction) : [];
  const stepUnitLabel = getRoundStepUnit(currentStep?.label ?? activePart.rounds[0]?.label);
  const stepUnitCap = stepUnitLabel === 'row' ? 'Row' : 'Round';
  const currentFoundation = parseFoundationChainInfo(currentStep?.beforeNote);
  const parsedStitchTotal = parseStitchCountDisplay(currentStep?.stitchCount);
  const prevParsedStitchTotal = parseStitchCountDisplay(prevStep?.stitchCount);
  const targetStitchNumber =
    parsedStitchTotal?.numeric !== undefined && parsedStitchTotal.numeric > 0
      ? parsedStitchTotal.numeric
      : undefined;
  const stitchCountDelta =
    targetStitchNumber !== undefined &&
    prevParsedStitchTotal?.numeric !== undefined &&
    prevParsedStitchTotal.numeric > 0
      ? targetStitchNumber - prevParsedStitchTotal.numeric
      : null;
  const stitchTargetReached =
    targetStitchNumber !== undefined && activePart.stitchCounter === targetStitchNumber;
  const stitchTargetExceeded =
    targetStitchNumber !== undefined && activePart.stitchCounter > targetStitchNumber;
  const stitchCounterPct =
    targetStitchNumber !== undefined && activePart.stitchCounter > 0
      ? Math.min(100, Math.round((activePart.stitchCounter / targetStitchNumber) * 100))
      : 0;
  const stitchFeatureAriaLabel = parsedStitchTotal
    ? `Total in ${stepUnitLabel}: ${parsedStitchTotal.value}${parsedStitchTotal.unit ? ` ${parsedStitchTotal.unit}` : ''}`
    : undefined;
  const showDonePartBtn = !isLastListedRound && (repeatCount > 1 || partDone || inOpenRepeatZone);
  const beforeCalloutText = currentStep?.beforeNote || (!currentStep?.beforeNote ? prevStep?.afterNote : undefined);
  const additionalTextLength =
    (beforeCalloutText?.trim().length ?? 0) +
    (currentStep?.note?.trim().length ?? 0) +
    (currentStep?.afterNote?.trim().length ?? 0);
  const instructionDensity = currentStep
    ? getFocusInstructionDensity(currentStep.instruction, additionalTextLength)
    : 'short';

  useEffect(() => {
    setEditingStitches(false);
    if (instructionScrollRef.current) {
      instructionScrollRef.current.scrollTop = 0;
    }
  }, [activePart.id, activePart.currentRound]);

  const openStitchEditor = () => {
    cancelStitchEditRef.current = false;
    setDraftStitches(activePart.stitchCounter > 0 ? String(activePart.stitchCounter) : '');
    setEditingStitches(true);
  };

  const cancelStitchEdit = () => {
    cancelStitchEditRef.current = true;
    setEditingStitches(false);
  };

  const commitStitchDraft = () => {
    const trimmed = draftStitches.trim();
    if (trimmed === '') {
      if (activePart.stitchCounter !== 0) {
        hapticTap(6);
        onChangeStitchCounter(0);
      }
      setEditingStitches(false);
      return;
    }
    const parsed = parseInt(trimmed, 10);
    if (!Number.isNaN(parsed)) {
      const safe = Math.max(0, Math.min(9999, parsed));
      if (safe !== activePart.stitchCounter) {
        hapticTap(8);
        onChangeStitchCounter(safe);
      }
    }
    setEditingStitches(false);
  };

  const handleStitchFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    cancelStitchEditRef.current = true;
    commitStitchDraft();
  };

  const triggerAdvanceAnimation = (target: 'primary' | 'secondary' = 'primary') => {
    setStepAnim((prev) => ({ key: (prev?.key ?? 0) + 1, dir: 'next' }));
    setBurstState((prev) => ({ key: prev.key + 1, target }));
  };

  const toggleDimMode = () => {
    setDimMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(FOCUS_DIM_STORAGE_KEY, next ? 'true' : 'false');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleFinishNextAction = (target: 'primary' | 'secondary' = 'primary') => {
    hapticTap(18);
    triggerAdvanceAnimation(target);
    onFinishAndNext();
  };

  const handleFinishRestartAction = (target: 'primary' | 'secondary' = 'secondary') => {
    hapticTap(18);
    triggerAdvanceAnimation(target);
    onFinishAndRestart();
  };

  const handleAdvanceRound = () => {
    if (isLastListedRound) {
      if (hasMoreRepeatsInPart) {
        handleFinishRestartAction('primary');
        return;
      }
      if (partDone && !nextPartName) {
        handleFinishRestartAction('secondary');
        return;
      }
      handleFinishNextAction('primary');
      return;
    }
    hapticTap(16);
    triggerAdvanceAnimation('primary');
    onChangeRound(activePart.currentRound + 1);
  };

  const handlePrevRound = () => {
    if (activePart.currentRound <= 1) return;
    hapticTap(8);
    setStepAnim((prev) => ({ key: (prev?.key ?? 0) + 1, dir: 'prev' }));
    onChangeRound(activePart.currentRound - 1);
  };

  const handleToggleLandscapeLock = async () => {
    const orientation =
      typeof screen !== 'undefined' ? (screen.orientation as OrientationWithLock | undefined) : undefined;

    if (landscapeLocked) {
      try {
        orientation?.unlock?.();
      } catch {
        // ignore
      }
      if (enteredFullscreenRef.current && document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
        enteredFullscreenRef.current = false;
      }
      setLandscapeLocked(false);
      onNotify('Orientation unlocked');
      return;
    }

    if (!orientation || typeof orientation.lock !== 'function') {
      onNotify('Turn your phone sideways for landscape layout');
      return;
    }

    try {
      // Android Chrome/Edge require fullscreen before locking screen orientation
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        enteredFullscreenRef.current = true;
      }
      await orientation.lock('landscape');
      setLandscapeLocked(true);
      onNotify('Locked to landscape');
    } catch {
      if (enteredFullscreenRef.current && document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
        enteredFullscreenRef.current = false;
      }
      onNotify('Turn your phone sideways for landscape layout');
    }
  };

  // Release fullscreen / orientation lock cleanly on exit
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        enteredFullscreenRef.current = false;
        setLandscapeLocked(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      try {
        const orientation = screen.orientation as OrientationWithLock | undefined;
        orientation?.unlock?.();
      } catch {
        // ignore
      }
      if (enteredFullscreenRef.current && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
        enteredFullscreenRef.current = false;
      }
    };
  }, []);

  // Keep latest handlers in refs for keyboard listener
  const keyboardHandlersRef = useRef({
    onClose,
    handleAdvanceRound,
    handlePrevRound,
  });
  keyboardHandlersRef.current = {
    onClose,
    handleAdvanceRound,
    handlePrevRound,
  };

  // Keyboard shortcuts (Escape to exit, Left/Right arrows to step rounds)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      const target = e.target as HTMLElement | null;
      const isInteractive =
        target && (target.tagName === 'SELECT' || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (isInteractive) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        keyboardHandlersRef.current.onClose();
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        keyboardHandlersRef.current.handleAdvanceRound();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        keyboardHandlersRef.current.handlePrevRound();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div
      className={`focus-overlay ${dimMode ? 'is-dim' : ''}`}
      style={{ '--project-accent': project.accentColor } as React.CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={`Focus mode — ${project.name}`}
    >
      {/* Slim Top Utility Bar */}
      <header className="focus-header">
        <div className="focus-header-left">
          <button
            type="button"
            className="focus-pill-btn focus-exit-btn"
            onClick={onClose}
            aria-label="Exit focus mode"
          >
            <X size={18} />
            <span>Exit</span>
          </button>

          {project.parts.length > 1 ? (
            <select
              className="focus-part-select"
              aria-label="Select project part"
              value={activePart.id}
              onChange={(e) => onSelectPart(e.target.value)}
            >
              {project.parts.map((p) => {
                const pRepeats = getPartRepeatCount(p);
                const pDone = getPartCompletedRepeats(p);
                return (
                  <option key={p.id} value={p.id}>
                    {p.name} (
                    {pRepeats > 1 ? `${pDone}/${pRepeats} · ` : ''}R{p.currentRound}
                    {p.rounds.length > 0 ? `/${p.rounds.length}` : ''})
                  </option>
                );
              })}
            </select>
          ) : (
            <span className="focus-part-label">
              {project.name} · {activePart.name}
            </span>
          )}
        </div>

        <div className="focus-header-actions">
          <button
            type="button"
            className={`focus-pill-btn ${wakeLockEnabled ? 'is-active' : ''}`}
            onClick={onToggleWakeLock}
            aria-pressed={wakeLockEnabled}
            title={
              wakeLockActive
                ? 'Screen wake lock active'
                : wakeLockEnabled
                  ? 'Keep screen awake enabled'
                  : 'Allow screen to auto-lock'
            }
          >
            <Sun size={16} />
            <span className="focus-btn-label">{wakeLockEnabled ? 'Awake' : 'Auto-lock'}</span>
          </button>

          <button
            type="button"
            className={`focus-pill-btn ${dimMode ? 'is-active' : ''}`}
            onClick={toggleDimMode}
            aria-pressed={dimMode}
            title="Toggle OLED dim mode to save battery"
          >
            <Moon size={16} />
            <span className="focus-btn-label">Dim</span>
          </button>

          <button
            type="button"
            className={`focus-pill-btn ${landscapeLocked ? 'is-active' : ''}`}
            onClick={() => void handleToggleLandscapeLock()}
            aria-pressed={landscapeLocked}
            title="Lock landscape orientation (or rotate your phone sideways)"
          >
            <RotateCw size={16} />
            <span className="focus-btn-label">{landscapeLocked ? 'Unlock' : 'Landscape'}</span>
          </button>
        </div>
      </header>

      {/* Main Stage: Stacked in Portrait, Side-by-Side in Landscape */}
      <div className="focus-stage">
        {/* Reading / Current Round Pane */}
        <section className="focus-reading-pane" aria-live="polite">
          {stepAnim?.dir === 'next' && (
            <div key={`flash-${stepAnim.key}`} className="focus-card-flash" aria-hidden="true" />
          )}

          <div className="focus-meta-row">
            <span
              className="focus-round-badge"
              key={stepAnim ? `badge-${stepAnim.key}` : 'badge-init'}
            >
              {currentStep ? currentStep.label : `${stepUnitCap} ${activePart.currentRound}`}
            </span>
            {currentStep?.isRepeatVirtual && currentStep.repeatSourceLabel && (
              <span className="focus-repeat-badge">
                <RefreshCw size={13} aria-hidden="true" />
                Like {currentStep.repeatSourceLabel}
                {currentStep.repeatCycle ? ` · #${currentStep.repeatCycle}` : ''}
              </span>
            )}
            {currentStep?.isRepeatVirtual && currentStep.matchesEndOnRound && (
              <span className="focus-repeat-badge is-done">Good stopping {stepUnitLabel}</span>
            )}
            {repeatCount > 1 && (
              <span className={`focus-repeat-badge ${partDone ? 'is-done' : ''}`}>
                <Repeat2 size={14} aria-hidden="true" />
                {partDone ? `All ${repeatCount} done` : `Piece ${activePiece} of ${repeatCount}`}
              </span>
            )}
            {effectiveTotal !== null && effectiveTotal > 0 ? (
              <span className="focus-progress-text">
                of {effectiveTotal} · {progressPct}%
              </span>
            ) : validRowRepeat ? (
              <span className="focus-progress-text">
                Repeats {formatRowRepeatRange(validRowRepeat, stepUnitLabel)}
              </span>
            ) : null}
            {roundStartedInfo && (
              <time
                dateTime={roundStartedInfo.iso}
                className={`focus-round-time ${roundStartedInfo.isFresh ? 'is-fresh' : ''}`}
                title={roundStartedInfo.exactTitle}
                aria-live="off"
              >
                <Clock size={13} aria-hidden="true" />
                <span>{roundStartedInfo.label}</span>
              </time>
            )}
          </div>

          {effectiveTotal !== null && effectiveTotal > 0 && (
            <div className="focus-progress-track" aria-hidden="true">
              <div className="focus-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          )}

          {repeatCount > 1 && (
            <div className="focus-repeat-strip" role="group" aria-label="Section piece progress">
              <button
                type="button"
                className="repeat-step-btn"
                aria-label="Decrease completed pieces"
                disabled={completedRepeats <= 0}
                onClick={() => {
                  hapticTap(8);
                  onSetCompletedRepeats(completedRepeats - 1);
                }}
              >
                <Minus size={13} />
              </button>

              {repeatCount <= 12 ? (
                <div className="focus-repeat-pips">
                  {Array.from({ length: repeatCount }, (_, idx) => {
                    const pieceNum = idx + 1;
                    const isDonePip = idx < completedRepeats;
                    const isCurrentPip = idx === completedRepeats && !partDone;
                    return (
                      <button
                        key={pieceNum}
                        type="button"
                        className={`repeat-pip compact ${isDonePip ? 'is-done' : ''} ${isCurrentPip ? 'is-current' : ''}`}
                        aria-pressed={isDonePip}
                        aria-label={
                          isDonePip
                            ? `Piece ${pieceNum} completed`
                            : `Mark through piece ${pieceNum} completed`
                        }
                        onClick={() => {
                          hapticTap(8);
                          onSetCompletedRepeats(pieceNum <= completedRepeats ? pieceNum - 1 : pieceNum);
                        }}
                      >
                        {isDonePip ? <Check size={10} strokeWidth={3} /> : pieceNum}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="focus-repeat-bar-wrap">
                  <div className="repeat-large-track" aria-hidden="true">
                    <div
                      className="repeat-large-fill"
                      style={{ width: `${Math.round((completedRepeats / repeatCount) * 100)}%` }}
                    />
                  </div>
                  <span className="focus-repeat-bar-count">
                    {completedRepeats}/{repeatCount} done
                  </span>
                </div>
              )}

              <button
                type="button"
                className="repeat-step-btn"
                aria-label="Increase completed pieces"
                disabled={completedRepeats >= repeatCount}
                onClick={() => {
                  hapticTap(8);
                  onSetCompletedRepeats(completedRepeats + 1);
                }}
              >
                <Plus size={13} />
              </button>
            </div>
          )}

          <div
            key={stepAnim ? `${activePart.id}-${stepAnim.key}` : activePart.id}
            className={`focus-step-stage ${stepAnim ? `is-anim-${stepAnim.dir}` : ''}`}
          >
            <div className="focus-instruction-scroll" ref={instructionScrollRef}>
              <div className="focus-instruction-content">
                {currentStep ? (
                  <>
                    {currentStep.beforeNote &&
                      (currentFoundation ? (
                        <FocusCallout
                          key={`${activePart.id}-${currentStep.id}-foundation`}
                          variant="foundation"
                          label="Foundation Chain"
                          badge={currentFoundation.chainCount}
                          text={currentFoundation.displayText}
                        />
                      ) : (
                        <FocusCallout
                          key={`${activePart.id}-${currentStep.id}-before`}
                          variant="before"
                          label={`Before ${currentStep.label}`}
                          text={currentStep.beforeNote}
                        />
                      ))}
                    {!currentStep.beforeNote && prevStep?.afterNote && !currentStep.isRepeatVirtual && (
                      <FocusCallout
                        key={`${activePart.id}-${currentStep.id}-reminder`}
                        variant="reminder"
                        label={`Before ${currentStep.label} (after ${prevStep.label})`}
                        text={prevStep.afterNote}
                      />
                    )}

                    <p className={`focus-instruction-text is-density-${instructionDensity}`}>
                      {currentStep.instruction}
                    </p>

                    {parsedStitchTotal && (
                      <div
                        className={`focus-stitch-total-subtle ${stitchTargetReached ? 'is-target-reached' : ''}`}
                        aria-label={stitchFeatureAriaLabel}
                      >
                        <span className="focus-stitch-total-num">{parsedStitchTotal.value}</span>
                        <span className="focus-stitch-total-label">
                          {parsedStitchTotal.unit ? `${parsedStitchTotal.unit} in ` : 'in '}
                          {stepUnitLabel}
                        </span>
                        {stitchCountDelta !== null && stitchCountDelta !== 0 && (
                          <span
                            className={`focus-stitch-delta ${stitchCountDelta > 0 ? 'is-inc' : 'is-dec'}`}
                            title={`${stitchCountDelta > 0 ? '+' : ''}${stitchCountDelta} compared to ${prevStep?.label ?? 'previous'}`}
                          >
                            {stitchCountDelta > 0
                              ? `+${stitchCountDelta}`
                              : `−${Math.abs(stitchCountDelta)}`}
                          </span>
                        )}
                      </div>
                    )}

                    {currentStep.note && <p className="focus-step-note">{currentStep.note}</p>}

                    {currentStep.afterNote && (
                      <FocusCallout
                        key={`${activePart.id}-${currentStep.id}-after`}
                        variant="after"
                        label={`After ${currentStep.label}`}
                        text={currentStep.afterNote}
                      />
                    )}

                    {onOpenStitchGuide && matchedStitches.length > 0 && (
                      <div className="focus-stitch-hints" aria-label="Stitches in this round">
                        {matchedStitches.slice(0, 5).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            className="focus-stitch-chip"
                            onClick={() => onOpenStitchGuide(st.id)}
                          >
                            {st.abbreviation || st.name} ?
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="focus-free-count">
                    <div className="focus-free-number">Round {activePart.currentRound}</div>
                    <p className="focus-free-sub">
                      {totalRounds === 0
                        ? 'Free-counting mode'
                        : `Past last listed round (${totalRounds})`}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Next Round Peek */}
            {nextStep ? (
              <div className="focus-next-peek">
                <span className="focus-next-label">Up next · {nextStep.label}</span>
                <span className="focus-next-text">{nextStep.instruction}</span>
              </div>
            ) : isLastListedRound ? (
              <div className="focus-next-peek is-final">
                <span className="focus-next-label">
                  {repeatCount > 1
                    ? partDone
                      ? `All ${repeatCount} pieces done`
                      : completedRepeats < repeatCount - 1
                        ? `Final round of #${activePiece}`
                        : `Final round of #${activePiece} (last)`
                    : 'Final listed round'}
                </span>
                <span className="focus-next-text">
                  {repeatCount > 1
                    ? partDone
                      ? `${activePart.name} marked complete`
                      : completedRepeats < repeatCount - 1
                        ? `Finish #${activePiece} & start #${activePiece + 1}, or switch parts`
                        : nextPartName
                          ? `Finish ${activePart.name} & move to ${nextPartName}, or restart`
                          : `Finish ${activePart.name}, or restart to make another`
                    : partDone
                      ? `${activePart.name} marked done`
                      : nextPartName
                        ? `Finish & move to ${nextPartName}, or restart at ${firstRoundLabel}`
                        : `Finish ${activePart.name}, or restart at ${firstRoundLabel}`}
                </span>
              </div>
            ) : null}
          </div>
        </section>

        {/* Oversized Thumb Action Pane */}
        <aside className="focus-action-pane" aria-label="Round controls">
          {isLastListedRound ? (
            <div className="focus-finish-split">
              {hasMoreRepeatsInPart ? (
                <>
                  <button
                    type="button"
                    className="focus-next-btn is-piece-finish"
                    onClick={() => handleFinishRestartAction('primary')}
                    aria-label={`Finish piece ${activePiece} and restart at ${firstRoundLabel} for piece ${activePiece + 1}`}
                  >
                    {burstState.key > 0 && burstState.target === 'primary' && (
                      <>
                        <span key={`ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                        <span key={`stars-${burstState.key}`} className="round-starburst" aria-hidden="true">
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
                    <span className="focus-next-btn-top">
                      <RotateCcw size={21} />
                      <span>Finish &amp; Restart</span>
                    </span>
                    <span className="focus-next-btn-sub">
                      <span>
                        #{activePiece} done · Start #{activePiece + 1} ({firstRoundLabel})
                      </span>
                    </span>
                  </button>

                  {nextPartName && (
                    <button
                      type="button"
                      className="focus-finish-alt-btn"
                      onClick={() => handleFinishNextAction('secondary')}
                      aria-label={`Finish piece ${activePiece} and move to ${nextPartName}`}
                    >
                      {burstState.key > 0 && burstState.target === 'secondary' && (
                        <>
                          <span key={`ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                          <span key={`stars-${burstState.key}`} className="round-starburst is-compact" aria-hidden="true">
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
                      <span className="focus-finish-alt-top">
                        <span>Finish &amp; Next</span>
                        <ChevronRight size={17} />
                      </span>
                      <span className="focus-finish-alt-sub">{nextPartName}</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="focus-next-btn is-piece-finish"
                    onClick={() => {
                      if (partDone && !nextPartName) {
                        hapticTap(12);
                        onTogglePartDone();
                      } else {
                        handleFinishNextAction('primary');
                      }
                    }}
                    aria-label={
                      partDone
                        ? nextPartName
                          ? `Move to next part ${nextPartName}`
                          : `${activePart.name} completed, tap to reopen`
                        : nextPartName
                          ? `Finish ${activePart.name} and move to ${nextPartName}`
                          : `Finish ${activePart.name}`
                    }
                  >
                    {burstState.key > 0 && burstState.target === 'primary' && (
                      <>
                        <span key={`ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                        <span key={`stars-${burstState.key}`} className="round-starburst" aria-hidden="true">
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
                    <span className="focus-next-btn-top">
                      <Check size={23} />
                      <span>
                        {partDone
                          ? nextPartName
                            ? 'Next Part'
                            : 'Finished'
                          : nextPartName
                            ? 'Finish & Next'
                            : 'Finish'}
                      </span>
                    </span>
                    <span className="focus-next-btn-sub">
                      <span>
                        {nextPartName
                          ? nextPartName
                          : partDone
                            ? `${activePart.name} done`
                            : `Complete ${activePart.name}`}
                      </span>
                      {nextPartName && <ChevronRight size={17} />}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="focus-finish-alt-btn"
                    onClick={() => handleFinishRestartAction('secondary')}
                    aria-label={
                      partDone
                        ? `Restart ${activePart.name} at ${firstRoundLabel} as piece ${nextRestartPieceNum}`
                        : `Finish ${activePart.name} and restart at ${firstRoundLabel} as piece ${nextRestartPieceNum}`
                    }
                  >
                    {burstState.key > 0 && burstState.target === 'secondary' && (
                      <>
                        <span key={`ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                        <span key={`stars-${burstState.key}`} className="round-starburst is-compact" aria-hidden="true">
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
                    <span className="focus-finish-alt-top">
                      <RotateCcw size={16} />
                      <span>{partDone ? 'Restart' : 'Finish & Restart'}</span>
                    </span>
                    <span className="focus-finish-alt-sub">
                      Start #{nextRestartPieceNum} ({firstRoundLabel})
                    </span>
                  </button>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="focus-next-btn"
              onClick={handleAdvanceRound}
              aria-label={`Done, advance to round ${activePart.currentRound + 1}`}
            >
              {burstState.key > 0 && burstState.target === 'primary' && (
                <>
                  <span key={`ring-${burstState.key}`} className="round-burst-ring" aria-hidden="true" />
                  <span key={`stars-${burstState.key}`} className="round-starburst" aria-hidden="true">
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
              <span className="focus-next-btn-top">
                <Check size={24} />
                <span>Done · Next {stepUnitCap}</span>
              </span>
              <span className="focus-next-btn-sub">
                <span>
                  {nextStep?.label ?? `${stepUnitCap} ${activePart.currentRound + 1}`}
                  {nextStep?.isRepeatVirtual && nextStep.repeatSourceLabel
                    ? ` (${nextStep.repeatSourceLabel})`
                    : ''}
                </span>
                <ChevronRight size={18} />
              </span>
            </button>
          )}

          <div className={`focus-secondary-row ${showDonePartBtn ? 'has-part-done-btn' : ''}`}>
            <button
              type="button"
              className="focus-prev-btn"
              disabled={activePart.currentRound <= 1}
              onClick={handlePrevRound}
              aria-label="Previous round"
            >
              <Minus size={20} />
              <span>Prev</span>
            </button>

            <div
              className={`focus-stitch-counter ${stitchTargetReached ? 'is-target-reached' : ''} ${stitchTargetExceeded ? 'is-target-exceeded' : ''} ${editingStitches ? 'is-editing' : ''}`}
              role="group"
              aria-label="Stitch counter"
            >
              {editingStitches ? (
                <form className="focus-stitch-edit-form" onSubmit={handleStitchFormSubmit}>
                  <div className="focus-stitch-edit-field">
                    <span className="focus-stitch-tap-label">Stitches done</span>
                    <div className="focus-stitch-input-wrap">
                      <input
                        ref={stitchInputRef}
                        type="number"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        min={0}
                        max={9999}
                        className="focus-stitch-input"
                        aria-label={
                          targetStitchNumber !== undefined
                            ? `Enter stitches done out of ${targetStitchNumber}`
                            : 'Enter stitches done'
                        }
                        placeholder="0"
                        value={draftStitches}
                        onChange={(e) => setDraftStitches(e.target.value)}
                        onFocus={(e) => e.currentTarget.select()}
                        onBlur={() => {
                          if (cancelStitchEditRef.current) {
                            cancelStitchEditRef.current = false;
                            return;
                          }
                          commitStitchDraft();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            cancelStitchEdit();
                          }
                        }}
                        autoFocus
                      />
                      {targetStitchNumber !== undefined && (
                        <span className="focus-stitch-tap-target">/ {targetStitchNumber}</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="focus-stitch-cancel"
                    aria-label="Cancel stitch edit"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={cancelStitchEdit}
                  >
                    <X size={16} />
                  </button>
                  <button
                    type="submit"
                    className="focus-stitch-confirm"
                    aria-label="Save stitch count"
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <Check size={18} strokeWidth={2.6} />
                  </button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    className="focus-stitch-tap"
                    aria-label={
                      targetStitchNumber !== undefined
                        ? `Enter stitches done, currently ${activePart.stitchCounter} of ${targetStitchNumber}`
                        : `Enter stitches done, currently ${activePart.stitchCounter}`
                    }
                    title="Tap to enter number of stitches done"
                    onClick={openStitchEditor}
                  >
                    <span className="focus-stitch-tap-meta">
                      <span className="focus-stitch-tap-label">Stitches</span>
                      <span className="focus-stitch-tap-hint">Tap to enter</span>
                    </span>
                    <span className="focus-stitch-tap-val">
                      {stitchTargetReached && (
                        <Check size={16} strokeWidth={3} className="focus-stitch-done-icon" aria-hidden="true" />
                      )}
                      <span>{activePart.stitchCounter}</span>
                      {targetStitchNumber !== undefined && (
                        <span className="focus-stitch-tap-target">/ {targetStitchNumber}</span>
                      )}
                    </span>
                  </button>

                  {activePart.stitchCounter > 0 && (
                    <button
                      type="button"
                      className="focus-stitch-reset"
                      aria-label="Reset stitch counter"
                      title="Reset stitch counter to 0"
                      onClick={() => {
                        hapticTap(6);
                        onChangeStitchCounter(0);
                      }}
                    >
                      <RotateCcw size={15} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="focus-stitch-inc"
                    aria-label="Add 1 stitch"
                    title="Add 1 stitch"
                    onClick={() => {
                      hapticTap(6);
                      onChangeStitchCounter(activePart.stitchCounter + 1);
                    }}
                  >
                    <Plus size={19} strokeWidth={2.5} />
                  </button>
                </>
              )}

              {targetStitchNumber !== undefined && activePart.stitchCounter > 0 && (
                <div className="focus-stitch-counter-progress" aria-hidden="true">
                  <div
                    className="focus-stitch-counter-progress-fill"
                    style={{ width: `${stitchCounterPct}%` }}
                  />
                </div>
              )}
            </div>

            {!isLastListedRound &&
              (repeatCount > 1 ? (
                partDone ? (
                  <button
                    type="button"
                    className="focus-done-part-btn is-done"
                    onClick={() => {
                      hapticTap(12);
                      onTogglePartDone();
                    }}
                  >
                    <CheckCircle2 size={18} />
                    <span>
                      {repeatCount}/{repeatCount}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="focus-done-part-btn"
                    title={`Finish piece #${activePiece} and reset to first round`}
                    onClick={() => {
                      hapticTap(16);
                      triggerAdvanceAnimation('primary');
                      onCompletePiece();
                    }}
                  >
                    <CheckCircle2 size={18} />
                    <span>Done #{activePiece}</span>
                  </button>
                )
              ) : partDone ? (
                <button
                  type="button"
                  className="focus-done-part-btn is-done"
                  onClick={() => {
                    hapticTap(12);
                    onTogglePartDone();
                  }}
                >
                  <CheckCircle2 size={18} />
                  <span>Done</span>
                </button>
              ) : inOpenRepeatZone ? (
                <button
                  type="button"
                  className={`focus-done-part-btn ${currentStep?.matchesEndOnRound ? 'is-done' : ''}`}
                  title={
                    nextPartName
                      ? `Done repeating — move to ${nextPartName}`
                      : `Mark ${activePart.name} complete`
                  }
                  onClick={() => handleFinishNextAction('secondary')}
                >
                  <CheckCircle2 size={18} />
                  <span>{nextPartName ? 'Done →' : 'Finish'}</span>
                </button>
              ) : null)}
          </div>
        </aside>
      </div>
      {toast && (
        <div className="toast-pill focus-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};
