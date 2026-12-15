import React, { useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Columns2,
  FileText,
  HelpCircle,
  ListChecks,
  Maximize2,
  Palette,
  Play,
  Plus,
  Repeat2,
  Settings,
  Sun,
} from 'lucide-react';
import {
  areAllProjectPartsCompleted,
  completeCurrentPartPiece,
  completeProjectRun,
  createId,
  findNextIncompletePart,
  finishAndRestartPartPiece,
  formatSuppliesSummary,
  getPartCompletedRepeats,
  getPartEffectiveTotalRounds,
  getPartRepeatCount,
  getProjectHooks,
  getProjectTimesMade,
  getProjectYarns,
  isPartCompleted,
  isProjectInactive,
  isValidRowRepeatRule,
  restartProjectRun,
  setPartCompletedRepeats,
  togglePartCompleted,
  updatePartRepeatCount,
  type CompleteProjectRunOptions,
  type CrochetProject,
  type PatternBookmark,
  type PatternRange,
  type ProjectPart,
  type RowRepeatRule,
  type WorkspaceTab,
} from '../types';
import type { ParsedSection, ParsedSupplies } from '../lib/patternParser';
import {
  formatSuppliesDetectedSummary,
  hasParsedSupplies,
  mergeAbbreviations,
  mergeExtractedHooks,
  mergeExtractedYarns,
  mergeNotionsIntoNotes,
} from '../lib/suppliesParser';
import type { PdfExtractMode } from '../lib/pdfLayout';
import { RoundTrackerView } from './RoundTrackerView';
import { ProjectDescriptionView } from './ProjectDescriptionView';
import { PatternViewer } from './PatternViewer';
import { CounterDock } from './CounterDock';
import { PartsSheetModal } from './PartsSheetModal';
import { RoundImportModal } from './RoundImportModal';
import { SuppliesSheetModal } from './SuppliesSheetModal';
import { FinishProjectModal } from './FinishProjectModal';
import { FocusModeView } from './FocusModeView';
import {
  getSavedWakeLockPreference,
  saveWakeLockPreference,
  useWakeLock,
} from '../lib/wakeLock';

interface ProjectWorkspaceProps {
  project: CrochetProject;
  hasLibraryDocs: boolean;
  onBack: () => void;
  onUpdateProject: (updated: CrochetProject) => void;
  onOpenSettings: () => void;
  onOpenStitchGuide: (stitchId?: string) => void;
  onAttachPatternFile: (file: File) => void;
}

