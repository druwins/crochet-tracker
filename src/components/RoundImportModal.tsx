import React, { useMemo, useState, useEffect } from 'react';
import { Layers, ListChecks, Repeat2, Sparkles } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { parseCrochetPatternText } from '../lib/patternParser';
import type { ParsedSection } from '../lib/patternParser';
import type { PdfExtractMode } from '../lib/pdfLayout';
import type { RoundStep } from '../types';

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
    detectedRepeatCount?: number
  ) => void;
  onImportSectionsAsParts: (sections: ParsedSection[]) => void;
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
}) => {
  const [rawText, setRawText] = useState(initialText);
  const [expandRanges, setExpandRanges] = useState(true);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [pdfMode, setPdfMode] = useState<PdfExtractMode>('auto');
  const [reextracting, setReextracting] = useState(false);

  useEffect(() => {
    if (open) {
      setRawText(initialText);
      setPdfMode('auto');
    }
  }, [open, initialText]);

  const handleChangePdfMode = async (mode: PdfExtractMode) => {
    if (!onReextractPdf) return;
    setPdfMode(mode);
    setReextracting(true);
    try {
      const next = await onReextractPdf(mode);
      setRawText(next);
    } finally {
      setReextracting(false);
    }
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

  return (
    <ModalDialog
      open={open}
      title="Import Pattern Rounds"
      subtitle={
        sourceLabel
          ? `Extracted from ${sourceLabel} — edit or trim before importing`
          : 'Paste crochet rounds (e.g. R1: 6 sc in MR (6)) to build your checklist'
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
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`R1: 6 sc in magic ring (6)\nR2: inc x 6 (12)\nR3: (1 sc, inc) x 6 (18)\nR4-6: sc around (18)`}
          />
        </label>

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
              No numbered rounds recognized yet. Start lines with <code>R1:</code>,{' '}
              <code>Rnd 1:</code>, <code>Row 1:</code>, or <code>1.</code>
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
        </div>

        {/* Replace vs Append choice */}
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

        <div className="dialog-actions">
          {hasMultipleSections && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={parsed.rounds.length === 0}
              onClick={() => {
                onImportSectionsAsParts(parsed.sections);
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
              onImportIntoCurrentPart(parsed.rounds, importMode, singleSectionRepeat);
              onClose();
            }}
          >
            <ListChecks size={16} />
            Save {parsed.rounds.length} Rounds
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
