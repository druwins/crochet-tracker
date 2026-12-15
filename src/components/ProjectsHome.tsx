import React, { useRef, useState } from 'react';
import {
  Archive,
  Award,
  BookMarked,
  BookOpen,
  CheckCircle2,
  FileText,
  FileUp,
  HelpCircle,
  Layers,
  Loader2,
  Moon,
  Play,
  Plus,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  formatFileSize,
  formatSuppliesSummary,
  getPartActivePieceNumber,
  getPartEffectiveTotalRounds,
  getPartOverallProgressPct,
  getPartRepeatCount,
  getProjectTimesMade,
  getRoundStepUnit,
  isPartCompleted,
  isProjectInactive,
  isValidRowRepeatRule,
  type CrochetProject,
  type LibraryDocument,
  type ThemePreference,
} from '../types';
import { PrivacyModal } from './PrivacyModal';

const COPYRIGHT_START_YEAR = 2026;

function getCopyrightYearRange(): string {
  const currentYear = new Date().getFullYear();
  return currentYear > COPYRIGHT_START_YEAR
    ? `${COPYRIGHT_START_YEAR}–${currentYear}`
    : String(COPYRIGHT_START_YEAR);
}

export type HomeTab = 'projects' | 'library';
export type ProjectStatusFilter = 'active' | 'inactive' | 'all';

interface ProjectsHomeProps {
  projects: CrochetProject[];
  libraryDocs: LibraryDocument[];
  activeTab: HomeTab;
  theme: ThemePreference;
  onChangeTab: (tab: HomeTab) => void;
  onToggleTheme: () => void;
  onOpenProject: (projectId: string) => void;
  onRestartProject: (project: CrochetProject) => void;
  onToggleProjectInactive: (project: CrochetProject) => void;
  onOpenLibraryDoc: (docId: string) => void;
  onAddLibraryFile: (file: File) => Promise<void>;
  onCreateProject: () => void;
  onLoadSampleProject: () => void;
  onOpenStitchGuide: () => void;
}

