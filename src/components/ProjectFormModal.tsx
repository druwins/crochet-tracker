import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, FileText, FileUp, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  ACCENT_PALETTE,
  HOOK_SIZE_SUGGESTIONS,
  MAX_PROJECT_TIMES_MADE,
  YARN_MATERIAL_OPTIONS,
  YARN_WEIGHT_OPTIONS,
  cleanDocumentTitle,
  createId,
  detectPatternKind,
  formatFileSize,
  getProjectHooks,
  getProjectTimesMade,
  getProjectYarns,
  isProjectInactive,
  type CrochetProject,
  type HookEntry,
  type LibraryDocument,
  type PatternAbbreviation,
  type PatternRange,
  type YarnEntry,
} from '../types';
import {
  parseCrochetPatternText,
  parsePartNameAndRepeat,
  type ParsedSection,
} from '../lib/patternParser';
import {
  formatSuppliesDetectedSummary,
  hasParsedSupplies,
  mergeExtractedHooks,
  mergeExtractedYarns,
  mergeNotionsIntoNotes,
} from '../lib/suppliesParser';
import type { StartProjectFromLibraryPayload } from './LibraryDocViewer';
import { sanitizePageDraft } from '../lib/pageInput';

export interface ProjectPartSpec {
  name: string;
  repeatCount?: number;
}

export interface ProjectFormValues {
  name: string;
  hooks: HookEntry[];
  yarns: YarnEntry[];
  notes: string;
  accentColor: string;
  partSpecs: ProjectPartSpec[];
  /** Selected existing LibraryDocument id, if choosing from Pattern Library */
  libraryDocId?: string | null;
  /** Optional start page/chapter range within a collection */
  patternRange?: PatternRange;
  /** Newly uploaded file (will also be added to the Pattern Library) */
  file?: File | null;
  removeExistingFile?: boolean;
  /** Optional auto-parsed sections when starting from a Library chapter/page */
  autoParsedSections?: ParsedSection[];
  /** Optional extracted stitch abbreviations when starting from a Library chapter/page */
  abbreviations?: PatternAbbreviation[];
  /** Number of times this project has been made */
  timesMade?: number;
  /** Whether the project is marked inactive */
  inactive?: boolean;
}

