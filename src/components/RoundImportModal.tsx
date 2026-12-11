import React, { useMemo, useState, useEffect } from 'react';
import { Globe, Layers, ListChecks, Palette, Repeat2, Sparkles, Wrench } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { parseCrochetPatternText } from '../lib/patternParser';
import type { ParsedSection, ParsedSupplies } from '../lib/patternParser';
import {
  formatSuppliesDetectedSummary,
  hasParsedSupplies,
} from '../lib/suppliesParser';
import { extractTextFromPatternHtml } from '../lib/htmlPatternExtract';
import type { PdfExtractMode } from '../lib/pdfLayout';
import type { RoundStep } from '../types';

interface HtmlPasteNotice {
  plainFallback: string;
  strippedBlocks: number;
  headingCount: number;
}

interface RoundImportModalProps {
  open: boolean;
  initialText: string;
  sourceLabel?: string;
  activePartName: string;
  onReextractPdf?: (mode: PdfExtractMode) => Promise<string>;
  onClose: () => void;
  onImportIntoCurrentPart: (
    rounds: RoundStep[],
    mode: 'replace' | 'append',
    detectedRepeatCount?: number,
    supplies?: ParsedSupplies
  ) => void;
  onImportSectionsAsParts: (
    sections: ParsedSection[],
    supplies?: ParsedSupplies
  ) => void;
  onImportSuppliesOnly?: (supplies: ParsedSupplies) => void;
}

