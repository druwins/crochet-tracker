import React, { useMemo, useState, useEffect } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Globe,
  Layers,
  Link2,
  ListChecks,
  Palette,
  Plus,
  RefreshCw,
  Repeat2,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  applyParseDecisions,
  convertRawLinesToSteps,
  parseCrochetPatternText,
  type ParsedSection,
  type ParsedSupplies,
  type UnparsedDecision,
} from '../lib/patternParser';
import {
  formatSuppliesDetectedSummary,
  hasParsedSupplies,
} from '../lib/suppliesParser';
import { extractTextFromPatternHtml } from '../lib/htmlPatternExtract';
import type { PdfExtractMode } from '../lib/pdfLayout';
import {
  createId,
  formatRowRepeatRange,
  getRoundStepUnit,
  parseFoundationChainInfo,
  type RoundStep,
  type RowRepeatRule,
} from '../types';

interface HtmlPasteNotice {
  plainFallback: string;
  strippedBlocks: number;
  headingCount: number;
}

interface ManualRowDraft {
  id: string;
  label: string;
  instruction: string;
  stitchCount: string;
  afterNote: string;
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
    supplies?: ParsedSupplies,
    detectedRowRepeat?: RowRepeatRule
  ) => void;
  onImportSectionsAsParts: (
    sections: ParsedSection[],
    supplies?: ParsedSupplies
  ) => void;
  onImportSuppliesOnly?: (supplies: ParsedSupplies) => void;
}