export const ProjectWorkspace: React.FC<ProjectWorkspaceProps> = ({
  project,
  hasLibraryDocs,
  onBack,
  onUpdateProject,
  onOpenSettings,
  onOpenStitchGuide,
  onAttachPatternFile,
}) => {
  const [tab, setTab] = useState<WorkspaceTab>('rounds');
  const [viewingDescription, setViewingDescription] = useState(false);
  const [partsModalOpen, setPartsModalOpen] = useState(false);
  const [suppliesModalOpen, setSuppliesModalOpen] = useState(false);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importSeedText, setImportSeedText] = useState('');
  const [importSourceLabel, setImportSourceLabel] = useState<string | undefined>(undefined);
  const [reextractPdfFn, setReextractPdfFn] = useState<
    ((mode: PdfExtractMode) => Promise<string>) | undefined
  >(undefined);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [wakeLockPref, setWakeLockPref] = useState<boolean>(getSavedWakeLockPreference);
  const [focusModeOpen, setFocusModeOpen] = useState(false);
  const [focusKeepAwake, setFocusKeepAwake] = useState(true);

  const activePart =
    project.parts.find((p) => p.id === project.activePartId) ?? project.parts[0];
  const projectInactive = isProjectInactive(project);
  const allPartsDone = areAllProjectPartsCompleted(project);
  const timesMade = getProjectTimesMade(project);

  const handleConfirmFinishProject = (options: CompleteProjectRunOptions) => {
    const updated = completeProjectRun(project, options);
    onUpdateProject(updated);
    if (options.markInactive) {
      onBack();
      return;
    }
    const nextMade = getProjectTimesMade(updated);
    showToast(
      options.clearProgress
        ? `Logged finished (Made ${nextMade}×) & reset progress`
        : `Logged finished (Made ${nextMade}×)`
    );
  };

  const handleRestartInactiveProject = () => {
    const restarted = restartProjectRun(project);
    onUpdateProject(restarted);
    showToast(`"${project.name}" is back in Active Projects`);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
      toastTimerRef.current = null;
    }, 2400);
  };

  // Resilient Screen Wake Lock (persisted preference + auto-enabled in Focus Mode, re-acquires on visibilitychange)
  const desiredWakeLock = focusModeOpen ? focusKeepAwake : wakeLockPref;
  const { supported: wakeLockSupported, active: wakeLockActive } = useWakeLock(
    desiredWakeLock,
    showToast
  );

  const toggleWorkspaceWakeLock = () => {
    if (!wakeLockSupported) {
      showToast('Screen Wake Lock is not supported in this browser.');
      return;
    }
    const next = !wakeLockPref;
    setWakeLockPref(next);
    saveWakeLockPreference(next);
    showToast(next ? 'Screen will stay awake while crocheting' : 'Screen auto-lock restored');
  };

  const toggleFocusWakeLock = () => {
    if (!wakeLockSupported) {
      showToast('Screen Wake Lock is not supported in this browser.');
      return;
    }
    const next = !focusKeepAwake;
    setFocusKeepAwake(next);
    showToast(next ? 'Screen will stay awake in Focus Mode' : 'Screen auto-lock restored');
  };

  const openFocusMode = () => {
    setFocusKeepAwake(true);
    setFocusModeOpen(true);
  };

  const updateActivePart = (updatedPart: ProjectPart) => {
    onUpdateProject({
      ...project,
      parts: project.parts.map((p) => (p.id === updatedPart.id ? updatedPart : p)),
    });
  };

  const handleSelectRound = (nextRound: number) => {
    const safe = Math.max(1, nextRound);
    if (safe === activePart.currentRound) return;
    updateActivePart({
      ...activePart,
      currentRound: safe,
      stitchCounter: 0,
      roundStartedAt: Date.now(),
    });
  };

  const nextIncompletePart = findNextIncompletePart(project.parts, activePart.id);

  const handleCompleteCurrentPiece = () => {
    const result = completeCurrentPartPiece(activePart);
    updateActivePart(result.updated);
    if (result.totalCount > 1) {
      if (result.finishedAll) {
        showToast(`${activePart.name} complete! (${result.completedCount}/${result.totalCount})`);
      } else {
        const firstLabel = result.updated.rounds[0]?.label ?? `Round ${result.updated.currentRound}`;
        showToast(
          `${activePart.name}: ${result.completedCount}/${result.totalCount} done — starting #${result.completedCount + 1} (${firstLabel})`
        );
      }
    } else {
      showToast(`${activePart.name} marked done`);
    }
  };

  const handleFinishAndNext = () => {
    const alreadyDone = isPartCompleted(activePart);
    const updatedActive = alreadyDone ? activePart : completeCurrentPartPiece(activePart).updated;
    const nextParts = project.parts.map((p) => (p.id === activePart.id ? updatedActive : p));

    if (nextIncompletePart) {
      onUpdateProject({
        ...project,
        parts: nextParts,
        activePartId: nextIncompletePart.id,
      });
      showToast(
        alreadyDone
          ? `Switched to ${nextIncompletePart.name}`
          : `${activePart.name} finished — next up: ${nextIncompletePart.name}`
      );
      return;
    }

    onUpdateProject({
      ...project,
      parts: nextParts,
    });
    const allDone = nextParts.every((p) => isPartCompleted(p));
    showToast(
      allDone
        ? `${activePart.name} finished — all parts complete!`
        : `${activePart.name} finished!`
    );
  };

  const handleFinishAndRestart = () => {
    const result = finishAndRestartPartPiece(activePart);
    updateActivePart(result.updated);
    const firstLabel = result.updated.rounds[0]?.label ?? `Round ${result.updated.currentRound}`;
    showToast(
      `${activePart.name}: #${result.completedCount} done — starting #${result.completedCount + 1} (${firstLabel})`
    );
  };

  const handleUpdatePatternPosition = (position: PatternBookmark, pageCount?: number) => {
    onUpdateProject({
      ...project,
      pattern:
        pageCount !== undefined
          ? { ...project.pattern, pageCount }
          : project.pattern,
      patternPosition: position,
    });
  };

  const handlePinPartBookmark = (bookmark: PatternBookmark) => {
    updateActivePart({
      ...activePart,
      bookmark,
    });
    showToast(`Pinned ${bookmark.label || 'spot'} to "${activePart.name}"`);
  };

  const handleSetPatternRange = (range: PatternRange) => {
    onUpdateProject({
      ...project,
      pattern: {
        ...project.pattern,
        range,
      },
    });
    showToast(`Pattern start set to ${range.label || 'here'}`);
  };

  const handleExtractedText = (
    text: string,
    sourceLabel: string,
    reextractPdf?: (mode: PdfExtractMode) => Promise<string>
  ) => {
    setImportSeedText(text);
    setImportSourceLabel(sourceLabel);
    setReextractPdfFn(() => reextractPdf);
    setImportModalOpen(true);
  };

  const applyImportedSupplies = (
    baseProject: CrochetProject,
    supplies?: ParsedSupplies
  ): CrochetProject => {
    if (!hasParsedSupplies(supplies) || !supplies) return baseProject;
    const nextHooks = mergeExtractedHooks(getProjectHooks(baseProject), supplies.hooks);
    const nextYarns = mergeExtractedYarns(getProjectYarns(baseProject), supplies.yarns);
    const nextNotes = mergeNotionsIntoNotes(baseProject.notes, supplies.notions, supplies.details);
    const nextAbbreviations = mergeAbbreviations(
      baseProject.abbreviations,
      supplies.abbreviations
    );
    return {
      ...baseProject,
      hooks: nextHooks,
      yarns: nextYarns,
      hookSize: nextHooks[0]?.size,
      yarnInfo: nextYarns[0]
        ? [nextYarns[0].color, nextYarns[0].name || nextYarns[0].weight || nextYarns[0].material]
            .filter(Boolean)
            .join(' · ')
        : baseProject.yarnInfo,
      notes: nextNotes || undefined,
      abbreviations: nextAbbreviations.length > 0 ? nextAbbreviations : undefined,
    };
  };

  const handleImportSuppliesOnly = (supplies: ParsedSupplies) => {
    if (!hasParsedSupplies(supplies)) return;
    onUpdateProject(applyImportedSupplies(project, supplies));
    showToast(`Saved supplies (${formatSuppliesDetectedSummary(supplies)})`);
  };

  const handleImportRoundsIntoActivePart = (
    rounds: ProjectPart['rounds'],
    mode: 'replace' | 'append',
    detectedRepeatCount?: number,
    supplies?: ParsedSupplies,
    detectedRowRepeat?: RowRepeatRule
  ) => {
    const nextRounds = mode === 'append' ? [...activePart.rounds, ...rounds] : rounds;
    let nextPart: ProjectPart = {
      ...activePart,
      rounds: nextRounds,
      currentRound: mode === 'replace' ? (nextRounds[0]?.number ?? 1) : activePart.currentRound,
      ...(mode === 'replace' ? { roundStartedAt: undefined } : {}),
      ...(detectedRowRepeat
        ? { rowRepeat: detectedRowRepeat }
        : mode === 'replace'
          ? { rowRepeat: undefined }
          : {}),
    };
    if (
      detectedRepeatCount &&
      detectedRepeatCount > 1 &&
      (mode === 'replace' || getPartRepeatCount(activePart) === 1)
    ) {
      nextPart = updatePartRepeatCount(nextPart, detectedRepeatCount);
    }
    const withPart: CrochetProject = {
      ...project,
      parts: project.parts.map((p) => (p.id === nextPart.id ? nextPart : p)),
    };
    onUpdateProject(applyImportedSupplies(withPart, supplies));
    setViewingDescription(false);
    setTab('rounds');
    const repeatSuffix =
      detectedRepeatCount && detectedRepeatCount > 1 && getPartRepeatCount(nextPart) === detectedRepeatCount
        ? ` (make ${detectedRepeatCount})`
        : '';
    const suppliesSuffix = hasParsedSupplies(supplies) ? ' + supplies' : '';
    showToast(`Saved ${rounds.length} rounds to "${activePart.name}"${repeatSuffix}${suppliesSuffix}`);
  };

  const handleImportSectionsAsParts = (
    sections: ParsedSection[],
    supplies?: ParsedSupplies
  ) => {
    const existingByName = new Map(
      project.parts.map((p) => [p.name.trim().toLowerCase(), p])
    );

    const nextParts: ProjectPart[] = [...project.parts];
    let firstImportedId = activePart.id;

    // If the project only has an empty default "Main" part, replace it cleanly
    const isFreshDefault =
      nextParts.length === 1 &&
      nextParts[0].name === 'Main' &&
      nextParts[0].rounds.length === 0;
    if (isFreshDefault) {
      nextParts.length = 0;
      existingByName.clear();
    }

    sections.forEach((sec, idx) => {
      const existing = existingByName.get(sec.name.trim().toLowerCase());
      if (existing) {
        const i = nextParts.findIndex((p) => p.id === existing.id);
        if (i >= 0) {
          let merged: ProjectPart = {
            ...existing,
            rounds: sec.rounds,
            rowRepeat: sec.rowRepeat,
          };
          if (sec.repeatCount && sec.repeatCount > 1) {
            merged = updatePartRepeatCount(merged, sec.repeatCount);
          }
          nextParts[i] = merged;
          if (idx === 0) firstImportedId = existing.id;
        }
      } else {
        const created: ProjectPart = {
          id: createId('part'),
          name: sec.name,
          currentRound: sec.rounds[0]?.number ?? 1,
          stitchCounter: 0,
          rounds: sec.rounds,
          completed: false,
          ...(sec.repeatCount && sec.repeatCount > 1
            ? { repeatCount: sec.repeatCount, completedRepeats: 0 }
            : {}),
          ...(sec.rowRepeat ? { rowRepeat: sec.rowRepeat } : {}),
        };
        nextParts.push(created);
        if (idx === 0) firstImportedId = created.id;
      }
    });

    const withParts: CrochetProject = {
      ...project,
      parts: nextParts,
      activePartId: firstImportedId,
    };
    onUpdateProject(applyImportedSupplies(withParts, supplies));
    setViewingDescription(false);
    setTab('rounds');
    showToast(
      hasParsedSupplies(supplies)
        ? `Imported ${sections.length} parts & supplies`
        : `Imported ${sections.length} parts`
    );
  };

  return (
    <div
      className="workspace-shell"
      style={{ '--project-accent': project.accentColor } as React.CSSProperties}
    >
      {/* Top Bar */}
      <header className="workspace-header">
        <button type="button" className="icon-btn" aria-label="Back to projects" onClick={onBack}>
          <ArrowLeft size={21} />
        </button>

        <div className="workspace-title-block">
          <h1>{project.name}</h1>
          {formatSuppliesSummary(project) && (
            <button
              type="button"
              className="workspace-meta-btn"
              onClick={() => setSuppliesModalOpen(true)}
              title="View hooks, yarns & notes"
            >
              {formatSuppliesSummary(project)}
            </button>
          )}
        </div>

        <div className="inline-btns">
          <button
            type="button"
            className="icon-btn"
            aria-label="Open Stitch Guide"
            title="Stitch Guide"
            onClick={() => onOpenStitchGuide()}
          >
            <HelpCircle size={19} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="View hooks, yarns, and notes"
            title="Hooks, yarns & notes"
            onClick={() => setSuppliesModalOpen(true)}
          >
            <Palette size={19} />
          </button>
          <button
            type="button"
            className={`icon-btn ${wakeLockPref ? 'is-active' : ''}`}
            aria-label="Keep screen awake"
            aria-pressed={wakeLockPref}
            title={
              wakeLockActive
                ? 'Screen wake lock ON'
                : wakeLockPref
                  ? 'Keep screen awake enabled'
                  : 'Keep screen awake while crocheting'
            }
            onClick={toggleWorkspaceWakeLock}
          >
            <Sun size={19} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Project settings"
            onClick={onOpenSettings}
          >
            <Settings size={19} />
          </button>
        </div>
      </header>

      {/* Multi-Part Horizontal Strip */}
      <div className="parts-strip" role="tablist" aria-label="Project description and parts">
        <div className="parts-scroll">
          <button
            type="button"
            role="tab"
            aria-selected={viewingDescription}
            className={`part-pill part-pill-description ${viewingDescription ? 'is-selected' : ''}`}
            title="View project hooks, yarns, notes & abbreviations"
            onClick={() => {
              setViewingDescription(true);
              if (tab === 'pattern') {
                setTab('rounds');
              }
            }}
          >
            <FileText size={13} aria-hidden="true" />
            <span>Description</span>
          </button>

          {project.parts.map((part) => {
            const isSelected = !viewingDescription && part.id === activePart.id;
            const repeatCount = getPartRepeatCount(part);
            const completedRepeats = getPartCompletedRepeats(part);
            const partDone = isPartCompleted(part);
            const effectiveTotal = getPartEffectiveTotalRounds(part);
            const hasRowLoop = isValidRowRepeatRule(part.rowRepeat, part.rounds);
            return (
              <button
                key={part.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`part-pill ${isSelected ? 'is-selected' : ''} ${partDone ? 'is-done' : ''}`}
                onClick={() => {
                  setViewingDescription(false);
                  onUpdateProject({
                    ...project,
                    activePartId: part.id,
                  });
                }}
              >
                {partDone && <CheckCircle2 size={13} />}
                <span>{part.name}</span>
                {repeatCount > 1 && (
                  <span
                    className="part-pill-repeat"
                    title={`${completedRepeats} of ${repeatCount} pieces completed`}
                  >
                    <Repeat2 size={11} aria-hidden="true" />
                    {completedRepeats}/{repeatCount}
                  </span>
                )}
                {!(partDone && repeatCount > 1) && (
                  <span className="part-pill-count">
                    R{part.currentRound}
                    {effectiveTotal !== null && effectiveTotal > 0
                      ? `/${effectiveTotal}`
                      : hasRowLoop
                        ? ' ↻'
                        : ''}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="part-manage-btn"
          aria-label="Manage project parts"
          title="Add, duplicate, or reorder parts"
          onClick={() => setPartsModalOpen(true)}
        >
          <Plus size={16} />
          <span>Parts</span>
        </button>
      </div>

      {/* Mode Switcher: Rounds | Split | Pattern + Focus launch */}
      <div className="mode-bar">
        <div className="mode-bar-inner">
          <div className="mode-segmented">
            <button
              type="button"
              className={tab === 'rounds' ? 'is-active' : ''}
              onClick={() => setTab('rounds')}
            >
              <ListChecks size={16} />
              <span>Rounds</span>
            </button>
            <button
              type="button"
              className={tab === 'split' ? 'is-active' : ''}
              onClick={() => setTab('split')}
            >
              <Columns2 size={16} />
              <span>Split</span>
            </button>
            <button
              type="button"
              className={tab === 'pattern' ? 'is-active' : ''}
              onClick={() => setTab('pattern')}
            >
              <BookOpen size={16} />
              <span>
                Pattern
                {project.pattern.kind !== 'none'
                  ? ` (${project.pattern.kind.toUpperCase()})`
                  : ''}
              </span>
            </button>
          </div>
          <button
            type="button"
            className="focus-launch-btn"
            aria-label="Open Focus Mode"
            title="Distraction-free Focus Mode with keep-awake"
            onClick={openFocusMode}
          >
            <Maximize2 size={15} />
            <span>Focus</span>
          </button>
        </div>
      </div>

      {/* Status Banner when project is Inactive or all parts are complete */}
      {projectInactive ? (
        <div className="workspace-status-banner is-inactive" role="status">
          <span className="workspace-status-text">
            <Archive size={14} aria-hidden="true" />
            <span>
              Marked <strong>Inactive</strong>
              {timesMade > 0 ? ` · Made ${timesMade}×` : ''}
            </span>
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleRestartInactiveProject}
          >
            <Play size={13} />
            Restart Project
          </button>
        </div>
      ) : allPartsDone ? (
        <div className="workspace-status-banner is-complete" role="status">
          <span className="workspace-status-text">
            <Award size={15} aria-hidden="true" />
            <span>
              All parts complete!
              {timesMade > 0 ? ` (Made ${timesMade}× so far)` : ''}
            </span>
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setFinishModalOpen(true)}
          >
            <CheckCircle2 size={14} />
            Finish &amp; Log Made
          </button>
        </div>
      ) : null}

      {/* Main Content Area */}
      <main className={`workspace-body mode-${tab}`}>
        {tab === 'rounds' &&
          (viewingDescription ? (
            <ProjectDescriptionView
              project={project}
              onUpdateProject={onUpdateProject}
              onSelectPart={(partId) => {
                setViewingDescription(false);
                onUpdateProject({ ...project, activePartId: partId });
              }}
              onOpenSettings={onOpenSettings}
              onOpenFinishModal={() => setFinishModalOpen(true)}
              onOpenStitchGuide={onOpenStitchGuide}
            />
          ) : (
            <RoundTrackerView
              part={activePart}
              accentColor={project.accentColor}
              hasPatternDoc={project.pattern.kind !== 'none'}
              onSelectRound={handleSelectRound}
              onUpdatePart={updateActivePart}
              onCompletePiece={handleCompleteCurrentPiece}
              onOpenImportModal={() => {
                setImportSeedText('');
                setImportSourceLabel(undefined);
                setReextractPdfFn(undefined);
                setImportModalOpen(true);
              }}
              onSwitchToPattern={() => setTab('pattern')}
              onOpenStitchGuide={(stitchId) => onOpenStitchGuide(stitchId)}
            />
          ))}

        {tab === 'pattern' && (
          <PatternViewer
            project={project}
            activePart={activePart}
            onUpdatePosition={handleUpdatePatternPosition}
            onPinPartBookmark={handlePinPartBookmark}
            onSetPatternRange={handleSetPatternRange}
            onExtractText={handleExtractedText}
            onAttachPatternFile={onAttachPatternFile}
            onPickFromLibrary={onOpenSettings}
            hasLibraryDocs={hasLibraryDocs}
          />
        )}

        {tab === 'split' && (
          <div className="split-layout">
            <div className="split-pattern-pane">
              <PatternViewer
                project={project}
                activePart={activePart}
                compact
                onUpdatePosition={handleUpdatePatternPosition}
                onPinPartBookmark={handlePinPartBookmark}
                onSetPatternRange={handleSetPatternRange}
                onExtractText={handleExtractedText}
                onAttachPatternFile={onAttachPatternFile}
                onPickFromLibrary={onOpenSettings}
                hasLibraryDocs={hasLibraryDocs}
              />
            </div>
            <div className="split-rounds-pane">
              {viewingDescription ? (
                <ProjectDescriptionView
                  project={project}
                  onUpdateProject={onUpdateProject}
                  onSelectPart={(partId) => {
                    setViewingDescription(false);
                    onUpdateProject({ ...project, activePartId: partId });
                  }}
                  onOpenSettings={onOpenSettings}
                  onOpenFinishModal={() => setFinishModalOpen(true)}
                  onOpenStitchGuide={onOpenStitchGuide}
                />
              ) : (
                <RoundTrackerView
                  part={activePart}
                  accentColor={project.accentColor}
                  hasPatternDoc={project.pattern.kind !== 'none'}
                  onSelectRound={handleSelectRound}
                  onUpdatePart={updateActivePart}
                  onCompletePiece={handleCompleteCurrentPiece}
                  onOpenImportModal={() => {
                    setImportSeedText('');
                    setImportSourceLabel(undefined);
                    setImportModalOpen(true);
                  }}
                  onSwitchToPattern={() => setTab('pattern')}
                  onOpenStitchGuide={(stitchId) => onOpenStitchGuide(stitchId)}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Persistent Thumb-Friendly Round Counter Dock */}
      {!viewingDescription && (
        <CounterDock
          part={activePart}
          accentColor={project.accentColor}
          showInstructionTicker={tab === 'pattern'}
          nextPartName={nextIncompletePart?.name}
          onChangeRound={handleSelectRound}
          onChangeStitchCounter={(count) =>
            updateActivePart({ ...activePart, stitchCounter: count })
          }
          onCompletePiece={handleCompleteCurrentPiece}
          onFinishAndNext={handleFinishAndNext}
          onFinishAndRestart={handleFinishAndRestart}
        />
      )}

      {/* Toast Notification (rendered inside FocusModeView when Focus Mode is open) */}
      {toast && !focusModeOpen && (
        <div className="toast-pill" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {/* Distraction-free Focus Mode */}
      {focusModeOpen && (
        <FocusModeView
          project={project}
          activePart={activePart}
          wakeLockActive={wakeLockActive}
          wakeLockEnabled={focusKeepAwake}
          onToggleWakeLock={toggleFocusWakeLock}
          onSelectPart={(partId) => onUpdateProject({ ...project, activePartId: partId })}
          onChangeRound={handleSelectRound}
          onChangeStitchCounter={(count) =>
            updateActivePart({ ...activePart, stitchCounter: count })
          }
          onTogglePartDone={() => updateActivePart(togglePartCompleted(activePart))}
          onCompletePiece={handleCompleteCurrentPiece}
          onFinishAndNext={handleFinishAndNext}
          onFinishAndRestart={handleFinishAndRestart}
          nextPartName={nextIncompletePart?.name}
          onSetCompletedRepeats={(nextCompleted) =>
            updateActivePart(setPartCompletedRepeats(activePart, nextCompleted))
          }
          onOpenStitchGuide={(stitchId) => onOpenStitchGuide(stitchId)}
          onNotify={showToast}
          toast={toast}
          onClose={() => setFocusModeOpen(false)}
        />
      )}

      {/* Modals */}
      <PartsSheetModal
        open={partsModalOpen}
        parts={project.parts}
        activePartId={activePart.id}
        onClose={() => setPartsModalOpen(false)}
        onSelectPart={(partId) => onUpdateProject({ ...project, activePartId: partId })}
        onUpdateParts={(nextParts, nextActiveId) =>
          onUpdateProject({
            ...project,
            parts: nextParts,
            activePartId: nextActiveId ?? project.activePartId,
          })
        }
      />

      <RoundImportModal
        open={importModalOpen}
        initialText={importSeedText}
        sourceLabel={importSourceLabel}
        activePartName={activePart.name}
        onReextractPdf={reextractPdfFn}
        onClose={() => setImportModalOpen(false)}
        onImportIntoCurrentPart={handleImportRoundsIntoActivePart}
        onImportSectionsAsParts={handleImportSectionsAsParts}
        onImportSuppliesOnly={handleImportSuppliesOnly}
      />

      <SuppliesSheetModal
        open={suppliesModalOpen}
        project={project}
        onClose={() => setSuppliesModalOpen(false)}
        onEditSupplies={onOpenSettings}
      />

      <FinishProjectModal
        open={finishModalOpen}
        project={project}
        onClose={() => setFinishModalOpen(false)}
        onConfirm={handleConfirmFinishProject}
      />
    </div>
  );
};