export const RoundImportModal: React.FC<RoundImportModalProps> = ({
  open,
  initialText,
  sourceLabel,
  activePartName,
  onReextractPdf,
  onClose,
  onImportIntoCurrentPart,
  onImportSectionsAsParts,
  onImportSuppliesOnly,
}) => {
  const [rawText, setRawText] = useState(initialText);
  const [expandRanges, setExpandRanges] = useState(true);
  const [importSupplies, setImportSupplies] = useState(true);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [pdfMode, setPdfMode] = useState<PdfExtractMode>('auto');
  const [reextracting, setReextracting] = useState(false);
  const [htmlPasteNotice, setHtmlPasteNotice] = useState<HtmlPasteNotice | null>(null);

  useEffect(() => {
    if (open) {
      setRawText(initialText);
      setPdfMode('auto');
      setImportSupplies(true);
      setHtmlPasteNotice(null);
    }
  }, [open, initialText]);

  const handleChangePdfMode = async (mode: PdfExtractMode) => {
    if (!onReextractPdf) return;
    setPdfMode(mode);
    setReextracting(true);
    try {
      const next = await onReextractPdf(mode);
      setRawText(next);
      setHtmlPasteNotice(null);
    } finally {
      setReextracting(false);
    }
  };

  const handleTextareaPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const html = e.clipboardData?.getData('text/html');
    const plain = e.clipboardData?.getData('text/plain') || '';
    if (!html || !/<[a-z][\s\S]*>/i.test(html)) {
      return;
    }

    const extracted = extractTextFromPatternHtml(html);
    if (!extracted.text) return;

    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart ?? rawText.length;
    const end = el.selectionEnd ?? rawText.length;
    const nextText = rawText.slice(0, start) + extracted.text + rawText.slice(end);
    const plainFallback = plain
      ? rawText.slice(0, start) + plain + rawText.slice(end)
      : nextText;

    setRawText(nextText);
    setHtmlPasteNotice({
      plainFallback,
      strippedBlocks: extracted.strippedBlocks,
      headingCount: extracted.headingCount,
    });
  };

  const parsed = useMemo(
    () => parseCrochetPatternText(rawText, { expandRanges }),
    [rawText, expandRanges]
  );

  const hasMultipleSections = parsed.sections.length > 1;
  const singleSectionRepeat =
    parsed.sections.length === 1 && parsed.sections[0].repeatCount && parsed.sections[0].repeatCount > 1
      ? parsed.sections[0].repeatCount
      : undefined;
  const noteCount = useMemo(
    () =>
      parsed.rounds.reduce(
        (sum, r) => sum + (r.beforeNote ? 1 : 0) + (r.afterNote ? 1 : 0),
        0
      ),
    [parsed.rounds]
  );

  const detectedSupplies = hasParsedSupplies(parsed.supplies) ? parsed.supplies : undefined;
  const suppliesToImport = importSupplies ? detectedSupplies : undefined;
  const suppliesSummary = detectedSupplies ? formatSuppliesDetectedSummary(detectedSupplies) : '';

  return (
    <ModalDialog
      open={open}
      title="Import Pattern Rounds"
      subtitle={
        sourceLabel
          ? `Extracted from ${sourceLabel} — edit or trim before importing`
          : 'Paste directly from a web page, PDF, or book — HTML ads & forms are cleaned automatically'
      }
      onClose={onClose}
    >
      <div className="form-stack">
        {onReextractPdf && (
          <div className="field-label">
            <span>PDF Column Reading Mode</span>
            <div className="mode-segmented" style={{ maxWidth: '100%' }}>
              <button
                type="button"
                disabled={reextracting}
                className={pdfMode === 'auto' ? 'is-active' : ''}
                onClick={() => void handleChangePdfMode('auto')}
              >
                Auto
              </button>
              <button
                type="button"
                disabled={reextracting}
                className={pdfMode === 'stream' ? 'is-active' : ''}
                onClick={() => void handleChangePdfMode('stream')}
              >
                PDF Order
              </button>
              <button
                type="button"
                disabled={reextracting}
                className={pdfMode === 'two-column' ? 'is-active' : ''}
                onClick={() => void handleChangePdfMode('two-column')}
              >
                Force 2-Col
              </button>
            </div>
          </div>
        )}

        <label className="field-label">
          <span>Pattern text</span>
          <textarea
            className="text-input code-textarea"
            rows={7}
            value={rawText}
            onPaste={handleTextareaPaste}
            onChange={(e) => {
              const next = e.target.value;
              setRawText(next);
              if (!next.trim()) setHtmlPasteNotice(null);
            }}
            placeholder={`Paste a crochet blog pattern or rounds:\nYou will need:\n4mm crochet hook, worsted weight yarn\n\nHead\nR1: 6 sc in magic ring (6)\nR2: inc x 6 (12)`}
          />
        </label>

        {htmlPasteNotice && (
          <div className="html-paste-banner" role="status">
            <span className="html-paste-banner-text">
              <Globe size={14} className="accent-icon" aria-hidden="true" />
              <span>
                Cleaned web page HTML
                {htmlPasteNotice.strippedBlocks > 0
                  ? ` · stripped ${htmlPasteNotice.strippedBlocks} form/ad ${
                      htmlPasteNotice.strippedBlocks === 1 ? 'block' : 'blocks'
                    }`
                  : ''}
              </span>
            </span>
            <button
              type="button"
              className="btn-link-inline"
              onClick={() => {
                setRawText(htmlPasteNotice.plainFallback);
                setHtmlPasteNotice(null);
              }}
            >
              Use raw text
            </button>
          </div>
        )}

        <div className="toggle-row">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={expandRanges}
              onChange={(e) => setExpandRanges(e.target.checked)}
            />
            <span>Expand ranges (R4–6 → R4, R5, R6)</span>
          </label>
        </div>

        {/* Live Parse Preview */}
        <div className="parse-preview-box">
          <div className="parse-preview-head">
            <Sparkles size={15} />
            <span>
              Detected <strong>{parsed.rounds.length}</strong>{' '}
              {parsed.rounds.length === 1 ? 'round' : 'rounds'}
              {hasMultipleSections ? ` across ${parsed.sections.length} parts` : ''}
              {singleSectionRepeat ? ` · make ${singleSectionRepeat}` : ''}
              {noteCount > 0 ? ` · ${noteCount} ${noteCount === 1 ? 'note' : 'notes'}` : ''}
            </span>
          </div>

          {(hasMultipleSections || singleSectionRepeat) && (
            <div className="parse-sections-chips">
              {parsed.sections.map((sec) => (
                <span key={sec.name} className="parse-section-chip">
                  <span>{sec.name}</span>
                  {sec.repeatCount && sec.repeatCount > 1 && (
                    <span className="parse-section-repeat">
                      <Repeat2 size={11} aria-hidden="true" />×{sec.repeatCount}
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}

          {parsed.rounds.length === 0 ? (
            <p className="muted-note">
              {detectedSupplies
                ? 'No numbered rounds found yet — detected supplies can still be imported below.'
                : (
                  <>
                    No numbered rounds recognized yet. Start lines with <code>R1:</code>,{' '}
                    <code>Rnd 1:</code>, <code>Row 1:</code>, or <code>1.</code>
                  </>
                )}
            </p>
          ) : (
            <ul className="parse-preview-list">
              {parsed.rounds.slice(0, 6).map((step) => (
                <React.Fragment key={step.id}>
                  {step.beforeNote && (
                    <li className="preview-note-row">
                      <span className="preview-note-tag">Note</span>
                      <span className="preview-round-text">{step.beforeNote}</span>
                    </li>
                  )}
                  <li>
                    <span className="preview-round-tag">{step.label}</span>
                    <span className="preview-round-text">{step.instruction}</span>
                    {step.stitchCount && <span className="stitch-pill">{step.stitchCount}</span>}
                  </li>
                  {step.afterNote && (
                    <li className="preview-note-row">
                      <span className="preview-note-tag">Note</span>
                      <span className="preview-round-text">{step.afterNote}</span>
                    </li>
                  )}
                </React.Fragment>
              ))}
              {parsed.rounds.length > 6 && (
                <li className="preview-more">…and {parsed.rounds.length - 6} more rounds</li>
              )}
            </ul>
          )}

          {detectedSupplies && (
            <div className="parse-supplies-preview">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={importSupplies}
                  onChange={(e) => setImportSupplies(e.target.checked)}
                />
                <span>
                  Import detected supplies (<strong>{suppliesSummary}</strong>)
                </span>
              </label>

              {importSupplies && (
                <div className="parse-supplies-chips">
                  {detectedSupplies.hooks.map((h) => (
                    <span key={`hook-${h.size}`} className="parse-supply-chip">
                      <Wrench size={11} aria-hidden="true" />
                      <span>{h.size}</span>
                    </span>
                  ))}
                  {detectedSupplies.yarns.map((y, idx) => (
                    <span key={`yarn-${idx}`} className="parse-supply-chip">
                      <Palette size={11} aria-hidden="true" />
                      <span>
                        {[y.color, y.name || y.weight || y.material].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  ))}
                  {detectedSupplies.notions.length > 0 && (
                    <span className="parse-supply-chip is-muted">
                      +{detectedSupplies.notions.length} in notes (
                      {detectedSupplies.notions.slice(0, 2).join(', ')}
                      {detectedSupplies.notions.length > 2 ? '…' : ''})
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Replace vs Append choice */}
        {parsed.rounds.length > 0 && (
          <div className="segmented-inline">
            <button
              type="button"
              className={importMode === 'replace' ? 'is-active' : ''}
              onClick={() => setImportMode('replace')}
            >
              Replace &ldquo;{activePartName}&rdquo; rounds
            </button>
            <button
              type="button"
              className={importMode === 'append' ? 'is-active' : ''}
              onClick={() => setImportMode('append')}
            >
              Append to &ldquo;{activePartName}&rdquo;
            </button>
          </div>
        )}

        <div className="dialog-actions">
          {parsed.rounds.length === 0 && suppliesToImport && onImportSuppliesOnly ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onImportSuppliesOnly(suppliesToImport);
                onClose();
              }}
            >
              <Palette size={16} />
              Save Supplies
            </button>
          ) : (
            <>
              {hasMultipleSections && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={parsed.rounds.length === 0}
                  onClick={() => {
                    onImportSectionsAsParts(parsed.sections, suppliesToImport);
                    onClose();
                  }}
                >
                  <Layers size={16} />
                  Import {parsed.sections.length} Parts
                </button>
              )}

              <button
                type="button"
                className="btn btn-primary"
                disabled={parsed.rounds.length === 0}
                onClick={() => {
                  onImportIntoCurrentPart(
                    parsed.rounds,
                    importMode,
                    singleSectionRepeat,
                    suppliesToImport
                  );
                  onClose();
                }}
              >
                <ListChecks size={16} />
                Save {parsed.rounds.length} Rounds
              </button>
            </>
          )}
        </div>
      </div>
    </ModalDialog>
  );
};
