import React, { useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  FileText,
  FileUp,
  HelpCircle,
  Layers,
  Loader2,
  Moon,
  Plus,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  formatFileSize,
  formatSuppliesSummary,
  getPartActivePieceNumber,
  getPartOverallProgressPct,
  getPartRepeatCount,
  isPartCompleted,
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

interface ProjectsHomeProps {
  projects: CrochetProject[];
  libraryDocs: LibraryDocument[];
  activeTab: HomeTab;
  theme: ThemePreference;
  onChangeTab: (tab: HomeTab) => void;
  onToggleTheme: () => void;
  onOpenProject: (projectId: string) => void;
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
  onOpenLibraryDoc,
  onAddLibraryFile,
  onCreateProject,
  onLoadSampleProject,
  onOpenStitchGuide,
}) => {
  const libraryUploadRef = useRef<HTMLInputElement | null>(null);
  const [uploadingBook, setUploadingBook] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const copyrightYearRange = getCopyrightYearRange();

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
                <h2>Active Projects</h2>
                <button type="button" className="btn btn-primary btn-sm" onClick={onCreateProject}>
                  <Plus size={16} />
                  New Project
                </button>
              </div>

              <div className="project-grid">
                {projects.map((project) => {
                  const activePart =
                    project.parts.find((p) => p.id === project.activePartId) ?? project.parts[0];
                  const doneParts = project.parts.filter((p) => isPartCompleted(p)).length;
                  const totalRounds = activePart?.rounds.length ?? 0;
                  const repeatCount = activePart ? getPartRepeatCount(activePart) : 1;
                  const activePiece = activePart ? getPartActivePieceNumber(activePart) : 1;
                  const activeDone = activePart ? isPartCompleted(activePart) : false;
                  const pct = activePart ? getPartOverallProgressPct(activePart) : null;

                  return (
                    <button
                      key={project.id}
                      type="button"
                      className="project-card"
                      style={{ '--project-accent': project.accentColor } as React.CSSProperties}
                      onClick={() => onOpenProject(project.id)}
                    >
                      <div className="project-card-accent" aria-hidden="true" />
                      <div className="project-card-body">
                        <div className="project-card-top">
                          <h3>{project.name}</h3>
                          {project.pattern.kind !== 'none' && (
                            <span className="pattern-badge">
                              <FileText size={12} />
                              {project.pattern.kind.toUpperCase()}
                            </span>
                          )}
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
                                    <strong>Round {activePart.currentRound}</strong>
                                    {totalRounds > 0 ? ` / ${totalRounds}` : ''}
                                  </>
                                )
                              ) : (
                                <>
                                  {activePart.name}: <strong>Round {activePart.currentRound}</strong>
                                  {totalRounds > 0 ? ` / ${totalRounds}` : ''}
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

                        <div className="project-card-footer">
                          <span>
                            {project.patternPosition.label
                              ? `Saved at ${project.patternPosition.label}`
                              : 'Tap to continue'}
                          </span>
                          <span>{formatRelativeDate(project.updatedAt)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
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
