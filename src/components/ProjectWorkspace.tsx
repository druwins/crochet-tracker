import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Columns2,
  HelpCircle,
  ListChecks,
  Palette,
  Plus,
  Settings,
  Sun,
} from 'lucide-react';
import {
  createId,
  formatSuppliesSummary,
  type CrochetProject,
  type PatternBookmark,
  type PatternRange,
  type ProjectPart,
  type WorkspaceTab,
} from '../types';
import type { ParsedSection } from '../lib/patternParser';
import type { PdfExtractMode } from '../lib/pdfLayout';
import { RoundTrackerView } from './RoundTrackerView';
import { PatternViewer } from './PatternViewer';
import { CounterDock } from './CounterDock';
import { PartsSheetModal } from './PartsSheetModal';
import { RoundImportModal } from './RoundImportModal';
import { SuppliesSheetModal } from './SuppliesSheetModal';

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
  const [partsModalOpen, setPartsModalOpen] = useState(false);
  const [suppliesModalOpen, setSuppliesModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importSeedText, setImportSeedText] = useState('');
  const [importSourceLabel, setImportSourceLabel] = useState<string | undefined>(undefined);
  const [reextractPdfFn, setReextractPdfFn] = useState<
    ((mode: PdfExtractMode) => Promise<string>) | undefined
  >(undefined);
  const [toast, setToast] = useState<string | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const activePart =
    project.parts.find((p) => p.id === project.activePartId) ?? project.parts[0];

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2400);
  };

  // Optional Screen Wake Lock so phone doesn't sleep mid-round
  const toggleWakeLock = async () => {
    if (!('wakeLock' in navigator)) {
      showToast('Screen Wake Lock is not supported in this browser.');
      return;
    }
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        setWakeLockActive(false);
        showToast('Screen auto-lock restored');
      } else {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
        setWakeLockActive(true);
        wakeLockRef.current.addEventListener('release', () => {
          setWakeLockActive(false);
          wakeLockRef.current = null;
        });
        showToast('Screen will stay awake while crocheting');
      }
    } catch {
      showToast('Could not keep screen awake.');
    }
  };

  useEffect(() => {
    return () => {
      wakeLockRef.current?.release().catch(() => {});
    };
  }, []);

  const updateActivePart = (updatedPart: ProjectPart) => {
    onUpdateProject({
      ...project,
      parts: project.parts.map((p) => (p.id === updatedPart.id ? updatedPart : p)),
    });
  };

  const handleSelectRound = (nextRound: number) => {
    const safe = Math.max(1, nextRound);
    updateActivePart({
      ...activePart,
      currentRound: safe,
      stitchCounter: 0,
    });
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

  const handleImportRoundsIntoActivePart = (
    rounds: ProjectPart['rounds'],
    mode: 'replace' | 'append'
  ) => {
    const nextRounds = mode === 'append' ? [...activePart.rounds, ...rounds] : rounds;
    updateActivePart({
      ...activePart,
      rounds: nextRounds,
      currentRound: mode === 'replace' ? (nextRounds[0]?.number ?? 1) : activePart.currentRound,
    });
    setTab('rounds');
    showToast(`Saved ${rounds.length} rounds to "${activePart.name}"`);
  };

  const handleImportSectionsAsParts = (sections: ParsedSection[]) => {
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
          nextParts[i] = { ...existing, rounds: sec.rounds };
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
        };
        nextParts.push(created);
        if (idx === 0) firstImportedId = created.id;
      }
    });

    onUpdateProject({
      ...project,
      parts: nextParts,
      activePartId: firstImportedId,
    });
    setTab('rounds');
    showToast(`Imported ${sections.length} parts`);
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
            className={`icon-btn ${wakeLockActive ? 'is-active' : ''}`}
            aria-label="Keep screen awake"
            title={wakeLockActive ? 'Screen wake lock ON' : 'Keep screen awake while crocheting'}
            onClick={toggleWakeLock}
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
      <div className="parts-strip" role="tablist" aria-label="Project parts">
        <div className="parts-scroll">
          {project.parts.map((part) => {
            const isSelected = part.id === activePart.id;
            return (
              <button
                key={part.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`part-pill ${isSelected ? 'is-selected' : ''} ${part.completed ? 'is-done' : ''}`}
                onClick={() =>
                  onUpdateProject({
                    ...project,
                    activePartId: part.id,
                  })
                }
              >
                {part.completed && <CheckCircle2 size={13} />}
                <span>{part.name}</span>
                <span className="part-pill-count">
                  R{part.currentRound}
                  {part.rounds.length > 0 ? `/${part.rounds.length}` : ''}
                </span>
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

      {/* Mode Switcher: Rounds | Split | Pattern */}
      <div className="mode-bar">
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
      </div>

      {/* Main Content Area */}
      <main className={`workspace-body mode-${tab}`}>
        {tab === 'rounds' && (
          <RoundTrackerView
            part={activePart}
            accentColor={project.accentColor}
            hasPatternDoc={project.pattern.kind !== 'none'}
            onSelectRound={handleSelectRound}
            onUpdatePart={updateActivePart}
            onOpenImportModal={() => {
              setImportSeedText('');
              setImportSourceLabel(undefined);
              setReextractPdfFn(undefined);
              setImportModalOpen(true);
            }}
            onSwitchToPattern={() => setTab('pattern')}
            onOpenStitchGuide={(stitchId) => onOpenStitchGuide(stitchId)}
          />
        )}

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
              <RoundTrackerView
                part={activePart}
                accentColor={project.accentColor}
                hasPatternDoc={project.pattern.kind !== 'none'}
                onSelectRound={handleSelectRound}
                onUpdatePart={updateActivePart}
                onOpenImportModal={() => {
                  setImportSeedText('');
                  setImportSourceLabel(undefined);
                  setImportModalOpen(true);
                }}
                onSwitchToPattern={() => setTab('pattern')}
              />
            </div>
          </div>
        )}
      </main>

      {/* Persistent Thumb-Friendly Round Counter Dock */}
      <CounterDock
        part={activePart}
        accentColor={project.accentColor}
        showInstructionTicker={tab === 'pattern'}
        onChangeRound={handleSelectRound}
        onChangeStitchCounter={(count) =>
          updateActivePart({ ...activePart, stitchCounter: count })
        }
      />

      {/* Toast Notification */}
      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          {toast}
        </div>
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
      />

      <SuppliesSheetModal
        open={suppliesModalOpen}
        project={project}
        onClose={() => setSuppliesModalOpen(false)}
        onEditSupplies={onOpenSettings}
      />
    </div>
  );
};