function formatRelativeDate(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const ProjectsHome: React.FC<ProjectsHomeProps> = ({
  projects,
  libraryDocs,
  activeTab,
  theme,
  onChangeTab,
  onToggleTheme,
  onOpenProject,
  onRestartProject,
  onToggleProjectInactive,
  onOpenLibraryDoc,
  onAddLibraryFile,
  onCreateProject,
  onLoadSampleProject,
  onOpenStitchGuide,
}) => {
  const libraryUploadRef = useRef<HTMLInputElement | null>(null);
  const [uploadingBook, setUploadingBook] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ProjectStatusFilter>('active');
  const copyrightYearRange = getCopyrightYearRange();

  const activeProjects = projects.filter((p) => !isProjectInactive(p));
  const inactiveProjects = projects.filter((p) => isProjectInactive(p));
  const visibleProjects =
    statusFilter === 'active'
      ? activeProjects
      : statusFilter === 'inactive'
        ? inactiveProjects
        : projects;

  const handleLibraryFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploadingBook(true);
    try {
      await onAddLibraryFile(file);
    } finally {
      setUploadingBook(false);
    }
  };

  return (
    <div className="home-shell">
      <header className="home-header">
        <div className="brand-block">
          <div className="brand-mark" aria-hidden="true">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={36} height={36} />
          </div>
          <div>
            <h1>LoopLine</h1>
            <p className="brand-tagline">Crochet rounds &amp; offline pattern library</p>
          </div>
        </div>

        <div className="inline-btns">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onOpenStitchGuide}
            title="Stitch Guide"
          >
            <HelpCircle size={16} />
            <span>Stitches</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Toggle color theme"
            title={`Theme: ${theme}`}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>

      {/* Primary Home Tabs: Projects vs Pattern Library */}
      <div className="home-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'projects'}
          className={activeTab === 'projects' ? 'is-active' : ''}
          onClick={() => onChangeTab('projects')}
        >
          <Layers size={16} />
          <span>Projects ({projects.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'library'}
          className={activeTab === 'library' ? 'is-active' : ''}
          onClick={() => onChangeTab('library')}
        >
          <BookMarked size={16} />
          <span>Pattern Library ({libraryDocs.length})</span>
        </button>
      </div>

      <input
        ref={libraryUploadRef}
        type="file"
        accept=".pdf,.epub,.txt,.md,application/pdf,application/epub+zip,image/*"
        hidden
        onChange={(e) => {
          void handleLibraryFileChange(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <main className="home-content">
        {activeTab === 'projects' ? (
          projects.length === 0 ? (
            <section className="home-empty">
              <div className="empty-yarn-badge" aria-hidden="true">
                <BookOpen size={34} />
              </div>
              <h2>Ready for your next stitch?</h2>
              <p>
                Add your <strong>PDF or EPUB pattern books</strong> once to your Pattern Library,
                then start as many crochet projects from them as you like—each linked right to its
                own chapter or page.
              </p>
              <div className="home-empty-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  disabled={uploadingBook}
                  onClick={() => libraryUploadRef.current?.click()}
                >
                  {uploadingBook ? <Loader2 size={19} className="spin" /> : <FileUp size={19} />}
                  Add Pattern Book (PDF / EPUB)
                </button>
                <button type="button" className="btn btn-secondary" onClick={onCreateProject}>
                  <Plus size={18} />
                  New Project Directly
                </button>
                <button type="button" className="btn btn-ghost" onClick={onLoadSampleProject}>
                  <Sparkles size={16} />
                  Try Sample Bear Project
                </button>
              </div>
            </section>
          ) : (
            <>
              <div className="home-section-head">
                <div className="home-filter-group" role="tablist" aria-label="Filter projects by status">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === 'active'}
                    className={`home-filter-pill ${statusFilter === 'active' ? 'is-active' : ''}`}
                    onClick={() => setStatusFilter('active')}
                  >
                    Active ({activeProjects.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === 'inactive'}
                    className={`home-filter-pill ${statusFilter === 'inactive' ? 'is-active' : ''}`}
                    onClick={() => setStatusFilter('inactive')}
                  >
                    Inactive ({inactiveProjects.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === 'all'}
                    className={`home-filter-pill ${statusFilter === 'all' ? 'is-active' : ''}`}
                    onClick={() => setStatusFilter('all')}
                  >
                    All ({projects.length})
                  </button>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={onCreateProject}>
                  <Plus size={16} />
                  New Project
                </button>
              </div>

              {visibleProjects.length === 0 ? (
                <section className="home-filter-empty">
                  {statusFilter === 'active' ? (
                    <>
                      <h3>No active projects right now</h3>
                      <p className="muted-note">
                        All {inactiveProjects.length}{' '}
                        {inactiveProjects.length === 1 ? 'project is' : 'projects are'} currently
                        marked Inactive. Restart one anytime or start something new.
                      </p>
                      <div className="home-filter-empty-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setStatusFilter('inactive')}
                        >
                          <Archive size={15} />
                          View Inactive ({inactiveProjects.length})
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={onCreateProject}
                        >
                          <Plus size={15} />
                          New Project
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <h3>No inactive projects</h3>
                      <p className="muted-note">
                        When you finish or pause a project, mark it Inactive to keep your Active
                        list tidy while saving it for future restarts.
                      </p>
                    </>
                  )}
                </section>
              ) : (
                <div className="project-grid">
                  {visibleProjects.map((project) => {
                    const activePart =
                      project.parts.find((p) => p.id === project.activePartId) ?? project.parts[0];
                    const doneParts = project.parts.filter((p) => isPartCompleted(p)).length;
                    const effectiveTotal = activePart
                      ? getPartEffectiveTotalRounds(activePart)
                      : 0;
                    const hasRowLoop = activePart
                      ? isValidRowRepeatRule(activePart.rowRepeat, activePart.rounds)
                      : false;
                    const stepUnitCap =
                      getRoundStepUnit(activePart?.rounds[0]?.label) === 'row' ? 'Row' : 'Round';
                    const repeatCount = activePart ? getPartRepeatCount(activePart) : 1;
                    const activePiece = activePart ? getPartActivePieceNumber(activePart) : 1;
                    const activeDone = activePart ? isPartCompleted(activePart) : false;
                    const pct = activePart ? getPartOverallProgressPct(activePart) : null;
                    const timesMade = getProjectTimesMade(project);
                    const inactive = isProjectInactive(project);

                    return (
                      <div
                        key={project.id}
                        className={`project-card ${inactive ? 'is-inactive' : ''}`}
                        style={{ '--project-accent': project.accentColor } as React.CSSProperties}
                      >
                        <div className="project-card-accent" aria-hidden="true" />
                        <div className="project-card-body">
                          <button
                            type="button"
                            className="project-card-main-btn"
                            onClick={() => onOpenProject(project.id)}
                          >
                            <div className="project-card-top">
                              <h3>{project.name}</h3>
                              <div className="project-card-badges">
                                {timesMade > 0 && (
                                  <span
                                    className="made-count-badge"
                                    title={`Completed ${timesMade} ${timesMade === 1 ? 'time' : 'times'}`}
                                  >
                                    <Award size={11} aria-hidden="true" />
                                    Made {timesMade}×
                                  </span>
                                )}
                                {inactive && (
                                  <span className="inactive-badge">
                                    <Archive size={11} aria-hidden="true" />
                                    Inactive
                                  </span>
                                )}
                                {project.pattern.kind !== 'none' && (
                                  <span className="pattern-badge">
                                    <FileText size={12} />
                                    {project.pattern.kind.toUpperCase()}
                                  </span>
                                )}
                              </div>
                            </div>

                            {project.pattern.libraryTitle && (
                              <p className="project-card-book">
                                <BookMarked size={12} />
                                <span>
                                  {project.pattern.libraryTitle}
                                  {project.pattern.range?.label
                                    ? ` · ${project.pattern.range.label}`
                                    : ''}
                                </span>
                              </p>
                            )}

                            {formatSuppliesSummary(project) && (
                              <p className="project-card-specs">{formatSuppliesSummary(project)}</p>
                            )}

                            {activePart && (
                              <div className="project-card-status">
                                <span className="status-part-name">
                                  {repeatCount > 1 ? (
                                    activeDone ? (
                                      <>
                                        {activePart.name}: <strong>All {repeatCount} done</strong>
                                      </>
                                    ) : (
                                      <>
                                        {activePart.name} (#{activePiece}/{repeatCount}):{' '}
                                        <strong>
                                          {stepUnitCap} {activePart.currentRound}
                                        </strong>
                                        {effectiveTotal !== null && effectiveTotal > 0
                                          ? ` / ${effectiveTotal}`
                                          : hasRowLoop
                                            ? ' ↻'
                                            : ''}
                                      </>
                                    )
                                  ) : (
                                    <>
                                      {activePart.name}:{' '}
                                      <strong>
                                        {stepUnitCap} {activePart.currentRound}
                                      </strong>
                                      {effectiveTotal !== null && effectiveTotal > 0
                                        ? ` / ${effectiveTotal}`
                                        : hasRowLoop
                                          ? ' ↻'
                                          : ''}
                                    </>
                                  )}
                                </span>
                                {project.parts.length > 1 && (
                                  <span className="status-parts-summary">
                                    {doneParts === project.parts.length ? (
                                      <CheckCircle2 size={13} className="done-icon" />
                                    ) : null}
                                    {doneParts}/{project.parts.length} parts
                                  </span>
                                )}
                              </div>
                            )}

                            {pct !== null && (
                              <div className="card-progress-track" aria-hidden="true">
                                <div className="card-progress-fill" style={{ width: `${pct}%` }} />
                              </div>
                            )}
                          </button>

                          <div className="project-card-footer">
                            <span className="project-card-footer-meta">
                              {inactive
                                ? `Inactive · ${formatRelativeDate(project.updatedAt)}`
                                : project.patternPosition.label
                                  ? `Saved at ${project.patternPosition.label}`
                                  : formatRelativeDate(project.updatedAt)}
                            </span>
                            <div className="project-card-footer-actions">
                              {inactive ? (
                                <button
                                  type="button"
                                  className="card-quick-action is-restart"
                                  title="Mark active and start working on this project again"
                                  onClick={() => onRestartProject(project)}
                                >
                                  <Play size={12} aria-hidden="true" />
                                  <span>Restart</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="card-quick-action"
                                  title="Move to Inactive projects"
                                  aria-label={`Mark ${project.name} inactive`}
                                  onClick={() => onToggleProjectInactive(project)}
                                >
                                  <Archive size={12} aria-hidden="true" />
                                  <span>Pause</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )
        ) : /* Pattern Library Tab */
        libraryDocs.length === 0 ? (
          <section className="home-empty">
            <div className="empty-yarn-badge" aria-hidden="true">
              <BookMarked size={34} />
            </div>
            <h2>Your Pattern Library</h2>
            <p>
              Upload a crochet book or pattern bundle (<strong>EPUB</strong> or <strong>PDF</strong>)
              from Google Drive once. Open it anytime to browse chapters or pages and tap{' '}
              <strong>Start Project Here</strong> without duplicating the file.
            </p>
            <div className="home-empty-actions">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={uploadingBook}
                onClick={() => libraryUploadRef.current?.click()}
              >
                {uploadingBook ? <Loader2 size={19} className="spin" /> : <FileUp size={19} />}
                {uploadingBook ? 'Importing book…' : 'Add Book or Collection'}
              </button>
            </div>
          </section>
        ) : (
          <>
            <div className="home-section-head">
              <h2>Books &amp; Collections</h2>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={uploadingBook}
                onClick={() => libraryUploadRef.current?.click()}
              >
                {uploadingBook ? <Loader2 size={15} className="spin" /> : <FileUp size={15} />}
                Add Book
              </button>
            </div>

            <div className="project-grid">
              {libraryDocs.map((doc) => {
                const usedCount = projects.filter((p) => p.pattern.libraryDocId === doc.id).length;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    className="library-card"
                    onClick={() => onOpenLibraryDoc(doc.id)}
                  >
                    <div className="library-card-spine" aria-hidden="true">
                      <BookOpen size={20} />
                    </div>
                    <div className="library-card-body">
                      <div className="project-card-top">
                        <h3>{doc.title}</h3>
                        <span className="pattern-badge">{doc.kind.toUpperCase()}</span>
                      </div>
                      {doc.author && <p className="project-card-specs">{doc.author}</p>}
                      <div className="library-card-meta">
                        <span>
                          {[
                            doc.pageCount
                              ? `${doc.pageCount} ${doc.kind === 'epub' ? 'chapters' : 'pages'}`
                              : null,
                            formatFileSize(doc.fileSize),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                        <span className="library-usage-pill">
                          {usedCount === 0
                            ? 'Browse & start'
                            : `${usedCount} ${usedCount === 1 ? 'project' : 'projects'}`}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </main>

      <footer className="home-footer">
        <p className="home-footer-line">
          <span>&copy; {copyrightYearRange} Brian Amelio. All rights reserved.</span>
          <span className="home-footer-sep" aria-hidden="true">
            &middot;
          </span>
          <button
            type="button"
            className="footer-link-btn"
            onClick={() => setPrivacyOpen(true)}
          >
            Privacy
          </button>
        </p>
      </footer>

      <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
};
