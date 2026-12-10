import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  List,
  Loader2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { CrochetProject, LibraryDocument, PatternRange } from '../types';
import { getPatternFile } from '../lib/db';
import { extractPdfPagesText, loadPdfDocument } from '../lib/pdfEngine';
import { parseEpubBlob, renderEpubChapter, type ParsedEpub } from '../lib/epubEngine';

export interface StartProjectFromLibraryPayload {
  doc: LibraryDocument;
  suggestedName: string;
  range: PatternRange;
  extractedText?: string;
}

interface LibraryDocViewerProps {
  doc: LibraryDocument;
  linkedProjects: CrochetProject[];
  onBack: () => void;
  onOpenProject: (projectId: string) => void;
  onStartProjectHere: (payload: StartProjectFromLibraryPayload) => void;
  onDeleteDocument: (doc: LibraryDocument) => Promise<void>;
}

export const LibraryDocViewer: React.FC<LibraryDocViewerProps> = ({
  doc,
  linkedProjects,
  onBack,
  onOpenProject,
  onStartProjectHere,
  onDeleteDocument,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const epubUrlsRef = useRef<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // PDF state
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfPageCount, setPdfPageCount] = useState(doc.pageCount || 1);
  const [pdfEndPage, setPdfEndPage] = useState(1);
  const [pdfZoom, setPdfZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(360);

  // EPUB state
  const [epubData, setEpubData] = useState<ParsedEpub | null>(null);
  const [epubChapterIndex, setEpubChapterIndex] = useState(0);
  const [epubHtml, setEpubHtml] = useState('');
  const [epubPlainText, setEpubPlainText] = useState('');
  const [epubFontSize, setEpubFontSize] = useState(17);
  const [tocOpen, setTocOpen] = useState(false);

  // Image state
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 100) setContainerWidth(Math.floor(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc.id]);

  // Load document binary
  useEffect(() => {
    let cancelled = false;
    let activePdf: PDFDocumentProxy | null = null;
    let activeImg: string | null = null;

    const load = async () => {
      setError(null);
      setPdfDoc(null);
      setEpubData(null);
      setEpubHtml('');
      setImageUrl(null);

      if (doc.kind === 'text') return;
      if (!doc.fileId) {
        setError('File binary is missing from local storage.');
        return;
      }

      setLoading(true);
      try {
        const stored = await getPatternFile(doc.fileId);
        if (!stored) {
          if (!cancelled) setError('Could not find this file in local storage.');
          return;
        }

        if (doc.kind === 'pdf') {
          const loaded = await loadPdfDocument(stored.blob);
          if (cancelled) {
            loaded.destroy();
            return;
          }
          activePdf = loaded;
          setPdfDoc(loaded);
          setPdfPageCount(loaded.numPages);
          setPdfPage(1);
          setPdfEndPage(Math.min(loaded.numPages, 2));
        } else if (doc.kind === 'epub') {
          const parsed = await parseEpubBlob(stored.blob);
          if (cancelled) return;
          setEpubData(parsed);
          setEpubChapterIndex(0);
          // Open TOC immediately if it's a multi-chapter collection so picking a pattern is 1 tap!
          if (parsed.toc.length > 2) {
            setTocOpen(true);
          }
        } else if (doc.kind === 'image') {
          const url = URL.createObjectURL(stored.blob);
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          activeImg = url;
          setImageUrl(url);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to open collection.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
      if (activePdf) activePdf.destroy();
      if (activeImg) URL.revokeObjectURL(activeImg);
    };
  }, [doc.id, doc.fileId, doc.kind]);

  // Render PDF page
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    const draw = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
        const page = await pdfDoc.getPage(pdfPage);
        if (cancelled || !canvasRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = Math.max(0.5, (containerWidth - 20) / baseViewport.width);
        const cssScale = fitScale * pdfZoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const viewport = page.getViewport({ scale: cssScale * dpr });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(baseViewport.width * cssScale)}px`;
        canvas.style.height = `${Math.floor(baseViewport.height * cssScale)}px`;

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        if (err && typeof err === 'object' && 'name' in err && err.name === 'RenderingCancelledException') {
          return;
        }
        if (!cancelled) setError('Could not render this PDF page.');
      }
    };
    draw();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) renderTaskRef.current.cancel();
    };
  }, [pdfDoc, pdfPage, pdfZoom, containerWidth]);

  // Render EPUB chapter
  useEffect(() => {
    if (!epubData) return;
    let cancelled = false;
    const drawChapter = async () => {
      setLoading(true);
      try {
        const rendered = await renderEpubChapter(epubData, epubChapterIndex);
        if (cancelled) {
          rendered.objectUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }
        epubUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
        epubUrlsRef.current = rendered.objectUrls;
        setEpubHtml(rendered.html);
        setEpubPlainText(rendered.plainText);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not render chapter.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    drawChapter();
    return () => {
      cancelled = true;
    };
  }, [epubData, epubChapterIndex]);

  useEffect(() => {
    return () => {
      epubUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const goPdfPage = (next: number) => {
    const clamped = Math.max(1, Math.min(next, pdfPageCount));
    setPdfPage(clamped);
    setPdfEndPage(Math.min(pdfPageCount, Math.max(clamped, clamped + 1)));
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  const handleEpubLinkClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement).closest('a[data-epub-chapter]');
    if (!anchor || !epubData) return;
    e.preventDefault();
    const idx = Number(anchor.getAttribute('data-epub-chapter'));
    if (!Number.isNaN(idx)) {
      setEpubChapterIndex(Math.max(0, Math.min(idx, epubData.chapters.length - 1)));
    }
  };

  const handleStartHere = async () => {
    setStarting(true);
    try {
      if (doc.kind === 'epub' && epubData) {
        const ch = epubData.chapters[epubChapterIndex];
        const chTitle = ch?.title || `Section ${epubChapterIndex + 1}`;
        onStartProjectHere({
          doc,
          suggestedName: chTitle.startsWith('Section ') ? `${doc.title} — ${chTitle}` : chTitle,
          range: {
            epubChapterIndex,
            label: chTitle,
          },
          extractedText: epubPlainText,
        });
      } else if (doc.kind === 'pdf' && pdfDoc) {
        const safeEnd = Math.max(pdfPage, Math.min(pdfEndPage, pdfPageCount));
        const extractedText = await extractPdfPagesText(pdfDoc, pdfPage, safeEnd);
        const rangeLabel =
          safeEnd > pdfPage ? `Pages ${pdfPage}–${safeEnd}` : `Page ${pdfPage}`;
        onStartProjectHere({
          doc,
          suggestedName: `${doc.title} (p. ${pdfPage})`,
          range: {
            pdfStartPage: pdfPage,
            pdfEndPage: safeEnd,
            label: rangeLabel,
          },
          extractedText,
        });
      } else {
        onStartProjectHere({
          doc,
          suggestedName: doc.title,
          range: { label: doc.title },
          extractedText: doc.textContent,
        });
      }
    } finally {
      setStarting(false);
    }
  };

  const currentChapterTitle =
    epubData?.chapters[epubChapterIndex]?.title || `Section ${epubChapterIndex + 1}`;

  return (
    <div className="workspace-shell">
      {/* Header */}
      <header className="workspace-header">
        <button type="button" className="icon-btn" aria-label="Back to library" onClick={onBack}>
          <ArrowLeft size={21} />
        </button>

        <div className="workspace-title-block">
          <h1>{doc.title}</h1>
          <span className="workspace-meta">
            {[doc.kind.toUpperCase(), doc.author, doc.pageCount ? `${doc.pageCount} ${doc.kind === 'epub' ? 'chapters' : 'pages'}` : null]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>

        {confirmDelete ? (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={async () => {
              await onDeleteDocument(doc);
              onBack();
            }}
          >
            Confirm Delete
          </button>
        ) : (
          <button
            type="button"
            className="icon-btn danger-text"
            aria-label="Remove book from library"
            title="Delete from library"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={18} />
          </button>
        )}
      </header>

      {/* Linked projects strip if any already exist from this collection */}
      {linkedProjects.length > 0 && (
        <div className="library-linked-strip">
          <span className="library-linked-label">Your projects from this collection:</span>
          <div className="parts-scroll">
            {linkedProjects.map((proj) => {
              const part = proj.parts.find((p) => p.id === proj.activePartId) ?? proj.parts[0];
              return (
                <button
                  key={proj.id}
                  type="button"
                  className="part-pill"
                  onClick={() => onOpenProject(proj.id)}
                >
                  <span>{proj.name}</span>
                  {part && <span className="part-pill-count">R{part.currentRound}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Navigation Toolbar */}
      <div className="pattern-toolbar">
        <div className="toolbar-group">
          {doc.kind === 'pdf' && (
            <>
              <button
                type="button"
                className="icon-btn"
                aria-label="Previous page"
                disabled={pdfPage <= 1}
                onClick={() => goPdfPage(pdfPage - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <span className="page-indicator">
                <input
                  type="number"
                  min={1}
                  max={pdfPageCount}
                  value={pdfPage}
                  aria-label="Page number"
                  className="page-jump-input"
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!Number.isNaN(v)) goPdfPage(v);
                  }}
                />
                <span>/ {pdfPageCount}</span>
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Next page"
                disabled={pdfPage >= pdfPageCount}
                onClick={() => goPdfPage(pdfPage + 1)}
              >
                <ChevronRight size={18} />
              </button>
              <div className="zoom-controls">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Zoom out"
                  onClick={() => setPdfZoom((z) => Math.max(0.75, Math.round((z - 0.2) * 100) / 100))}
                >
                  <Minus size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Zoom in"
                  onClick={() => setPdfZoom((z) => Math.min(2.4, Math.round((z + 0.2) * 100) / 100))}
                >
                  <Plus size={15} />
                </button>
              </div>
            </>
          )}

          {doc.kind === 'epub' && epubData && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setTocOpen(true)}
              >
                <List size={15} />
                Chapters
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Previous chapter"
                disabled={epubChapterIndex <= 0}
                onClick={() => setEpubChapterIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={18} />
              </button>
              <span className="chapter-indicator">
                {epubChapterIndex + 1}/{epubData.chapters.length}
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Next chapter"
                disabled={epubChapterIndex >= epubData.chapters.length - 1}
                onClick={() =>
                  setEpubChapterIndex((i) => Math.min(epubData.chapters.length - 1, i + 1))
                }
              >
                <ChevronRight size={18} />
              </button>
            </>
          )}
        </div>

        {doc.kind === 'epub' && (
          <div className="toolbar-group">
            <button
              type="button"
              className="icon-btn font-size-btn"
              aria-label="Smaller text"
              onClick={() => setEpubFontSize((s) => Math.max(13, s - 2))}
            >
              A-
            </button>
            <button
              type="button"
              className="icon-btn font-size-btn"
              aria-label="Larger text"
              onClick={() => setEpubFontSize((s) => Math.min(26, s + 2))}
            >
              A+
            </button>
          </div>
        )}
      </div>

      {/* Document Viewport */}
      <div className="pattern-viewport-box">
        <div className="pattern-scroll-area" ref={scrollRef}>
          {loading && (
            <div className="pattern-status-overlay">
              <Loader2 size={28} className="spin" />
              <span>Opening collection…</span>
            </div>
          )}

          {error && (
            <div className="pattern-error-box">
              <p>{error}</p>
            </div>
          )}

          {!error && doc.kind === 'pdf' && (
            <div className="pdf-canvas-wrap">
              <canvas ref={canvasRef} className="pdf-canvas" />
            </div>
          )}

          {!error && doc.kind === 'epub' && (
            <article
              className="epub-reader-content"
              style={{ fontSize: `${epubFontSize}px` }}
              onClick={handleEpubLinkClick}
              dangerouslySetInnerHTML={{ __html: epubHtml }}
            />
          )}

          {!error && doc.kind === 'image' && imageUrl && (
            <div className="image-reader-wrap">
              <img src={imageUrl} alt={doc.title} className="pattern-image" style={{ width: '100%' }} />
            </div>
          )}

          {!error && doc.kind === 'text' && (
            <pre className="text-reader-content">{doc.textContent}</pre>
          )}
        </div>

        {/* EPUB Chapters Drawer */}
        {tocOpen && epubData && (
          <div className="toc-backdrop" onClick={() => setTocOpen(false)}>
            <aside className="toc-drawer" onClick={(e) => e.stopPropagation()}>
              <div className="toc-header">
                <div>
                  <h4>Patterns &amp; Chapters</h4>
                  <p className="toc-author">Tap any chapter to preview &amp; start a project</p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Close chapters"
                  onClick={() => setTocOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="toc-list">
                {epubData.toc.map((item, idx) => (
                  <button
                    key={`${item.chapterIndex}-${idx}`}
                    type="button"
                    className={`toc-item ${item.chapterIndex === epubChapterIndex ? 'is-current' : ''}`}
                    style={{ paddingLeft: `${16 + Math.min(item.depth, 3) * 14}px` }}
                    onClick={() => {
                      setEpubChapterIndex(item.chapterIndex);
                      setTocOpen(false);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* Bottom Dock: Start Project Here */}
      <div className="library-action-dock">
        <div className="library-action-inner">
          <div className="library-spot-summary">
            {doc.kind === 'pdf' ? (
              <div className="pdf-span-picker">
                <span>Pattern pages:</span>
                <strong>{pdfPage}</strong>
                <span>to</span>
                <input
                  type="number"
                  min={pdfPage}
                  max={pdfPageCount}
                  value={pdfEndPage}
                  aria-label="Pattern end page"
                  className="page-jump-input"
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    setPdfEndPage(
                      Number.isNaN(v) ? pdfPage : Math.max(pdfPage, Math.min(v, pdfPageCount))
                    );
                  }}
                />
              </div>
            ) : doc.kind === 'epub' ? (
              <span className="library-spot-chapter" title={currentChapterTitle}>
                Chapter: <strong>{currentChapterTitle}</strong>
              </span>
            ) : (
              <span className="library-spot-chapter">{doc.title}</span>
            )}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={starting || loading || !!error}
            onClick={handleStartHere}
          >
            {starting ? <Loader2 size={18} className="spin" /> : <FolderPlus size={18} />}
            <span>Start Project Here</span>
          </button>
        </div>
      </div>
    </div>
  );
};