interface ProjectFormModalProps {
  open: boolean;
  editingProject?: CrochetProject | null;
  libraryDocs: LibraryDocument[];
  seedFromLibrary?: StartProjectFromLibraryPayload | null;
  onClose: () => void;
  onSubmit: (values: ProjectFormValues) => Promise<void>;
  onDelete?: (project: CrochetProject) => Promise<void>;
}

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  open,
  editingProject,
  libraryDocs,
  seedFromLibrary,
  onClose,
  onSubmit,
  onDelete,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [hooks, setHooks] = useState<HookEntry[]>([]);
  const [yarns, setYarns] = useState<YarnEntry[]>([]);
  const [notes, setNotes] = useState('');
  const [timesMadeInput, setTimesMadeInput] = useState('0');
  const [inactive, setInactive] = useState(false);
  const [accentColor, setAccentColor] = useState<string>(ACCENT_PALETTE[0].hex);
  const [partsPreset, setPartsPreset] = useState<'single' | 'amigurumi' | 'custom'>('single');
  const [customParts, setCustomParts] = useState('Head, Body, Arms x2, Legs x2');

  // Pattern source choice: 'library' | 'upload' | 'none'
  const [sourceMode, setSourceMode] = useState<'library' | 'upload'>('upload');
  const [selectedLibraryId, setSelectedLibraryId] = useState<string>('');
  const [pdfStartPageInput, setPdfStartPageInput] = useState<string>('');
  const [pdfEndPageInput, setPdfEndPageInput] = useState<string>('');
  const [seededRange, setSeededRange] = useState<PatternRange | undefined>(undefined);
  const [autoImportRounds, setAutoImportRounds] = useState(true);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const autoParsedResult = useMemo(() => {
    if (!seedFromLibrary?.extractedText) return null;
    return parseCrochetPatternText(seedFromLibrary.extractedText, { expandRanges: true });
  }, [seedFromLibrary]);

  const autoParsed =
    autoParsedResult && autoParsedResult.rounds.length > 0 ? autoParsedResult : null;
  const autoParsedSupplies =
    autoParsedResult && hasParsedSupplies(autoParsedResult.supplies)
      ? autoParsedResult.supplies
      : null;

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setSelectedFile(null);
    setRemoveExistingFile(false);

    if (editingProject) {
      setName(editingProject.name);
      setHooks(getProjectHooks(editingProject).map((h) => ({ ...h })));
      setYarns(getProjectYarns(editingProject).map((y) => ({ ...y })));
      setNotes(editingProject.notes || '');
      setTimesMadeInput(String(getProjectTimesMade(editingProject)));
      setInactive(isProjectInactive(editingProject));
      setAccentColor(editingProject.accentColor || ACCENT_PALETTE[0].hex);
      setSeededRange(editingProject.pattern.range);
      setPdfStartPageInput(
        editingProject.pattern.range?.pdfStartPage
          ? String(editingProject.pattern.range.pdfStartPage)
          : ''
      );
      setPdfEndPageInput(
        editingProject.pattern.range?.pdfEndPage
          ? String(editingProject.pattern.range.pdfEndPage)
          : ''
      );
      if (editingProject.pattern.libraryDocId) {
        setSourceMode('library');
        setSelectedLibraryId(editingProject.pattern.libraryDocId);
      } else {
        setSourceMode(libraryDocs.length > 0 && editingProject.pattern.kind === 'none' ? 'library' : 'upload');
        setSelectedLibraryId('');
      }
      return;
    }

    // Creating a new project — check if seeded from a Library book chapter/page
    if (seedFromLibrary) {
      setName(seedFromLibrary.suggestedName);
      setHooks(
        autoParsedSupplies ? mergeExtractedHooks([], autoParsedSupplies.hooks) : []
      );
      setYarns(
        autoParsedSupplies ? mergeExtractedYarns([], autoParsedSupplies.yarns) : []
      );
      setNotes(
        autoParsedSupplies
          ? mergeNotionsIntoNotes('', autoParsedSupplies.notions, autoParsedSupplies.details)
          : ''
      );
      setAccentColor(ACCENT_PALETTE[0].hex);
      setTimesMadeInput('0');
      setInactive(false);
      setPartsPreset('single');
      setSourceMode('library');
      setSelectedLibraryId(seedFromLibrary.doc.id);
      setSeededRange(seedFromLibrary.range);
      setPdfStartPageInput(
        seedFromLibrary.range.pdfStartPage ? String(seedFromLibrary.range.pdfStartPage) : ''
      );
      setPdfEndPageInput(
        seedFromLibrary.range.pdfEndPage ? String(seedFromLibrary.range.pdfEndPage) : ''
      );
      setAutoImportRounds(true);
      return;
    }

    // Fresh new project
    setName('');
    setHooks([]);
    setYarns([]);
    setNotes('');
    setTimesMadeInput('0');
    setInactive(false);
    setAccentColor(ACCENT_PALETTE[0].hex);
    setPartsPreset('single');
    setCustomParts('Head, Body, Arms x2, Legs x2');
    setSeededRange(undefined);
    setPdfStartPageInput('');
    setPdfEndPageInput('');
    setSourceMode(libraryDocs.length > 0 ? 'library' : 'upload');
    setSelectedLibraryId('');
    setAutoImportRounds(false);
  }, [open, editingProject, seedFromLibrary, libraryDocs.length, autoParsedSupplies]);

  const selectedLibraryDoc = libraryDocs.find((d) => d.id === selectedLibraryId) ?? null;

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    setSelectedFile(file);
    setSelectedLibraryId('');
    setSourceMode('upload');
    setRemoveExistingFile(false);
    if (!name.trim()) {
      setName(cleanDocumentTitle(file.name));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    let partSpecs: ProjectPartSpec[] = [{ name: 'Main' }];
    if (!editingProject) {
      if (partsPreset === 'amigurumi') {
        partSpecs = [
          { name: 'Head' },
          { name: 'Body' },
          { name: 'Arms', repeatCount: 2 },
          { name: 'Legs', repeatCount: 2 },
        ];
      } else if (partsPreset === 'custom') {
        const split = customParts
          .split(',')
          .map((s) => parsePartNameAndRepeat(s))
          .filter((spec) => spec.name.length > 0);
        partSpecs = split.length > 0 ? split : [{ name: 'Main' }];
      }
    }

    // Build patternRange if applicable
    let finalRange: PatternRange | undefined = seededRange;
    const isPdfSource =
      selectedLibraryDoc?.kind === 'pdf' ||
      (selectedFile && detectPatternKind(selectedFile) === 'pdf') ||
      (!selectedLibraryDoc && !selectedFile && editingProject?.pattern.kind === 'pdf');

    if (isPdfSource && pdfStartPageInput.trim()) {
      const maxPages = selectedLibraryDoc?.pageCount || editingProject?.pattern.pageCount;
      const rawStart = Math.max(1, parseInt(pdfStartPageInput, 10) || 1);
      const start = maxPages ? Math.min(rawStart, maxPages) : rawStart;
      const endRaw = parseInt(pdfEndPageInput, 10);
      const clampedEnd =
        !Number.isNaN(endRaw) && endRaw >= start
          ? maxPages
            ? Math.min(endRaw, maxPages)
            : endRaw
          : undefined;
      finalRange = {
        pdfStartPage: start,
        pdfEndPage: clampedEnd,
        label: clampedEnd && clampedEnd > start ? `Pages ${start}–${clampedEnd}` : `Page ${start}`,
      };
    }

    const cleanedHooks = hooks
      .map((h) => ({
        id: h.id || createId('hook'),
        size: h.size.trim(),
        note: h.note?.trim() || undefined,
      }))
      .filter((h) => h.size.length > 0);

    const cleanedYarns = yarns
      .map((y) => ({
        id: y.id || createId('yarn'),
        name: y.name?.trim() || undefined,
        weight: y.weight?.trim() || undefined,
        color: y.color?.trim() || undefined,
        material: y.material?.trim() || undefined,
        ...(y.url ? { url: y.url } : {}),
      }))
      .filter((y) => Boolean(y.name || y.weight || y.color || y.material));

    const parsedTimesMade = parseInt(timesMadeInput, 10);
    const safeTimesMade =
      Number.isFinite(parsedTimesMade) && parsedTimesMade > 0
        ? Math.min(MAX_PROJECT_TIMES_MADE, parsedTimesMade)
        : 0;

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        hooks: cleanedHooks,
        yarns: cleanedYarns,
        notes: notes.trim(),
        timesMade: safeTimesMade > 0 ? safeTimesMade : undefined,
        inactive,
        accentColor,
        partSpecs,
        libraryDocId: sourceMode === 'library' && selectedLibraryId ? selectedLibraryId : null,
        patternRange: finalRange,
        file: sourceMode === 'upload' ? selectedFile : null,
        removeExistingFile,
        autoParsedSections:
          !editingProject && autoImportRounds && autoParsed ? autoParsed.sections : undefined,
        abbreviations:
          !editingProject && autoParsedSupplies?.abbreviations
            ? autoParsedSupplies.abbreviations
            : undefined,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const pickedKind = selectedFile ? detectPatternKind(selectedFile) : null;

  return (
    <ModalDialog
      open={open}
      title={
        editingProject
          ? 'Project Settings'
          : seedFromLibrary
            ? 'Start Project from Collection'
            : 'New Crochet Project'
      }
      subtitle={
        seedFromLibrary
          ? `Linked to "${seedFromLibrary.doc.title}" (${seedFromLibrary.range.label || 'saved spot'}) — no file duplication`
          : 'Reuse any book in your Pattern Library or upload a new PDF/EPUB'
      }
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        {/* Pattern Source Section */}
        <div className="field-label">
          <span>Pattern Source</span>

          {libraryDocs.length > 0 && !seedFromLibrary && (
            <div className="segmented-inline">
              <button
                type="button"
                className={sourceMode === 'library' ? 'is-active' : ''}
                onClick={() => setSourceMode('library')}
              >
                From Library ({libraryDocs.length})
              </button>
              <button
                type="button"
                className={sourceMode === 'upload' ? 'is-active' : ''}
                onClick={() => setSourceMode('upload')}
              >
                Upload New File
              </button>
            </div>
          )}

          {sourceMode === 'library' && libraryDocs.length > 0 ? (
            <div className="library-picker-box">
              <select
                className="text-input"
                value={selectedLibraryId}
                onChange={(e) => {
                  setSelectedLibraryId(e.target.value);
                  setSeededRange(undefined);
                  setRemoveExistingFile(false);
                }}
              >
                <option value="">No pattern attached (counter only)</option>
                {libraryDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title} ({doc.kind.toUpperCase()}
                    {doc.pageCount ? ` · ${doc.pageCount} ${doc.kind === 'epub' ? 'ch.' : 'pp.'}` : ''})
                  </option>
                ))}
              </select>

              {selectedLibraryDoc && (
                <div className="library-picked-hint">
                  <BookMarked size={15} className="accent-icon" />
                  <span>
                    Shared from Library
                    {seededRange?.label ? ` · Starts at ${seededRange.label}` : ''}
                  </span>
                </div>
              )}

              {selectedLibraryDoc?.kind === 'pdf' && (
                <div className="two-col-fields">
                  <label className="field-label">
                    <span>Pattern Start Page</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="next"
                      className="text-input"
                      placeholder="e.g. 42"
                      value={pdfStartPageInput}
                      onFocus={(e) => {
                        const el = e.currentTarget;
                        requestAnimationFrame(() => {
                          if (document.activeElement === el) el.select();
                        });
                      }}
                      onChange={(e) => setPdfStartPageInput(sanitizePageDraft(e.target.value))}
                    />
                  </label>
                  <label className="field-label">
                    <span>End Page (optional)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="done"
                      className="text-input"
                      placeholder="e.g. 45"
                      value={pdfEndPageInput}
                      onFocus={(e) => {
                        const el = e.currentTarget;
                        requestAnimationFrame(() => {
                          if (document.activeElement === el) el.select();
                        });
                      }}
                      onChange={(e) => setPdfEndPageInput(sanitizePageDraft(e.target.value))}
                    />
                  </label>
                </div>
              )}
            </div>
          ) : (
            <div className="file-drop-card">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.epub,.txt,.md,application/pdf,application/epub+zip,image/*"
                hidden
                onChange={(e) => {
                  handleFilePicked(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              {selectedFile ? (
                <div className="file-picked-row">
                  <FileText size={20} className="accent-icon" />
                  <div className="file-picked-meta">
                    <strong>{selectedFile.name}</strong>
                    <span>
                      {pickedKind?.toUpperCase() || 'FILE'} · {formatFileSize(selectedFile.size)} ·
                      Will also be saved to Library
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Change
                  </button>
                </div>
              ) : editingProject?.pattern.kind !== 'none' &&
                editingProject?.pattern.fileName &&
                !removeExistingFile ? (
                <div className="file-picked-row">
                  <FileText size={20} className="accent-icon" />
                  <div className="file-picked-meta">
                    <strong>{editingProject.pattern.libraryTitle || editingProject.pattern.fileName}</strong>
                    <span>{editingProject.pattern.kind.toUpperCase()} · Attached</span>
                  </div>
                  <div className="inline-btns">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger-text"
                      aria-label="Detach pattern"
                      onClick={() => setRemoveExistingFile(true)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="file-pick-trigger"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FileUp size={22} className="accent-icon" />
                  <div>
                    <strong>Upload PDF, EPUB, Image, or Text</strong>
                    <span>Browse Files or Google Drive — saved once to your Pattern Library</span>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Auto-import detected rounds & supplies when starting from a Library chapter/page */}
        {!editingProject && (autoParsed || autoParsedSupplies) && (
          <div className="auto-parse-banner">
            {autoParsed && (
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={autoImportRounds}
                  onChange={(e) => setAutoImportRounds(e.target.checked)}
                />
                <span>
                  <Sparkles size={14} className="accent-icon inline-icon" /> Auto-import{' '}
                  <strong>{autoParsed.rounds.length} rounds</strong>
                  {autoParsed.sections.length > 1
                    ? ` across ${autoParsed.sections.length} parts (${autoParsed.sections
                        .slice(0, 3)
                        .map((s) => (s.repeatCount && s.repeatCount > 1 ? `${s.name} ×${s.repeatCount}` : s.name))
                        .join(', ')}${autoParsed.sections.length > 3 ? '…' : ''})`
                    : autoParsed.sections[0]?.repeatCount && autoParsed.sections[0].repeatCount > 1
                      ? ` (make ${autoParsed.sections[0].repeatCount})`
                      : ''}{' '}
                  from this spot
                </span>
              </label>
            )}
            {autoParsedSupplies && (
              <p className="auto-parse-supplies-note">
                <Sparkles size={13} className="accent-icon inline-icon" /> Pre-filled supplies from
                pattern: <strong>{formatSuppliesDetectedSummary(autoParsedSupplies)}</strong>
              </p>
            )}
          </div>
        )}

        <label className="field-label">
          <span>Project Name *</span>
          <input
            type="text"
            className="text-input"
            required
            placeholder="e.g. Barnaby Bear, Granny Square Cardigan"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        {!editingProject && !(autoImportRounds && autoParsed && autoParsed.sections.length > 1) && (
          <div className="field-label">
            <span>Parts / Sections</span>
            <div className="preset-pills">
              <button
                type="button"
                className={`pill-btn ${partsPreset === 'single' ? 'is-active' : ''}`}
                onClick={() => setPartsPreset('single')}
              >
                Single (Main)
              </button>
              <button
                type="button"
                className={`pill-btn ${partsPreset === 'amigurumi' ? 'is-active' : ''}`}
                onClick={() => setPartsPreset('amigurumi')}
              >
                Amigurumi (Head, Body, Arms ×2, Legs ×2)
              </button>
              <button
                type="button"
                className={`pill-btn ${partsPreset === 'custom' ? 'is-active' : ''}`}
                onClick={() => setPartsPreset('custom')}
              >
                Custom
              </button>
            </div>
            {partsPreset === 'custom' && (
              <input
                type="text"
                className="text-input"
                value={customParts}
                onChange={(e) => setCustomParts(e.target.value)}
                placeholder="Head, Body, Ears x2, Sun Rays x6"
              />
            )}
          </div>
        )}

        {/* Multiple Hooks List */}
        <div className="supplies-editor-section">
          <div className="supplies-editor-head">
            <span>Hooks {hooks.length > 0 ? `(${hooks.length})` : ''}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setHooks((prev) => [...prev, { id: createId('hook'), size: '', note: '' }])
              }
            >
              <Plus size={14} />
              Add Hook
            </button>
          </div>

          <datalist id="hook-size-suggestions">
            {HOOK_SIZE_SUGGESTIONS.map((sz) => (
              <option key={sz} value={sz} />
            ))}
          </datalist>

          {hooks.length === 0 ? (
            <p className="muted-note">No hooks listed yet. Add one or more hook sizes.</p>
          ) : (
            <div className="supplies-rows">
              {hooks.map((hook, idx) => (
                <div key={hook.id} className="hook-editor-row">
                  <input
                    type="text"
                    list="hook-size-suggestions"
                    className="text-input"
                    placeholder="Size (e.g. 3.5 mm)"
                    aria-label={`Hook ${idx + 1} size`}
                    value={hook.size}
                    onChange={(e) =>
                      setHooks((prev) =>
                        prev.map((h) => (h.id === hook.id ? { ...h, size: e.target.value } : h))
                      )
                    }
                  />
                  <input
                    type="text"
                    className="text-input"
                    placeholder="For (e.g. Body, Trim)"
                    aria-label={`Hook ${idx + 1} note`}
                    value={hook.note || ''}
                    onChange={(e) =>
                      setHooks((prev) =>
                        prev.map((h) => (h.id === hook.id ? { ...h, note: e.target.value } : h))
                      )
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn danger-text"
                    aria-label={`Remove hook ${idx + 1}`}
                    onClick={() => setHooks((prev) => prev.filter((h) => h.id !== hook.id))}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Multiple Yarns List */}
        <div className="supplies-editor-section">
          <div className="supplies-editor-head">
            <span>Yarns {yarns.length > 0 ? `(${yarns.length})` : ''}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setYarns((prev) => [
                  ...prev,
                  { id: createId('yarn'), name: '', color: '', weight: '', material: '' },
                ])
              }
            >
              <Plus size={14} />
              Add Yarn
            </button>
          </div>

          {yarns.length === 0 ? (
            <p className="muted-note">
              No yarns listed yet. Add each yarn with its weight, color, and material.
            </p>
          ) : (
            <div className="supplies-rows">
              {yarns.map((yarn, idx) => (
                <div key={yarn.id} className="yarn-editor-card">
                  <div className="yarn-card-head">
                    <span className="yarn-card-index">Yarn {idx + 1}</span>
                    <button
                      type="button"
                      className="icon-btn subtle danger-text"
                      aria-label={`Remove yarn ${idx + 1}`}
                      onClick={() => setYarns((prev) => prev.filter((y) => y.id !== yarn.id))}
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div className="two-col-fields">
                    <input
                      type="text"
                      className="text-input"
                      placeholder="Color (e.g. Oatmeal)"
                      aria-label={`Yarn ${idx + 1} color`}
                      value={yarn.color || ''}
                      onChange={(e) =>
                        setYarns((prev) =>
                          prev.map((y) => (y.id === yarn.id ? { ...y, color: e.target.value } : y))
                        )
                      }
                    />
                    <input
                      type="text"
                      className="text-input"
                      placeholder="Brand / Role (optional)"
                      aria-label={`Yarn ${idx + 1} brand or role`}
                      value={yarn.name || ''}
                      onChange={(e) =>
                        setYarns((prev) =>
                          prev.map((y) => (y.id === yarn.id ? { ...y, name: e.target.value } : y))
                        )
                      }
                    />
                  </div>

                  <div className="two-col-fields">
                    <select
                      className="text-input"
                      aria-label={`Yarn ${idx + 1} weight`}
                      value={yarn.weight || ''}
                      onChange={(e) =>
                        setYarns((prev) =>
                          prev.map((y) => (y.id === yarn.id ? { ...y, weight: e.target.value } : y))
                        )
                      }
                    >
                      <option value="">Weight (optional)</option>
                      {YARN_WEIGHT_OPTIONS.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>

                    <select
                      className="text-input"
                      aria-label={`Yarn ${idx + 1} material`}
                      value={yarn.material || ''}
                      onChange={(e) =>
                        setYarns((prev) =>
                          prev.map((y) =>
                            y.id === yarn.id ? { ...y, material: e.target.value } : y
                          )
                        )
                      }
                    >
                      <option value="">Material (optional)</option>
                      {YARN_MATERIAL_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <label className="field-label">
          <span>Notes</span>
          <textarea
            className="text-input"
            rows={2}
            placeholder="Safety eye size, color changes, hook swaps…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        {editingProject && (
          <div className="two-col-fields">
            <div className="field-label">
              <span>Project Status</span>
              <div className="segmented-inline">
                <button
                  type="button"
                  className={!inactive ? 'is-active' : ''}
                  onClick={() => setInactive(false)}
                >
                  Active
                </button>
                <button
                  type="button"
                  className={inactive ? 'is-active' : ''}
                  onClick={() => setInactive(true)}
                >
                  Inactive
                </button>
              </div>
            </div>

            <label className="field-label">
              <span>Times Made</span>
              <input
                type="number"
                min={0}
                max={MAX_PROJECT_TIMES_MADE}
                className="text-input"
                value={timesMadeInput}
                onChange={(e) => setTimesMadeInput(e.target.value)}
              />
            </label>
          </div>
        )}

        <div className="field-label">
          <span>Color Tag</span>
          <div className="color-swatches">
            {ACCENT_PALETTE.map((swatch) => (
              <button
                key={swatch.id}
                type="button"
                className={`color-swatch ${accentColor === swatch.hex ? 'is-selected' : ''}`}
                style={{ backgroundColor: swatch.hex }}
                aria-label={swatch.label}
                title={swatch.label}
                onClick={() => setAccentColor(swatch.hex)}
              />
            ))}
          </div>
        </div>

        <div className="dialog-actions spread">
          {editingProject && onDelete ? (
            confirmDelete ? (
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  await onDelete(editingProject);
                  onClose();
                }}
              >
                Confirm Delete
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost danger-text"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={16} />
                Delete
              </button>
            )
          ) : (
            <span />
          )}

          <div className="inline-btns">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting || !name.trim()}>
              {submitting ? 'Saving…' : editingProject ? 'Save Changes' : 'Start Project'}
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
};
