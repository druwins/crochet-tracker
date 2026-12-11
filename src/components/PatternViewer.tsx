import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  FileUp,
  Flag,
  Highlighter,
  List,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import type { CrochetProject, PatternBookmark, PatternRange, ProjectPart } from '../types';
import { getPatternFile } from '../lib/db';
import { extractPdfPageText, extractPdfPagesText, loadPdfDocument } from '../lib/pdfEngine';
import type { PdfExtractMode } from '../lib/pdfLayout';
import { parseEpubBlob, renderEpubChapter, type ParsedEpub } from '../lib/epubEngine';
import { PageNumberInput } from './PageNumberInput';

interface PatternViewerProps {
  project: CrochetProject;
  activePart: ProjectPart;
  compact?: boolean;
  onUpdatePosition: (position: PatternBookmark, pageCount?: number) => void;
  onPinPartBookmark: (bookmark: PatternBookmark) => void;
  onSetPatternRange: (range: PatternRange) => void;
  onExtractText: (
    extractedText: string,
    sourceLabel: string,
    reextractPdf?: (mode: PdfExtractMode) => Promise<string>
  ) => void;
  onAttachPatternFile: (file: File) => void;
  onPickFromLibrary?: () => void;
  hasLibraryDocs?: boolean;
}

export const PatternViewer: React.FC<PatternViewerProps> = ({
  project,
  activePart,
  compact = false,
  onUpdatePosition,
  onPinPartBookmark,
  onSetPatternRange,
  onExtractText,
  onAttachPatternFile,
  onPickFromLibrary,
  hasLibraryDocs = false,
}) => {
  const { pattern, patternPosition } = project;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const restoringScrollRef = useRef(false);

  // Loading & error state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);

  // PDF state
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfPage, setPdfPage] = useState<number>(patternPosition.pdfPage || 1);
  const [pdfZoom, setPdfZoom] = useState<number>(patternPosition.pdfZoom || 1);
  const [pdfPageCount, setPdfPageCount] = useState<number>(pattern.pageCount || 1);
  const [containerWidth, setContainerWidth] = useState<number>(360);

  // EPUB state
  const [epubData, setEpubData] = useState<ParsedEpub | null>(null);
  const [epubChapterIndex, setEpubChapterIndex] = useState<number>(
    patternPosition.epubChapterIndex || 0
  );
  const [epubHtml, setEpubHtml] = useState<string>('');
  const [epubPlainText, setEpubPlainText] = useState<string>('');
  const [epubFontSize, setEpubFontSize] = useState<number>(17);
  const [tocOpen, setTocOpen] = useState(false);
  const epubObjectUrlsRef = useRef<string[]>([]);

  // Image state
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageZoom, setImageZoom] = useState<number>(1);

  // Reading marker (draggable line highlighter)
  const [markerVisible, setMarkerVisible] = useState<boolean>(
    patternPosition.markerVisible ?? false
  );
  const [markerRatio, setMarkerRatio] = useState<number>(patternPosition.markerRatio ?? 0.35);
  const draggingMarkerRef = useRef(false);
  const viewportBoxRef = useRef<HTMLDivElement | null>(null);

  // Page range extract popover state for PDF
  const [showRangeExtract, setShowRangeExtract] = useState(false);
  const [rangeStart, setRangeStart] = useState(1);
  const [rangeEnd, setRangeEnd] = useState(1);

  // Sync local state if project changes
  useEffect(() => {
    setPdfPage(project.patternPosition.pdfPage || 1);
    setPdfZoom(project.patternPosition.pdfZoom || 1);
    setEpubChapterIndex(project.patternPosition.epubChapterIndex || 0);
    setMarkerVisible(project.patternPosition.markerVisible ?? false);
    setMarkerRatio(project.patternPosition.markerRatio ?? 0.35);
  }, [project.id]);

  // Observe container width for crisp PDF scaling
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 100) {
        setContainerWidth(Math.floor(width));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [pattern.kind]);

  // Debounced position saver
  const persistPosition = useCallback(
    (overrides: Partial<PatternBookmark> = {}, totalCount?: number) => {
      const el = scrollContainerRef.current;
      const maxScroll = el ? Math.max(1, el.scrollHeight - el.clientHeight) : 1;
      const scrollRatio = el ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 0;

      const nextPos: PatternBookmark = {
        pdfPage: overrides.pdfPage ?? pdfPage,
        pdfZoom: overrides.pdfZoom ?? pdfZoom,
        epubChapterIndex: overrides.epubChapterIndex ?? epubChapterIndex,
        scrollRatio: overrides.scrollRatio ?? scrollRatio,
        markerRatio: overrides.markerRatio ?? markerRatio,
        markerVisible: overrides.markerVisible ?? markerVisible,
        label:
          pattern.kind === 'pdf'
            ? `Page ${overrides.pdfPage ?? pdfPage}`
            : pattern.kind === 'epub'
              ? epubData?.chapters[overrides.epubChapterIndex ?? epubChapterIndex]?.title ||
                `Section ${(overrides.epubChapterIndex ?? epubChapterIndex) + 1}`
              : pattern.kind === 'image'
                ? 'Pattern Image'
                : 'Pattern Text',
      };

      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        onUpdatePosition(nextPos, totalCount);
      }, 220);
    },
    [
      epubChapterIndex,
      epubData,
      markerRatio,
      markerVisible,
      onUpdatePosition,
      pattern.kind,
      pdfPage,
      pdfZoom,
    ]
  );

  // Load pattern binary from IndexedDB when fileId or kind changes
  useEffect(() => {
    let cancelled = false;
    let activePdf: PDFDocumentProxy | null = null;
    let activeImageUrl: string | null = null;

    const load = async () => {
      setError(null);
      setPdfDoc(null);
      setEpubData(null);
      setEpubHtml('');
      setImageUrl(null);

      if (pattern.kind === 'none' || pattern.kind === 'text') return;
      if (!pattern.fileId) {
        setError('Pattern file reference is missing. Re-attach the file to view it.');
        return;
      }

      setLoading(true);
      try {
        const stored = await getPatternFile(pattern.fileId);
        if (!stored) {
          if (!cancelled) {
            setError('Could not find this file in local storage. Re-attach it from your device.');
          }
          return;
        }

        if (pattern.kind === 'pdf') {
          const doc = await loadPdfDocument(stored.blob);
          if (cancelled) {
            doc.destroy();
            return;
          }
          activePdf = doc;
          setPdfDoc(doc);
          setPdfPageCount(doc.numPages);
          const safePage = Math.max(
            1,
            Math.min(patternPosition.pdfPage || pattern.range?.pdfStartPage || 1, doc.numPages)
          );
          setPdfPage(safePage);
          const defaultStart = Math.max(1, Math.min(pattern.range?.pdfStartPage ?? safePage, doc.numPages));
          const defaultEnd = Math.max(
            defaultStart,
            Math.min(pattern.range?.pdfEndPage ?? defaultStart + 1, doc.numPages)
          );
          setRangeStart(defaultStart);
          setRangeEnd(defaultEnd);
          if (pattern.pageCount !== doc.numPages) {
            onUpdatePosition({ ...patternPosition, pdfPage: safePage }, doc.numPages);
          }
        } else if (pattern.kind === 'epub') {
          const parsed = await parseEpubBlob(stored.blob);
          if (cancelled) return;
          setEpubData(parsed);
          const safeIndex = Math.max(
            0,
            Math.min(patternPosition.epubChapterIndex || 0, parsed.chapters.length - 1)
          );
          setEpubChapterIndex(safeIndex);
          if (pattern.pageCount !== parsed.chapters.length) {
            onUpdatePosition(
              { ...patternPosition, epubChapterIndex: safeIndex },
              parsed.chapters.length
            );
          }
        } else if (pattern.kind === 'image') {
          const url = URL.createObjectURL(stored.blob);
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          activeImageUrl = url;
          setImageUrl(url);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to open pattern file.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (activePdf) activePdf.destroy();
      if (activeImageUrl) URL.revokeObjectURL(activeImageUrl);
    };
  }, [pattern.fileId, pattern.kind]);

  // Render current PDF page onto canvas
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    const renderPage = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
        const page = await pdfDoc.getPage(pdfPage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = Math.max(0.5, (containerWidth - 20) / baseViewport.width);
        const cssScale = fitScale * pdfZoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const viewport = page.getViewport({ scale: cssScale * dpr });

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(baseViewport.width * cssScale)}px`;
        canvas.style.height = `${Math.floor(baseViewport.height * cssScale)}px`;

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;

        // Restore saved scroll on initial load
        if (
          scrollContainerRef.current &&
          patternPosition.scrollRatio &&
          !restoringScrollRef.current &&
          pdfPage === (patternPosition.pdfPage || 1)
        ) {
          restoringScrollRef.current = true;
          const el = scrollContainerRef.current;
          const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
          el.scrollTop = maxScroll * patternPosition.scrollRatio;
        }
      } catch (err) {
        if (err && typeof err === 'object' && 'name' in err && err.name === 'RenderingCancelledException') {
          return;
        }
        if (!cancelled) {
          setError('Could not render this PDF page.');
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [pdfDoc, pdfPage, pdfZoom, containerWidth]);

  // Render current EPUB chapter
  useEffect(() => {
    if (!epubData) return;
    let cancelled = false;

    const loadChapter = async () => {
      setLoading(true);
      setError(null);
      try {
        const rendered = await renderEpubChapter(epubData, epubChapterIndex);
        if (cancelled) {
          rendered.objectUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }
        // Revoke previous chapter object URLs
        epubObjectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
        epubObjectUrlsRef.current = rendered.objectUrls;
        setEpubHtml(rendered.html);
        setEpubPlainText(rendered.plainText);

        requestAnimationFrame(() => {
          const el = scrollContainerRef.current;
          if (!el) return;
          if (
            !restoringScrollRef.current &&
            patternPosition.scrollRatio &&
            epubChapterIndex === (patternPosition.epubChapterIndex || 0)
          ) {
            restoringScrollRef.current = true;
            const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
            el.scrollTop = maxScroll * patternPosition.scrollRatio;
          } else {
            el.scrollTop = 0;
          }
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to render chapter.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadChapter();

    return () => {
      cancelled = true;
    };
  }, [epubData, epubChapterIndex]);

  // Revoke EPUB object URLs on unmount
  useEffect(() => {
    return () => {
      epubObjectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Handlers for navigation
  const goToPdfPage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(nextPage, pdfPageCount));
    if (clamped === pdfPage) return;
    setPdfPage(clamped);
    setRangeStart(clamped);
    setRangeEnd(Math.min(pdfPageCount, clamped + 1));
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
    persistPosition({ pdfPage: clamped, scrollRatio: 0 });
  };

  const changePdfZoom = (delta: number) => {
    const next = Math.max(0.75, Math.min(2.5, Math.round((pdfZoom + delta) * 100) / 100));
    setPdfZoom(next);
    persistPosition({ pdfZoom: next });
  };

  const goToEpubChapter = (nextIndex: number, fragment?: string) => {
    if (!epubData) return;
    const clamped = Math.max(0, Math.min(nextIndex, epubData.chapters.length - 1));
    setEpubChapterIndex(clamped);
    setTocOpen(false);
    persistPosition({ epubChapterIndex: clamped, scrollRatio: 0 });
    if (fragment) {
      window.setTimeout(() => {
        const target = scrollContainerRef.current?.querySelector(`#${CSS.escape(fragment)}`);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  };

  const handleEpubClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement).closest('a[data-epub-chapter]');
    if (!anchor) return;
    e.preventDefault();
    const idx = Number(anchor.getAttribute('data-epub-chapter'));
    const fragment = anchor.getAttribute('data-epub-fragment') || undefined;
    if (!Number.isNaN(idx)) {
      goToEpubChapter(idx, fragment);
    }
  };

  const handleScroll = () => {
    persistPosition();
  };

  // Dragging the reading marker
  const updateMarkerFromClientY = (clientY: number) => {
    const box = viewportBoxRef.current?.getBoundingClientRect();
    if (!box || box.height <= 0) return;
    const ratio = Math.max(0.06, Math.min(0.92, (clientY - box.top) / box.height));
    setMarkerRatio(ratio);
    return ratio;
  };

  const handleMarkerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingMarkerRef.current = true;
    updateMarkerFromClientY(e.clientY);
  };

  const handleMarkerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingMarkerRef.current) return;
    updateMarkerFromClientY(e.clientY);
  };

  const handleMarkerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingMarkerRef.current) return;
    draggingMarkerRef.current = false;
    const finalRatio = updateMarkerFromClientY(e.clientY);
    if (finalRatio !== undefined) {
      persistPosition({ markerRatio: finalRatio, markerVisible: true });
    }
  };

  const toggleMarker = () => {
    const next = !markerVisible;
    setMarkerVisible(next);
    persistPosition({ markerVisible: next });
  };

  const handlePinCurrentSpot = () => {
    const el = scrollContainerRef.current;
    const maxScroll = el ? Math.max(1, el.scrollHeight - el.clientHeight) : 1;
    const scrollRatio = el ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 0;

    const bookmark: PatternBookmark = {
      pdfPage: pattern.kind === 'pdf' ? pdfPage : undefined,
      pdfZoom: pattern.kind === 'pdf' ? pdfZoom : undefined,
      epubChapterIndex: pattern.kind === 'epub' ? epubChapterIndex : undefined,
      scrollRatio,
      markerRatio,
      markerVisible,
      label:
        pattern.kind === 'pdf'
          ? `Page ${pdfPage}`
          : pattern.kind === 'epub'
            ? epubData?.chapters[epubChapterIndex]?.title || `Section ${epubChapterIndex + 1}`
            : 'Saved spot',
    };
    onPinPartBookmark(bookmark);
  };

  const handleSetPatternStartHere = () => {
    if (pattern.kind === 'pdf') {
      onSetPatternRange({
        pdfStartPage: pdfPage,
        pdfEndPage: pattern.range?.pdfEndPage && pattern.range.pdfEndPage >= pdfPage
          ? pattern.range.pdfEndPage
          : undefined,
        label: `Page ${pdfPage}`,
      });
    } else if (pattern.kind === 'epub') {
      const title =
        epubData?.chapters[epubChapterIndex]?.title || `Section ${epubChapterIndex + 1}`;
      onSetPatternRange({
        epubChapterIndex,
        label: title,
      });
    }
  };

  const handleJumpToPatternStart = () => {
    const r = pattern.range;
    if (!r) return;
    if (pattern.kind === 'pdf' && r.pdfStartPage) {
      goToPdfPage(r.pdfStartPage);
    } else if (pattern.kind === 'epub' && r.epubChapterIndex !== undefined) {
      goToEpubChapter(r.epubChapterIndex);
    }
  };

  const isAwayFromPatternRange =
    (pattern.kind === 'pdf' &&
      pattern.range?.pdfStartPage !== undefined &&
      (pdfPage < pattern.range.pdfStartPage ||
        (pattern.range.pdfEndPage !== undefined
          ? pdfPage > pattern.range.pdfEndPage
          : pdfPage !== pattern.range.pdfStartPage))) ||
    (pattern.kind === 'epub' &&
      pattern.range?.epubChapterIndex !== undefined &&
      epubChapterIndex !== pattern.range.epubChapterIndex);

  const handleJumpToPartBookmark = () => {
    const bm = activePart.bookmark;
    if (!bm) return;
    if (pattern.kind === 'pdf' && bm.pdfPage) {
      setPdfPage(bm.pdfPage);
      if (bm.pdfZoom) setPdfZoom(bm.pdfZoom);
    }
    if (pattern.kind === 'epub' && bm.epubChapterIndex !== undefined) {
      setEpubChapterIndex(bm.epubChapterIndex);
    }
    if (bm.markerRatio !== undefined) setMarkerRatio(bm.markerRatio);
    if (bm.markerVisible !== undefined) setMarkerVisible(bm.markerVisible);

    window.setTimeout(() => {
      const el = scrollContainerRef.current;
      if (el && bm.scrollRatio !== undefined) {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        el.scrollTop = maxScroll * bm.scrollRatio;
      }
    }, 180);
  };

  const handleExtractCurrent = async () => {
    if (pattern.kind === 'pdf' && pdfDoc) {
      setExtracting(true);
      try {
        const pageNum = pdfPage;
        const text = await extractPdfPageText(pdfDoc, pageNum, 'auto');
        onExtractText(text, `PDF Page ${pageNum}`, (mode) =>
          extractPdfPageText(pdfDoc, pageNum, mode)
        );
      } finally {
        setExtracting(false);
      }
    } else if (pattern.kind === 'epub') {
      const chTitle = epubData?.chapters[epubChapterIndex]?.title || `Section ${epubChapterIndex + 1}`;
      onExtractText(epubPlainText, `EPUB: ${chTitle}`);
    } else if (pattern.kind === 'text' && pattern.textContent) {
      onExtractText(pattern.textContent, pattern.fileName || 'Pattern Text');
    }
  };

  const handleExtractPdfRange = async () => {
    if (!pdfDoc) return;
    setExtracting(true);
    setShowRangeExtract(false);
    try {
      const from = Math.max(1, Math.min(rangeStart, pdfPageCount));
      const to = Math.max(from, Math.min(rangeEnd, pdfPageCount));
      const text = await extractPdfPagesText(pdfDoc, from, to, 'auto');
      const label =
        from === to ? `PDF Page ${from}` : `PDF Pages ${from}–${to}`;
      onExtractText(text, label, (mode) => extractPdfPagesText(pdfDoc, from, to, mode));
    } finally {
      setExtracting(false);
    }
  };

  // Empty pattern state
  if (pattern.kind === 'none') {
    return (
      <div className="pattern-empty">
        <div className="pattern-empty-card">
          <BookOpen size={36} className="accent-icon" />
          <h3>Attach your crochet pattern</h3>
          <p>
            Load a <strong>PDF</strong>, <strong>EPUB</strong>, image, or text file directly from
            your phone&apos;s files or <strong>Google Drive</strong>. It stays saved offline right
            on your device.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.epub,.txt,.md,application/pdf,application/epub+zip,image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onAttachPatternFile(f);
              e.target.value = '';
            }}
          />
          <div className="home-empty-actions">
            {hasLibraryDocs && onPickFromLibrary && (
              <button type="button" className="btn btn-primary" onClick={onPickFromLibrary}>
                <BookOpen size={18} />
                Pick from Pattern Library
              </button>
            )}
            <button
              type="button"
              className={hasLibraryDocs && onPickFromLibrary ? 'btn btn-secondary' : 'btn btn-primary'}
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp size={18} />
              Upload PDF or EPUB File
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`pattern-viewer ${compact ? 'is-compact' : ''}`}>
      {/* Toolbar */}
      <div className="pattern-toolbar">
        <div className="toolbar-group">
          {pattern.kind === 'pdf' && (
            <>
              <button
                type="button"
                className="icon-btn"
                aria-label="Previous page"
                disabled={pdfPage <= 1}
                onClick={() => goToPdfPage(pdfPage - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <span className="page-indicator">
                <PageNumberInput
                  value={pdfPage}
                  min={1}
                  max={pdfPageCount}
                  ariaLabel="Page number"
                  enterKeyHint="go"
                  onChange={goToPdfPage}
                />
                <span>/ {pdfPageCount}</span>
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Next page"
                disabled={pdfPage >= pdfPageCount}
                onClick={() => goToPdfPage(pdfPage + 1)}
              >
                <ChevronRight size={18} />
              </button>

              {!compact && (
                <div className="zoom-controls">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Zoom out"
                    onClick={() => changePdfZoom(-0.2)}
                  >
                    <Minus size={15} />
                  </button>
                  <button
                    type="button"
                    className="zoom-reset-btn"
                    onClick={() => {
                      setPdfZoom(1);
                      persistPosition({ pdfZoom: 1 });
                    }}
                  >
                    {Math.round(pdfZoom * 100)}%
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Zoom in"
                    onClick={() => changePdfZoom(0.2)}
                  >
                    <Plus size={15} />
                  </button>
                </div>
              )}
            </>
          )}

          {pattern.kind === 'epub' && epubData && (
            <>
              <button
                type="button"
                className="icon-btn"
                aria-label="Table of contents"
                title="Chapters / Table of Contents"
                onClick={() => setTocOpen(true)}
              >
                <List size={18} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Previous chapter"
                disabled={epubChapterIndex <= 0}
                onClick={() => goToEpubChapter(epubChapterIndex - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <span className="chapter-indicator" title={epubData.chapters[epubChapterIndex]?.title}>
                {epubChapterIndex + 1}/{epubData.chapters.length}
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Next chapter"
                disabled={epubChapterIndex >= epubData.chapters.length - 1}
                onClick={() => goToEpubChapter(epubChapterIndex + 1)}
              >
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                className="icon-btn font-size-btn"
                aria-label="Decrease text size"
                onClick={() => setEpubFontSize((s) => Math.max(13, s - 2))}
              >
                A-
              </button>
              <button
                type="button"
                className="icon-btn font-size-btn"
                aria-label="Increase text size"
                onClick={() => setEpubFontSize((s) => Math.min(26, s + 2))}
              >
                A+
              </button>
            </>
          )}

          {pattern.kind === 'image' && (
            <div className="zoom-controls">
              <button
                type="button"
                className="icon-btn"
                aria-label="Zoom out"
                onClick={() => setImageZoom((z) => Math.max(0.5, z - 0.25))}
              >
                <Minus size={16} />
              </button>
              <span className="page-indicator">{Math.round(imageZoom * 100)}%</span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Zoom in"
                onClick={() => setImageZoom((z) => Math.min(3, z + 0.25))}
              >
                <Plus size={16} />
              </button>
            </div>
          )}

          {pattern.kind === 'text' && (
            <span className="toolbar-filename">{pattern.fileName || 'Pattern Notes'}</span>
          )}
        </div>

        <div className="toolbar-group">
          <button
            type="button"
            className={`icon-btn ${markerVisible ? 'is-active' : ''}`}
            aria-label="Toggle reading line marker"
            title="Line highlighter marker"
            onClick={toggleMarker}
          >
            <Highlighter size={17} />
          </button>

          <button
            type="button"
            className="icon-btn"
            aria-label={`Pin spot to ${activePart.name}`}
            title={`Pin spot to ${activePart.name}`}
            onClick={handlePinCurrentSpot}
          >
            <MapPin size={17} />
          </button>

          {(pattern.kind === 'pdf' || pattern.kind === 'epub') && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Set this page or chapter as pattern start"
              title="Set as pattern home spot in this book"
              onClick={handleSetPatternStartHere}
            >
              <Flag size={16} />
            </button>
          )}

          {(pattern.kind === 'pdf' || pattern.kind === 'epub' || pattern.kind === 'text') && (
            <button
              type="button"
              className="btn-chip-accent"
              disabled={extracting}
              onClick={() => {
                if (pattern.kind === 'pdf' && pdfPageCount > 1) {
                  setShowRangeExtract((v) => !v);
                } else {
                  handleExtractCurrent();
                }
              }}
              title="Parse rounds from this pattern into your round checklist"
            >
              {extracting ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              <span>Rounds</span>
            </button>
          )}
        </div>
      </div>

      {/* Snap back to this project's pattern when browsing another chapter/page in a collection */}
      {isAwayFromPatternRange && pattern.range && (
        <div className="bookmark-banner is-return-banner">
          <button
            type="button"
            className="bookmark-jump-btn"
            onClick={handleJumpToPatternStart}
          >
            <CornerUpLeft size={14} />
            <span>
              Back to <strong>{project.name}</strong> ({pattern.range.label || 'pattern start'})
            </span>
          </button>
        </div>
      )}

      {/* Optional Part Bookmark Jump Bar */}
      {activePart.bookmark && (
        <div className="bookmark-banner">
          <button
            type="button"
            className="bookmark-jump-btn"
            onClick={handleJumpToPartBookmark}
          >
            <Bookmark size={14} />
            <span>
              <strong>{activePart.name}</strong> pinned at{' '}
              {activePart.bookmark.label || 'saved spot'} — tap to jump
            </span>
          </button>
        </div>
      )}

      {/* PDF Extract Range Mini-Bar */}
      {showRangeExtract && pattern.kind === 'pdf' && (
        <div className="extract-range-bar">
          <span>Parse rounds from pages:</span>
          <PageNumberInput
            value={rangeStart}
            min={1}
            max={pdfPageCount}
            ariaLabel="Start page"
            enterKeyHint="next"
            commitWhileTyping
            showSteppers
            decreaseAriaLabel="Decrease start page"
            increaseAriaLabel="Increase start page"
            onChange={(nextStart) => {
              setRangeStart(nextStart);
              setRangeEnd((prevEnd) => Math.max(nextStart, Math.min(prevEnd, pdfPageCount)));
            }}
          />
          <span>to</span>
          <PageNumberInput
            value={rangeEnd}
            min={rangeStart}
            max={pdfPageCount}
            ariaLabel="End page"
            enterKeyHint="done"
            commitWhileTyping
            showSteppers
            decreaseAriaLabel="Decrease end page"
            increaseAriaLabel="Increase end page"
            onChange={setRangeEnd}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={handleExtractPdfRange}>
            Extract
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={() => setShowRangeExtract(false)}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Main Scrollable Viewport + Draggable Reading Marker */}
      <div className="pattern-viewport-box" ref={viewportBoxRef}>
        <div
          className="pattern-scroll-area"
          ref={scrollContainerRef}
          onScroll={handleScroll}
        >
          {loading && (
            <div className="pattern-status-overlay">
              <Loader2 size={28} className="spin" />
              <span>Loading pattern…</span>
            </div>
          )}

          {error && (
            <div className="pattern-error-box">
              <p>{error}</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.epub,.txt,.md,application/pdf,application/epub+zip,image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onAttachPatternFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileUp size={16} />
                Re-attach file
              </button>
            </div>
          )}

          {!error && pattern.kind === 'pdf' && (
            <div className="pdf-canvas-wrap">
              <canvas ref={canvasRef} className="pdf-canvas" />
            </div>
          )}

          {!error && pattern.kind === 'epub' && (
            <article
              className="epub-reader-content"
              style={{ fontSize: `${epubFontSize}px` }}
              onClick={handleEpubClick}
              dangerouslySetInnerHTML={{ __html: epubHtml }}
            />
          )}

          {!error && pattern.kind === 'image' && imageUrl && (
            <div className="image-reader-wrap">
              <img
                src={imageUrl}
                alt={pattern.fileName || 'Crochet pattern'}
                style={{ width: `${Math.round(imageZoom * 100)}%` }}
                className="pattern-image"
              />
            </div>
          )}

          {!error && pattern.kind === 'text' && (
            <pre className="text-reader-content">{pattern.textContent}</pre>
          )}
        </div>

        {/* Draggable Line Marker / Reading Ruler */}
        {markerVisible && (
          <div
            className="reading-marker"
            style={{ top: `${Math.round(markerRatio * 100)}%` }}
            onPointerDown={handleMarkerPointerDown}
            onPointerMove={handleMarkerPointerMove}
            onPointerUp={handleMarkerPointerUp}
            role="slider"
            aria-label="Reading line marker"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(markerRatio * 100)}
          >
            <div className="reading-marker-band" />
            <div className="reading-marker-handle" title="Drag to mark your current line">
              <span />
              <span />
            </div>
          </div>
        )}

        {/* EPUB Table of Contents Slide-Over Drawer */}
        {tocOpen && epubData && (
          <div className="toc-backdrop" onClick={() => setTocOpen(false)}>
            <aside className="toc-drawer" onClick={(e) => e.stopPropagation()}>
              <div className="toc-header">
                <div>
                  <h4>{epubData.title}</h4>
                  {epubData.author && <p className="toc-author">{epubData.author}</p>}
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
                {epubData.toc.map((item, i) => (
                  <button
                    key={`${item.chapterIndex}-${i}`}
                    type="button"
                    className={`toc-item ${item.chapterIndex === epubChapterIndex ? 'is-current' : ''}`}
                    style={{ paddingLeft: `${16 + Math.min(item.depth, 3) * 14}px` }}
                    onClick={() => goToEpubChapter(item.chapterIndex, item.fragment)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
