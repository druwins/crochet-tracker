import React, { useEffect, useState } from 'react';
import {
  Archive,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Edit3,
  ExternalLink,
  FileText,
  HelpCircle,
  Layers,
  Minus,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Repeat2,
  RotateCcw,
  Settings,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  MAX_PROJECT_TIMES_MADE,
  formatRowRepeatRange,
  getPartCompletedRepeats,
  getPartEffectiveTotalRounds,
  getPartRepeatCount,
  getProjectHooks,
  getProjectTimesMade,
  getProjectYarns,
  getRoundStepUnit,
  hasAnyProjectProgress,
  isPartCompleted,
  isProjectInactive,
  isValidRowRepeatRule,
  resetProjectProgress,
  type CrochetProject,
  type PatternAbbreviation,
} from '../types';
import { findMatchingStitches } from '../data/stitchGuide';

interface ProjectDescriptionViewProps {
  project: CrochetProject;
  onUpdateProject: (updated: CrochetProject) => void;
  onSelectPart: (partId: string) => void;
  onOpenSettings: () => void;
  onOpenFinishModal: () => void;
  onOpenStitchGuide: (stitchId?: string) => void;
}

function isSafeHttpUrl(url?: string): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const ProjectDescriptionView: React.FC<ProjectDescriptionViewProps> = ({
  project,
  onUpdateProject,
  onSelectPart,
  onOpenSettings,
  onOpenFinishModal,
  onOpenStitchGuide,
}) => {
  const hooks = getProjectHooks(project);
  const yarns = getProjectYarns(project);
  const abbreviations = project.abbreviations ?? [];
  const timesMade = getProjectTimesMade(project);
  const inactive = isProjectInactive(project);
  const hasProgress = hasAnyProjectProgress(project);

  const [editingNotes, setEditingNotes] = useState(false);
  const [draftNotes, setDraftNotes] = useState(project.notes || '');
  const [addingAbbr, setAddingAbbr] = useState(false);
  const [newAbbr, setNewAbbr] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setDraftNotes(project.notes || '');
    setEditingNotes(false);
    setConfirmReset(false);
  }, [project.id, project.notes]);

  const completedPartsCount = project.parts.filter((p) => isPartCompleted(p)).length;

  const handleAdjustTimesMade = (delta: number) => {
    const next = Math.max(0, Math.min(MAX_PROJECT_TIMES_MADE, timesMade + delta));
    onUpdateProject({
      ...project,
      timesMade: next > 0 ? next : undefined,
      ...(delta > 0 ? { lastMadeAt: Date.now() } : {}),
    });
  };

  const handleToggleInactive = () => {
    onUpdateProject({
      ...project,
      inactive: !inactive,
    });
  };

  const handleResetProgress = () => {
    onUpdateProject(resetProjectProgress(project));
    setConfirmReset(false);
  };

  const handleSaveNotes = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProject({
      ...project,
      notes: draftNotes.trim() || undefined,
    });
    setEditingNotes(false);
  };

  const handleAddAbbreviation = (e: React.FormEvent) => {
    e.preventDefault();
    const abbr = newAbbr.trim();
    const meaning = newMeaning.trim();
    if (!abbr || !meaning) return;

    const existing = project.abbreviations ?? [];
    const next: PatternAbbreviation[] = [
      ...existing.filter((item) => item.abbr.toLowerCase() !== abbr.toLowerCase()),
      { abbr, meaning },
    ];
    onUpdateProject({
      ...project,
      abbreviations: next,
    });
    setNewAbbr('');
    setNewMeaning('');
    setAddingAbbr(false);
  };

  const handleRemoveAbbreviation = (abbrToRemove: string) => {
    const next = (project.abbreviations ?? []).filter(
      (item) => item.abbr.toLowerCase() !== abbrToRemove.toLowerCase()
    );
    onUpdateProject({
      ...project,
      abbreviations: next.length > 0 ? next : undefined,
    });
  };

  return (
    <div
      className="description-view"
      style={{ '--project-accent': project.accentColor } as React.CSSProperties}
    >
      {/* Project Header Summary Card */}
      <section className="description-card description-hero-card">
        <div className="description-hero-top">
          <div className="description-hero-title">
            <span className="description-eyebrow">
              <FileText size={13} aria-hidden="true" />
              Project Description
            </span>
            <h2>{project.name}</h2>
            <p className="description-hero-meta">
              {completedPartsCount} of {project.parts.length}{' '}
              {project.parts.length === 1 ? 'part' : 'parts'} complete
              {project.pattern.kind !== 'none' && (
                <>
                  {' · '}
                  {project.pattern.libraryTitle ||
                    project.pattern.fileName ||
                    `${project.pattern.kind.toUpperCase()} pattern`}
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenSettings}
          >
            <Settings size={14} />
            Edit Settings
          </button>
        </div>

        {/* Status, Times Made & Project Lifecycle Actions */}
        <div className="description-lifecycle-row">
          <div className="lifecycle-stat-group">
            <span className={`project-status-pill ${inactive ? 'is-inactive' : 'is-active'}`}>
              {inactive ? (
                <>
                  <Archive size={12} aria-hidden="true" />
                  Inactive
                </>
              ) : (
                <>
                  <Play size={11} aria-hidden="true" />
                  Active
                </>
              )}
            </span>

            <div className="made-stepper" role="group" aria-label="Times made counter">
              <Award size={13} className="accent-icon" aria-hidden="true" />
              <span className="made-stepper-label">Made</span>
              <button
                type="button"
                className="repeat-step-btn"
                aria-label="Decrease times made"
                disabled={timesMade <= 0}
                onClick={() => handleAdjustTimesMade(-1)}
              >
                <Minus size={12} />
              </button>
              <strong className="made-stepper-val">{timesMade}×</strong>
              <button
                type="button"
                className="repeat-step-btn"
                aria-label="Increase times made"
                disabled={timesMade >= MAX_PROJECT_TIMES_MADE}
                onClick={() => handleAdjustTimesMade(1)}
              >
                <Plus size={12} />
              </button>
            </div>
          </div>

          <div className="lifecycle-action-group">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onOpenFinishModal}
            >
              <CheckCircle2 size={14} />
              Finish Project
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleToggleInactive}
              title={
                inactive
                  ? 'Move back to Active projects'
                  : 'Mark as Inactive (hide from Active projects)'
              }
            >
              {inactive ? <Play size={13} /> : <Archive size={13} />}
              {inactive ? 'Set Active' : 'Set Inactive'}
            </button>
            {hasProgress &&
              (confirmReset ? (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={handleResetProgress}
                >
                  Confirm Reset
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmReset(true)}
                  title="Reset all parts back to Row/Round 1"
                >
                  <RotateCcw size={13} />
                  Reset Progress
                </button>
              ))}
          </div>
        </div>
      </section>

      {/* Hooks & Yarns Grid */}
      <div className="description-supplies-grid">
        <section className="description-card">
          <div className="description-card-head">
            <h3 className="supplies-view-heading">
              <Wrench size={15} className="accent-icon" aria-hidden="true" />
              Hooks {hooks.length > 0 ? `(${hooks.length})` : ''}
            </h3>
            <button
              type="button"
              className="btn-link-inline"
              onClick={onOpenSettings}
            >
              Edit
            </button>
          </div>
          {hooks.length === 0 ? (
            <p className="muted-note">No hooks recorded yet.</p>
          ) : (
            <ul className="supplies-view-list">
              {hooks.map((hook) => (
                <li key={hook.id} className="supply-view-item">
                  <strong>{hook.size}</strong>
                  {hook.note && <span className="supply-sub-note">{hook.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="description-card">
          <div className="description-card-head">
            <h3 className="supplies-view-heading">
              <Palette size={15} className="accent-icon" aria-hidden="true" />
              Yarns {yarns.length > 0 ? `(${yarns.length})` : ''}
            </h3>
            <button
              type="button"
              className="btn-link-inline"
              onClick={onOpenSettings}
            >
              Edit
            </button>
          </div>
          {yarns.length === 0 ? (
            <p className="muted-note">No yarns recorded yet.</p>
          ) : (
            <ul className="supplies-view-list">
              {yarns.map((yarn) => (
                <li key={yarn.id} className="supply-view-item is-yarn">
                  <div className="supply-yarn-top">
                    <div className="supply-yarn-title-wrap">
                      <strong>{yarn.color || yarn.name || 'Yarn'}</strong>
                      {yarn.color && yarn.name && (
                        <span className="supply-sub-note">{yarn.name}</span>
                      )}
                    </div>
                    {isSafeHttpUrl(yarn.url) && (
                      <a
                        href={yarn.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="supply-yarn-link"
                        title="Open yarn link"
                      >
                        <ExternalLink size={13} aria-hidden="true" />
                        <span>Link</span>
                      </a>
                    )}
                  </div>
                  {(yarn.weight || yarn.material) && (
                    <div className="supply-tags">
                      {yarn.weight && <span className="supply-tag">{yarn.weight}</span>}
                      {yarn.material && <span className="supply-tag">{yarn.material}</span>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Notes, Gauge & Other Materials */}
      <section className="description-card">
        <div className="description-card-head">
          <h3 className="supplies-view-heading">
            <FileText size={15} className="accent-icon" aria-hidden="true" />
            Notes, Gauge &amp; Materials
          </h3>
          {!editingNotes && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setDraftNotes(project.notes || '');
                setEditingNotes(true);
              }}
            >
              <Edit3 size={13} />
              {project.notes ? 'Edit' : 'Add Notes'}
            </button>
          )}
        </div>

        {editingNotes ? (
          <form className="description-inline-form" onSubmit={handleSaveNotes}>
            <textarea
              className="text-input"
              rows={4}
              placeholder="Target size, gauge, safety eye sizes, notions, yarn notes…"
              value={draftNotes}
              onChange={(e) => setDraftNotes(e.target.value)}
              autoFocus
            />
            <div className="inline-round-form-row">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setDraftNotes(project.notes || '');
                  setEditingNotes(false);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Save Notes
              </button>
            </div>
          </form>
        ) : project.notes ? (
          <p className="supplies-notes-body">{project.notes}</p>
        ) : (
          <p className="muted-note">
            No project notes, gauge, or extra materials recorded yet.
          </p>
        )}
      </section>

      {/* Stitch Abbreviations */}
      <section className="description-card">
        <div className="description-card-head">
          <h3 className="supplies-view-heading">
            <BookOpen size={15} className="accent-icon" aria-hidden="true" />
            Stitch Abbreviations {abbreviations.length > 0 ? `(${abbreviations.length})` : ''}
          </h3>
          <div className="inline-btns">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setAddingAbbr((v) => !v)}
            >
              <Plus size={14} />
              Add
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenStitchGuide()}
              title="Open full Stitch Guide"
            >
              <HelpCircle size={14} />
              Guide
            </button>
          </div>
        </div>

        {addingAbbr && (
          <form className="description-abbr-form" onSubmit={handleAddAbbreviation}>
            <input
              type="text"
              className="text-input abbr-code-input"
              placeholder="e.g. sc"
              aria-label="Abbreviation"
              value={newAbbr}
              onChange={(e) => setNewAbbr(e.target.value)}
              autoFocus
            />
            <input
              type="text"
              className="text-input"
              placeholder="Meaning (e.g. single crochet)"
              aria-label="Meaning"
              value={newMeaning}
              onChange={(e) => setNewMeaning(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={!newAbbr.trim() || !newMeaning.trim()}
            >
              Add
            </button>
          </form>
        )}

        {abbreviations.length === 0 ? (
          <p className="muted-note">
            No pattern abbreviations saved yet. Importing a pattern with an Abbreviations section populates this automatically.
          </p>
        ) : (
          <dl className="abbr-list">
            {abbreviations.map((item) => {
              const guideMatch = findMatchingStitches(item.abbr)[0];
              return (
                <div key={item.abbr} className="abbr-row">
                  <dt className="abbr-term">
                    {guideMatch ? (
                      <button
                        type="button"
                        className="abbr-guide-btn"
                        title={`Open Stitch Guide for ${guideMatch.name}`}
                        onClick={() => onOpenStitchGuide(guideMatch.id)}
                      >
                        <span>{item.abbr}</span>
                        <HelpCircle size={12} aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="abbr-code-pill">{item.abbr}</span>
                    )}
                  </dt>
                  <dd className="abbr-meaning">{item.meaning}</dd>
                  <button
                    type="button"
                    className="icon-btn subtle danger-text"
                    aria-label={`Remove ${item.abbr}`}
                    onClick={() => handleRemoveAbbreviation(item.abbr)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </dl>
        )}
      </section>

      {/* Parts Overview Quick-Jump */}
      <section className="description-card">
        <div className="description-card-head">
          <h3 className="supplies-view-heading">
            <Layers size={15} className="accent-icon" aria-hidden="true" />
            Parts ({project.parts.length})
          </h3>
        </div>
        <div className="description-parts-list">
          {project.parts.map((part) => {
            const done = isPartCompleted(part);
            const repeatCount = getPartRepeatCount(part);
            const completedRepeats = getPartCompletedRepeats(part);
            const effectiveTotal = getPartEffectiveTotalRounds(part);
            const validLoop = isValidRowRepeatRule(part.rowRepeat, part.rounds)
              ? part.rowRepeat
              : undefined;
            const unit = getRoundStepUnit(part.rounds[0]?.label);

            return (
              <button
                key={part.id}
                type="button"
                className={`description-part-row ${done ? 'is-done' : ''}`}
                onClick={() => onSelectPart(part.id)}
              >
                <span className="description-part-main">
                  {done && <CheckCircle2 size={15} className="done-icon" aria-hidden="true" />}
                  <strong className="description-part-name">{part.name}</strong>
                  {repeatCount > 1 && (
                    <span className="description-part-chip">
                      <Repeat2 size={11} aria-hidden="true" />
                      {completedRepeats}/{repeatCount}
                    </span>
                  )}
                  {validLoop && (
                    <span className="description-part-chip is-loop">
                      <RefreshCw size={11} aria-hidden="true" />
                      {formatRowRepeatRange(validLoop, unit)}
                    </span>
                  )}
                </span>
                <span className="description-part-right">
                  <span className="description-part-progress">
                    R{part.currentRound}
                    {effectiveTotal !== null && effectiveTotal > 0 ? `/${effectiveTotal}` : validLoop ? ' ↻' : ''}
                  </span>
                  <ChevronRight size={15} aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