function makeEmptyManualRow(index: number, prefix: 'Row ' | 'Rnd ' | 'Step ' = 'Row '): ManualRowDraft {
  return {
    id: createId('rnd'),
    label: `${prefix}${index}`,
    instruction: '',
    stitchCount: '',
    afterNote: '',
  };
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
  const [entryMode, setEntryMode] = useState<'auto' | 'manual'>('auto');
  const [rawText, setRawText] = useState(initialText);
  const [expandRanges, setExpandRanges] = useState(true);
  const [importSupplies, setImportSupplies] = useState(true);
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [pdfMode, setPdfMode] = useState<PdfExtractMode>('auto');
  const [reextracting, setReextracting] = useState(false);
  const [htmlPasteNotice, setHtmlPasteNotice] = useState<HtmlPasteNotice | null>(null);
  const [showAllPreview, setShowAllPreview] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, UnparsedDecision>>({});

  // Manual Builder state
  const [manualPrefix, setManualPrefix] = useState<'Row ' | 'Rnd ' | 'Step '>('Row ');
  const [manualFoundation, setManualFoundation] = useState('');
  const [manualRows, setManualRows] = useState<ManualRowDraft[]>([makeEmptyManualRow(1, 'Row ')]);
  const [manualLoopEnabled, setManualLoopEnabled] = useState(false);
  const [manualLoopStart, setManualLoopStart] = useState('2');
  const [manualLoopEnd, setManualLoopEnd] = useState('3');
  const [manualLoopTarget, setManualLoopTarget] = useState('');
  const [manualLoopNote, setManualLoopNote] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkLinesText, setBulkLinesText] = useState('');

  useEffect(() => {
    if (open) {
      setEntryMode('auto');
      setRawText(initialText);
      setPdfMode('auto');
      setImportSupplies(true);
      setHtmlPasteNotice(null);
      setShowAllPreview(false);
      setDecisions({});
      setManualPrefix('Row ');
      setManualFoundation('');
      setManualRows([makeEmptyManualRow(1, 'Row ')]);
      setManualLoopEnabled(false);
      setManualLoopStart('2');
      setManualLoopEnd('3');
      setManualLoopTarget('');
      setManualLoopNote('');
      setShowBulkPaste(false);
      setBulkLinesText('');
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
      setDecisions({});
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
    setDecisions({});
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

  const resolved = useMemo(
    () => applyParseDecisions(parsed, decisions),
    [parsed, decisions]
  );

  const hasMultipleSections = resolved.sections.length > 1;
  const singleSectionRepeat =
    resolved.sections.length === 1 &&
    resolved.sections[0].repeatCount &&
    resolved.sections[0].repeatCount > 1
      ? resolved.sections[0].repeatCount
      : undefined;
  const singleSectionRowRepeat =
    resolved.sections.length === 1 ? resolved.sections[0].rowRepeat : undefined;
  const hasAnyRowRepeat = resolved.sections.some((s) => Boolean(s.rowRepeat));
  const noteCount = useMemo(
    () =>
      resolved.rounds.reduce(
        (sum, r) => sum + (r.beforeNote ? 1 : 0) + (r.afterNote ? 1 : 0),
        0
      ),
    [resolved.rounds]
  );

  const detectedSupplies = hasParsedSupplies(parsed.supplies) ? parsed.supplies : undefined;
  const suppliesToImport = importSupplies ? detectedSupplies : undefined;
  const suppliesSummary = detectedSupplies ? formatSuppliesDetectedSummary(detectedSupplies) : '';

  const unresolvedCount = parsed.unparsedLines.filter(
    (item) => (decisions[item.id] ?? 'ignore') === 'ignore'
  ).length;

  const seedManualBuilderFromSteps = (
    steps: RoundStep[],
    rowRepeat?: RowRepeatRule
  ) => {
    if (steps.length === 0) {
      setManualRows([makeEmptyManualRow(1, manualPrefix)]);
      setManualFoundation('');
      setManualLoopEnabled(false);
    } else {
      const firstBefore = steps[0]?.beforeNote || '';
      const foundationInfo = parseFoundationChainInfo(firstBefore);
      setManualFoundation(foundationInfo ? foundationInfo.displayText : firstBefore);
      const inferredPrefix: 'Row ' | 'Rnd ' | 'Step ' = /^row/i.test(steps[0].label)
        ? 'Row '
        : /^(?:rnd|round|r\d)/i.test(steps[0].label)
          ? 'Rnd '
          : 'Step ';
      setManualPrefix(inferredPrefix);
      setManualRows(
        steps.map((s) => ({
          id: s.id,
          label: s.label,
          instruction: s.instruction,
          stitchCount: s.stitchCount || '',
          afterNote: s.afterNote || '',
        }))
      );
      if (rowRepeat) {
        setManualLoopEnabled(true);
        setManualLoopStart(String(rowRepeat.startRound));
        setManualLoopEnd(String(rowRepeat.endRound));
        setManualLoopTarget(
          rowRepeat.targetEndRound !== undefined ? String(rowRepeat.targetEndRound) : ''
        );
        setManualLoopNote(rowRepeat.note || '');
      } else {
        setManualLoopEnabled(false);
      }
    }
    setEntryMode('manual');
  };

  const handleConvertRawLinesToManual = (prefix: 'Row ' | 'Rnd ' | 'Step ') => {
    const converted = convertRawLinesToSteps(rawText, prefix);
    setManualPrefix(prefix);
    seedManualBuilderFromSteps(converted);
  };

  const handleBulkLinesConvert = () => {
    const converted = convertRawLinesToSteps(bulkLinesText, manualPrefix);
    if (converted.length === 0) return;
    setManualRows((prev) => {
      const nonEmpty = prev.filter((r) => r.instruction.trim().length > 0);
      const startNum = nonEmpty.length;
      const appended: ManualRowDraft[] = converted.map((s, idx) => ({
        id: s.id,
        label: s.label.startsWith(manualPrefix) ? `${manualPrefix}${startNum + idx + 1}` : s.label,
        instruction: s.instruction,
        stitchCount: s.stitchCount || '',
        afterNote: '',
      }));
      return [...nonEmpty, ...appended];
    });
    setBulkLinesText('');
    setShowBulkPaste(false);
  };

  const buildManualRoundsPayload = (): {
    rounds: RoundStep[];
    rowRepeat?: RowRepeatRule;
  } => {
    const validDrafts = manualRows.filter((r) => r.instruction.trim().length > 0);
    const rounds: RoundStep[] = validDrafts.map((draft, idx) => {
      const num = idx + 1;
      const beforeNote =
        idx === 0 && manualFoundation.trim()
          ? /^foundation\b|^starting\s+chain\b|^ch(?:ain)?\s+\d+/i.test(manualFoundation.trim())
            ? manualFoundation.trim()
            : `Foundation: ${manualFoundation.trim()}`
          : undefined;
      return {
        id: draft.id || createId('rnd'),
        number: num,
        label: draft.label.trim() || `${manualPrefix}${num}`,
        instruction: draft.instruction.trim(),
        ...(draft.stitchCount.trim() ? { stitchCount: draft.stitchCount.trim() } : {}),
        ...(beforeNote ? { beforeNote } : {}),
        ...(draft.afterNote.trim() ? { afterNote: draft.afterNote.trim() } : {}),
      };
    });

    let rowRepeat: RowRepeatRule | undefined;
    if (manualLoopEnabled && rounds.length > 0) {
      const start = parseInt(manualLoopStart, 10);
      const end = parseInt(manualLoopEnd, 10);
      if (
        Number.isFinite(start) &&
        Number.isFinite(end) &&
        start >= 1 &&
        end >= start &&
        end <= rounds.length
      ) {
        const target = parseInt(manualLoopTarget, 10);
        rowRepeat = {
          startRound: start,
          endRound: end,
          ...(Number.isFinite(target) && target > end ? { targetEndRound: target } : {}),
          ...(manualLoopNote.trim() ? { note: manualLoopNote.trim() } : {}),
        };
      }
    }

    return { rounds, rowRepeat };
  };

  const manualValidCount = manualRows.filter((r) => r.instruction.trim().length > 0).length;
  const visiblePreviewRounds = showAllPreview
    ? resolved.rounds
    : resolved.rounds.slice(0, 6);

  return (
    <ModalDialog
      open={open}
      title="Import Pattern Steps"
      subtitle={
        sourceLabel
          ? `Extracted from ${sourceLabel} — review decisions or edit manually before saving`
          : 'Auto-parse pasted patterns with transparent review, or build steps manually'
      }
      onClose={onClose}
    >
      <div className="form-stack">
        {/* Mode switcher: Auto-Parse vs Manual Builder */}
        <div className="segmented-inline">
          <button
            type="button"
            className={entryMode === 'auto' ? 'is-active' : ''}
            onClick={() => setEntryMode('auto')}
          >
            <Sparkles size={14} />
            <span>Auto-Parse Text</span>
          </button>
          <button
            type="button"
            className={entryMode === 'manual' ? 'is-active' : ''}
            onClick={() => setEntryMode('manual')}
          >
            <Edit3 size={14} />
            <span>
              Manual Builder {manualValidCount > 0 ? `(${manualValidCount})` : ''}
            </span>
          </button>
        </div>

        {entryMode === 'auto' ? (
          <>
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
                  setDecisions({});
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
                    setDecisions({});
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

            {/* Interactive Decisions Card when parser finds uncertain / unparsed lines */}
            {parsed.unparsedLines.length > 0 && (
              <div className="parse-review-box" role="region" aria-label="Lines needing your decision">
                <div className="parse-review-head">
                  <div className="parse-review-title">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span>
                      <strong>{parsed.unparsedLines.length}</strong>{' '}
                      {parsed.unparsedLines.length === 1 ? 'line wasn’t' : 'lines weren’t'} matched
                      automatically
                    </span>
                  </div>
                  {parsed.unparsedLines.length > 1 && unresolvedCount > 0 && (
                    <button
                      type="button"
                      className="btn-link-inline"
                      onClick={() => {
                        const next: Record<string, UnparsedDecision> = { ...decisions };
                        for (const item of parsed.unparsedLines) {
                          next[item.id] = item.suggestedAction;
                        }
                        setDecisions(next);
                      }}
                    >
                      Apply suggested
                    </button>
                  )}
                </div>
                <p className="parse-review-sub">
                  Choose how to include each line, or leave it ignored:
                </p>

                <ul className="parse-review-list">
                  {parsed.unparsedLines.map((item) => {
                    const chosen = decisions[item.id] ?? 'ignore';
                    return (
                      <li key={item.id} className={`parse-review-item is-${chosen}`}>
                        <div className="parse-review-line-meta">
                          <span className="parse-review-section-tag">{item.sectionName}</span>
                          <span className="parse-review-line-text">{item.text}</span>
                        </div>
                        <div className="parse-review-actions" role="group" aria-label={`Action for line ${item.lineNumber}`}>
                          {(
                            [
                              { key: 'ignore', label: 'Ignore' },
                              { key: 'step', label: '+ Step' },
                              { key: 'foundation', label: 'Foundation' },
                              { key: 'note', label: 'Note' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              className={`review-choice-pill ${chosen === opt.key ? 'is-selected' : ''} ${chosen === 'ignore' && item.suggestedAction === opt.key ? 'is-suggested' : ''}`}
                              onClick={() =>
                                setDecisions((prev) => ({
                                  ...prev,
                                  [item.id]: opt.key,
                                }))
                              }
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Live Parse Preview */}
            <div className="parse-preview-box">
              <div className="parse-preview-head-row">
                <div className="parse-preview-head">
                  {resolved.rounds.length > 0 && unresolvedCount === 0 ? (
                    <CheckCircle2 size={15} className="done-icon" aria-hidden="true" />
                  ) : (
                    <Sparkles size={15} aria-hidden="true" />
                  )}
                  <span>
                    Detected <strong>{resolved.rounds.length}</strong>{' '}
                    {resolved.rounds.length === 1 ? 'step' : 'steps'}
                    {hasMultipleSections ? ` across ${resolved.sections.length} parts` : ''}
                    {singleSectionRepeat ? ` · make ${singleSectionRepeat}` : ''}
                    {noteCount > 0 ? ` · ${noteCount} ${noteCount === 1 ? 'note' : 'notes'}` : ''}
                  </span>
                </div>

                {resolved.rounds.length > 0 && (
                  <button
                    type="button"
                    className="btn-link-inline"
                    onClick={() =>
                      seedManualBuilderFromSteps(resolved.rounds, singleSectionRowRepeat)
                    }
                    title="Edit parsed steps directly in Manual Builder before saving"
                  >
                    Edit manually
                  </button>
                )}
              </div>

              {(hasMultipleSections || singleSectionRepeat || hasAnyRowRepeat) && (
                <div className="parse-sections-chips">
                  {resolved.sections.map((sec) => {
                    const unit = getRoundStepUnit(sec.rounds[0]?.label);
                    return (
                      <span key={sec.name} className="parse-section-chip">
                        <span>{sec.name}</span>
                        {sec.repeatCount && sec.repeatCount > 1 && (
                          <span className="parse-section-repeat">
                            <Repeat2 size={11} aria-hidden="true" />×{sec.repeatCount}
                          </span>
                        )}
                        {sec.rowRepeat && (
                          <span
                            className="parse-section-repeat is-loop"
                            title={
                              sec.rowRepeat.note ||
                              `Repeats ${formatRowRepeatRange(sec.rowRepeat, unit)}`
                            }
                          >
                            <RefreshCw size={10} aria-hidden="true" />
                            {formatRowRepeatRange(sec.rowRepeat, unit)}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}

              {resolved.rounds.length === 0 ? (
                <div className="parse-empty-recovery">
                  <p className="muted-note">
                    {detectedSupplies
                      ? 'No numbered steps recognized yet — you can save the detected supplies below, or turn lines into steps manually.'
                      : rawText.trim()
                        ? 'Couldn’t confidently detect standard Row/Round headers in this text.'
                        : (
                          <>
                            Paste a pattern with lines like <code>Row 1:</code>, <code>Rnd 1:</code>, or{' '}
                            <code>1.</code> — or switch to <strong>Manual Builder</strong>.
                          </>
                        )}
                  </p>
                  {rawText.trim() && (
                    <div className="parse-recovery-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleConvertRawLinesToManual('Row ')}
                      >
                        <ListChecks size={14} />
                        Turn each line into a Row
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleConvertRawLinesToManual('Step ')}
                      >
                        Turn lines into Steps
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setEntryMode('manual')}
                      >
                        <Edit3 size={14} />
                        Build Manually
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <ul className="parse-preview-list">
                    {visiblePreviewRounds.map((step) => {
                      const foundationInfo = parseFoundationChainInfo(step.beforeNote);
                      return (
                        <React.Fragment key={step.id}>
                          {step.beforeNote && (
                            <li
                              className={`preview-note-row ${foundationInfo ? 'is-foundation' : ''}`}
                            >
                              <span
                                className={`preview-note-tag ${foundationInfo ? 'is-foundation' : ''}`}
                              >
                                {foundationInfo ? (
                                  <>
                                    <Link2 size={10} aria-hidden="true" />
                                    {foundationInfo.chainCount
                                      ? `Foundation · ${foundationInfo.chainCount}`
                                      : 'Foundation'}
                                  </>
                                ) : (
                                  'Note'
                                )}
                              </span>
                              <span className="preview-round-text">
                                {foundationInfo ? foundationInfo.displayText : step.beforeNote}
                              </span>
                            </li>
                          )}
                          <li>
                            <span className="preview-round-tag">{step.label}</span>
                            <span className="preview-round-text">{step.instruction}</span>
                            {step.stitchCount && (
                              <span className="stitch-pill">{step.stitchCount}</span>
                            )}
                          </li>
                          {step.afterNote && (
                            <li className="preview-note-row">
                              <span className="preview-note-tag">Note</span>
                              <span className="preview-round-text">{step.afterNote}</span>
                            </li>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </ul>
                  {resolved.rounds.length > 6 && (
                    <button
                      type="button"
                      className="preview-expand-btn"
                      onClick={() => setShowAllPreview((v) => !v)}
                    >
                      {showAllPreview ? (
                        <>
                          <ChevronUp size={14} aria-hidden="true" />
                          <span>Show fewer</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown size={14} aria-hidden="true" />
                          <span>Show all {resolved.rounds.length} steps</span>
                        </>
                      )}
                    </button>
                  )}
                </>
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
                            {[y.color, y.name || y.weight || y.material]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                      ))}
                      {(detectedSupplies.details?.length ?? 0) > 0 && (
                        <span className="parse-supply-chip is-muted">
                          +{detectedSupplies.details!.length} detail
                          {detectedSupplies.details!.length === 1 ? '' : 's'} in notes
                        </span>
                      )}
                      {detectedSupplies.notions.length > 0 && (
                        <span className="parse-supply-chip is-muted">
                          +{detectedSupplies.notions.length} in notes (
                          {detectedSupplies.notions.slice(0, 2).join(', ')}
                          {detectedSupplies.notions.length > 2 ? '…' : ''})
                        </span>
                      )}
                      {(detectedSupplies.abbreviations?.length ?? 0) > 0 && (
                        <span className="parse-supply-chip">
                          <BookOpen size={11} aria-hidden="true" />
                          <span>
                            {detectedSupplies.abbreviations!.length} abbreviations (
                            {detectedSupplies.abbreviations!
                              .slice(0, 4)
                              .map((a) => a.abbr)
                              .join(', ')}
                            {detectedSupplies.abbreviations!.length > 4 ? '…' : ''})
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Replace vs Append choice */}
            {resolved.rounds.length > 0 && (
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
              {resolved.rounds.length === 0 && suppliesToImport && onImportSuppliesOnly ? (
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
                      disabled={resolved.rounds.length === 0}
                      onClick={() => {
                        onImportSectionsAsParts(resolved.sections, suppliesToImport);
                        onClose();
                      }}
                    >
                      <Layers size={16} />
                      Import {resolved.sections.length} Parts
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={resolved.rounds.length === 0}
                    onClick={() => {
                      onImportIntoCurrentPart(
                        resolved.rounds,
                        importMode,
                        singleSectionRepeat,
                        suppliesToImport,
                        singleSectionRowRepeat
                      );
                      onClose();
                    }}
                  >
                    <ListChecks size={16} />
                    Save {resolved.rounds.length}{' '}
                    {resolved.rounds.length === 1 ? 'Step' : 'Steps'}
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          /* ==================== Manual Builder Mode ==================== */
          <div className="manual-builder-stack">
            <label className="field-label">
              <span>
                <Link2 size={13} className="inline-icon" aria-hidden="true" /> Foundation Chain
                (optional)
              </span>
              <input
                type="text"
                className="text-input"
                placeholder="e.g. Chain 28 (or any even number)"
                value={manualFoundation}
                onChange={(e) => setManualFoundation(e.target.value)}
              />
            </label>

            <div className="manual-builder-toolbar">
              <div className="manual-prefix-pills" role="group" aria-label="Default label prefix">
                {(
                  [
                    { value: 'Row ', label: 'Rows' },
                    { value: 'Rnd ', label: 'Rounds' },
                    { value: 'Step ', label: 'Steps' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`pill-btn ${manualPrefix === opt.value ? 'is-active' : ''}`}
                    onClick={() => setManualPrefix(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowBulkPaste((v) => !v)}
              >
                {showBulkPaste ? 'Hide paste helper' : 'Paste lines → steps'}
              </button>
            </div>

            {showBulkPaste && (
              <div className="manual-bulk-box">
                <textarea
                  className="text-input code-textarea"
                  rows={4}
                  placeholder="Paste one step per line (no Row/Rnd prefix needed)…"
                  value={bulkLinesText}
                  onChange={(e) => setBulkLinesText(e.target.value)}
                />
                <div className="inline-round-form-row">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowBulkPaste(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!bulkLinesText.trim()}
                    onClick={handleBulkLinesConvert}
                  >
                    Add lines as {manualPrefix.trim()}s
                  </button>
                </div>
              </div>
            )}

            <div className="manual-rows-list">
              {manualRows.map((row, idx) => (
                <div key={row.id} className="manual-row-card">
                  <div className="manual-row-top">
                    <input
                      type="text"
                      className="text-input manual-label-input"
                      aria-label={`Step ${idx + 1} label`}
                      placeholder={`${manualPrefix}${idx + 1}`}
                      value={row.label}
                      onChange={(e) =>
                        setManualRows((prev) =>
                          prev.map((r) => (r.id === row.id ? { ...r, label: e.target.value } : r))
                        )
                      }
                    />
                    <input
                      type="text"
                      className="text-input manual-stitch-input"
                      aria-label={`Step ${idx + 1} stitch count`}
                      placeholder="Stitches"
                      value={row.stitchCount}
                      onChange={(e) =>
                        setManualRows((prev) =>
                          prev.map((r) =>
                            r.id === row.id ? { ...r, stitchCount: e.target.value } : r
                          )
                        )
                      }
                    />
                    <button
                      type="button"
                      className="icon-btn subtle danger-text"
                      aria-label={`Delete step ${idx + 1}`}
                      disabled={manualRows.length <= 1}
                      onClick={() =>
                        setManualRows((prev) => prev.filter((r) => r.id !== row.id))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <input
                    type="text"
                    className="text-input"
                    aria-label={`Step ${idx + 1} instruction`}
                    placeholder="Stitch instruction (e.g. Ch 1, sc across. Turn.)"
                    value={row.instruction}
                    onChange={(e) =>
                      setManualRows((prev) =>
                        prev.map((r) =>
                          r.id === row.id ? { ...r, instruction: e.target.value } : r
                        )
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && idx === manualRows.length - 1 && row.instruction.trim()) {
                        e.preventDefault();
                        setManualRows((prev) => [
                          ...prev,
                          makeEmptyManualRow(prev.length + 1, manualPrefix),
                        ]);
                      }
                    }}
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setManualRows((prev) => [
                  ...prev,
                  makeEmptyManualRow(prev.length + 1, manualPrefix),
                ])
              }
            >
              <Plus size={15} />
              Add {manualPrefix.trim()}
            </button>

            {/* Optional Repeating Row Cycle right in the Manual Builder */}
            {manualValidCount >= 1 && (
              <div className="manual-loop-section">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={manualLoopEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setManualLoopEnabled(next);
                      if (next) {
                        const defaultStart = manualValidCount >= 2 ? 2 : 1;
                        setManualLoopStart(String(defaultStart));
                        setManualLoopEnd(String(manualValidCount));
                      }
                    }}
                  />
                  <span>
                    <RefreshCw size={13} className="inline-icon" aria-hidden="true" /> Repeat a
                    range of {manualPrefix === 'Rnd ' ? 'rounds' : 'rows'}
                  </span>
                </label>

                {manualLoopEnabled && (
                  <div className="manual-loop-fields">
                    <div className="two-col-fields">
                      <label className="field-label">
                        <span>From #</span>
                        <input
                          type="number"
                          min={1}
                          max={manualValidCount}
                          className="text-input"
                          value={manualLoopStart}
                          onChange={(e) => setManualLoopStart(e.target.value)}
                        />
                      </label>
                      <label className="field-label">
                        <span>Through #</span>
                        <input
                          type="number"
                          min={1}
                          max={manualValidCount}
                          className="text-input"
                          value={manualLoopEnd}
                          onChange={(e) => setManualLoopEnd(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="two-col-fields">
                      <label className="field-label">
                        <span>Stop at # (blank = desired size)</span>
                        <input
                          type="number"
                          min={2}
                          max={999}
                          className="text-input"
                          placeholder="Open-ended"
                          value={manualLoopTarget}
                          onChange={(e) => setManualLoopTarget(e.target.value)}
                        />
                      </label>
                      <label className="field-label">
                        <span>Reminder (optional)</span>
                        <input
                          type="text"
                          className="text-input"
                          placeholder='e.g. until 8" tall'
                          value={manualLoopNote}
                          onChange={(e) => setManualLoopNote(e.target.value)}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="segmented-inline">
              <button
                type="button"
                className={importMode === 'replace' ? 'is-active' : ''}
                onClick={() => setImportMode('replace')}
              >
                Replace &ldquo;{activePartName}&rdquo;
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
              <button
                type="button"
                className="btn btn-primary"
                disabled={manualValidCount === 0}
                onClick={() => {
                  const payload = buildManualRoundsPayload();
                  onImportIntoCurrentPart(
                    payload.rounds,
                    importMode,
                    undefined,
                    suppliesToImport,
                    payload.rowRepeat
                  );
                  onClose();
                }}
              >
                <ListChecks size={16} />
                Save {manualValidCount} {manualValidCount === 1 ? 'Step' : 'Steps'}
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
