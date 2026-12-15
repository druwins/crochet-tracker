export type PatternKind = 'none' | 'pdf' | 'epub' | 'image' | 'text';

export interface RoundStep {
  id: string;
  number: number;
  label: string;
  instruction: string;
  stitchCount?: string;
  note?: string;
  /** Optional pattern instruction to follow before starting this round (e.g. foundation chain, starting yarn) */
  beforeNote?: string;
  /** Optional pattern instruction to follow after finishing this round (e.g. color change, safety eyes, stuffing, fasten off) */
  afterNote?: string;
}

export interface PatternRange {
  pdfStartPage?: number;
  pdfEndPage?: number;
  epubChapterIndex?: number;
  label?: string;
}

export interface PatternBookmark {
  pdfPage?: number;
  pdfZoom?: number;
  epubChapterIndex?: number;
  scrollRatio?: number;
  markerRatio?: number;
  markerVisible?: boolean;
  label?: string;
}

export interface RowRepeatRule {
  /** First round/row number in the repeating cycle (inclusive), e.g. 2 */
  startRound: number;
  /** Last round/row number in the repeating cycle (inclusive), e.g. 3 */
  endRound: number;
  /** Optional target final row/round number (e.g. 25); omitted for open-ended "until desired size" */
  targetEndRound?: number;
  /** Optional template row/round number recommended to end on (e.g. 3 for "ending after a Row 3 repeat") */
  endOnRound?: number;
  /** Optional pattern note (e.g. 'until the square measures about 7.5"–8" tall (around 24–28 rows total)') */
  note?: string;
}

export interface PatternAbbreviation {
  abbr: string;
  meaning: string;
}

export interface ProjectPart {
  id: string;
  name: string;
  currentRound: number;
  stitchCounter: number;
  rounds: RoundStep[];
  completed: boolean;
  bookmark?: PatternBookmark;
  /** Target number of identical pieces to make for this section (default 1, e.g. 2 legs, 6 sun rays) */
  repeatCount?: number;
  /** How many full pieces of this section have been completed (0..repeatCount) */
  completedRepeats?: number;
  /** Optional repeating row/round cycle within this part (e.g. repeat Rows 2–3 until desired size) */
  rowRepeat?: RowRepeatRule;
  /** Epoch ms when the current round was started (e.g. after tapping Done / Next Round) */
  roundStartedAt?: number;
}

export const MAX_PART_REPEATS = 99;

export interface LibraryDocument {
  id: string;
  title: string;
  author?: string;
  kind: Exclude<PatternKind, 'none'>;
  fileName: string;
  mimeType?: string;
  fileSize?: number;
  fileId?: string;
  textContent?: string;
  pageCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PatternMeta {
  kind: PatternKind;
  libraryDocId?: string;
  libraryTitle?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  fileId?: string;
  textContent?: string;
  pageCount?: number;
  range?: PatternRange;
}

export interface HookEntry {
  id: string;
  size: string;
  note?: string;
}

export interface YarnEntry {
  id: string;
  name?: string;
  weight?: string;
  color?: string;
  material?: string;
  url?: string;
}

export const HOOK_SIZE_SUGGESTIONS = [
  '2.0 mm',
  '2.25 mm (B-1)',
  '2.5 mm',
  '2.75 mm (C-2)',
  '3.0 mm',
  '3.25 mm (D-3)',
  '3.5 mm (E-4)',
  '3.75 mm (F-5)',
  '4.0 mm (G-6)',
  '4.5 mm (7)',
  '5.0 mm (H-8)',
  '5.5 mm (I-9)',
  '6.0 mm (J-10)',
  '6.5 mm (K-10.5)',
  '7.0 mm',
  '8.0 mm (L-11)',
  '9.0 mm (M/N-13)',
  '10.0 mm (N/P-15)',
] as const;

export const YARN_WEIGHT_OPTIONS = [
  '0 — Lace',
  '1 — Super Fine (Fingering)',
  '2 — Fine (Sport)',
  '3 — Light (DK)',
  '4 — Medium (Worsted)',
  '5 — Bulky',
  '6 — Super Bulky',
  '7 — Jumbo',
] as const;

export const YARN_MATERIAL_OPTIONS = [
  'Cotton',
  'Acrylic',
  'Wool',
  'Cotton / Acrylic Blend',
  'Wool / Acrylic Blend',
  'Chenille / Velvet',
  'Bamboo',
  'Alpaca',
  'Linen',
  'Mohair',
  'Polyester / Blanket',
  'T-Shirt / Cord',
  'Silk Blend',
  'Other',
] as const;

export interface CrochetProject {
  id: string;
  name: string;
  hooks?: HookEntry[];
  yarns?: YarnEntry[];
  /** Legacy single-string fields kept for backward compatibility */
  hookSize?: string;
  yarnInfo?: string;
  notes?: string;
  /** Pattern-specific stitch abbreviations extracted or entered by the user */
  abbreviations?: PatternAbbreviation[];
  /** How many times this project has been completed */
  timesMade?: number;
  /** When true, the project is not currently active / being worked on */
  inactive?: boolean;
  /** Epoch ms when the project was last logged as completed/made */
  lastMadeAt?: number;
  accentColor: string;
  pattern: PatternMeta;
  patternPosition: PatternBookmark;
  parts: ProjectPart[];
  activePartId: string;
  createdAt: number;
  updatedAt: number;
}

export interface StoredPatternFile {
  id: string;
  blob: Blob;
  name: string;
  mimeType: string;
  updatedAt: number;
}

export type WorkspaceTab = 'rounds' | 'pattern' | 'split';

export type ThemePreference = 'system' | 'light' | 'dark';

export const ACCENT_PALETTE = [
  { id: 'terracotta', label: 'Terracotta', hex: '#c25e44' },
  { id: 'sage', label: 'Sage', hex: '#5f7d65' },
  { id: 'ochre', label: 'Ochre', hex: '#c48b35' },
  { id: 'slate', label: 'Denim', hex: '#4c6d8c' },
  { id: 'plum', label: 'Berry', hex: '#8b4e6b' },
  { id: 'moss', label: 'Pine', hex: '#3d6b5e' },
] as const;

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function detectPatternKind(file: File): PatternKind {
  const lower = file.name.toLowerCase();
  const mime = file.type.toLowerCase();
  if (lower.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (lower.endsWith('.epub') || mime === 'application/epub+zip') return 'epub';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|bmp)$/.test(lower)) return 'image';
  if (mime.startsWith('text/') || /\.(txt|md)$/.test(lower)) return 'text';
  return 'none';
}

export function cleanDocumentTitle(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getProjectHooks(project: CrochetProject): HookEntry[] {
  if (project.hooks && project.hooks.length > 0) return project.hooks;
  if (project.hookSize?.trim()) {
    return [{ id: 'legacy_hook', size: project.hookSize.trim() }];
  }
  return [];
}

export function getProjectYarns(project: CrochetProject): YarnEntry[] {
  if (project.yarns && project.yarns.length > 0) return project.yarns;
  if (project.yarnInfo?.trim()) {
    return [{ id: 'legacy_yarn', name: project.yarnInfo.trim() }];
  }
  return [];
}

export function formatYarnShortWeight(weight?: string): string {
  if (!weight) return '';
  // "4 — Medium (Worsted)" -> "Worsted" or "DK" or "Bulky"
  const paren = weight.match(/\(([^)]+)\)/);
  if (paren) return paren[1];
  const dash = weight.split('—')[1];
  return (dash ?? weight).trim();
}

export function formatSuppliesSummary(project: CrochetProject): string {
  const hooks = getProjectHooks(project);
  const yarns = getProjectYarns(project);
  const chunks: string[] = [];

  if (hooks.length === 1) {
    chunks.push(hooks[0].size);
  } else if (hooks.length === 2) {
    chunks.push(`${hooks[0].size}, ${hooks[1].size}`);
  } else if (hooks.length > 2) {
    chunks.push(`${hooks[0].size} +${hooks.length - 1} hooks`);
  }

  if (yarns.length === 1) {
    const y = yarns[0];
    const parts = [
      y.color,
      formatYarnShortWeight(y.weight),
      y.material,
      !y.color && !y.weight && !y.material ? y.name : undefined,
    ].filter(Boolean);
    if (parts.length > 0) chunks.push(parts.join(' '));
  } else if (yarns.length > 1) {
    const colors = yarns.map((y) => y.color || y.name).filter(Boolean);
    const preview =
      colors.length > 0
        ? ` (${colors.slice(0, 2).join(', ')}${colors.length > 2 ? '…' : ''})`
        : '';
    chunks.push(`${yarns.length} yarns${preview}`);
  }

  return chunks.join(' · ');
}

export function getPartRepeatCount(part: Pick<ProjectPart, 'repeatCount'>): number {
  const raw = part.repeatCount;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  return Math.max(1, Math.min(MAX_PART_REPEATS, Math.floor(raw)));
}

export function getPartCompletedRepeats(
  part: Pick<ProjectPart, 'repeatCount' | 'completedRepeats' | 'completed'>
): number {
  const total = getPartRepeatCount(part);
  if (total <= 1) {
    return part.completed ? 1 : 0;
  }
  if (typeof part.completedRepeats === 'number' && Number.isFinite(part.completedRepeats)) {
    return Math.max(0, Math.min(total, Math.floor(part.completedRepeats)));
  }
  return part.completed ? total : 0;
}

export function getPartActivePieceNumber(
  part: Pick<ProjectPart, 'repeatCount' | 'completedRepeats' | 'completed'>
): number {
  const total = getPartRepeatCount(part);
  const done = getPartCompletedRepeats(part);
  return Math.min(total, done + 1);
}

export function isPartCompleted(
  part: Pick<ProjectPart, 'repeatCount' | 'completedRepeats' | 'completed'>
): boolean {
  const total = getPartRepeatCount(part);
  if (total <= 1) return Boolean(part.completed);
  return getPartCompletedRepeats(part) >= total;
}

export function updatePartRepeatCount(part: ProjectPart, nextRepeatCount: number): ProjectPart {
  const nextTotal = Math.max(
    1,
    Math.min(MAX_PART_REPEATS, Math.floor(Number.isFinite(nextRepeatCount) ? nextRepeatCount : 1))
  );
  const prevDone = getPartCompletedRepeats(part);

  if (nextTotal <= 1) {
    const { repeatCount: _rc, completedRepeats: _cr, ...rest } = part;
    return {
      ...rest,
      completed: prevDone >= 1,
    };
  }

  const nextDone = Math.min(prevDone, nextTotal);
  return {
    ...part,
    repeatCount: nextTotal,
    completedRepeats: nextDone,
    completed: nextDone >= nextTotal,
  };
}

export function setPartCompletedRepeats(
  part: ProjectPart,
  nextCompleted: number,
  options?: { resetRound?: boolean }
): ProjectPart {
  const total = getPartRepeatCount(part);
  const safeVal = Number.isFinite(nextCompleted) ? Math.floor(nextCompleted) : 0;

  if (total <= 1) {
    const { repeatCount: _rc, completedRepeats: _cr, ...rest } = part;
    return {
      ...rest,
      completed: safeVal >= 1,
    };
  }

  const clamped = Math.max(0, Math.min(total, safeVal));
  const allDone = clamped >= total;
  const firstRound = part.rounds[0]?.number ?? 1;

  if (options?.resetRound && !allDone) {
    return {
      ...part,
      repeatCount: total,
      completedRepeats: clamped,
      completed: false,
      currentRound: firstRound,
      stitchCounter: 0,
      roundStartedAt: Date.now(),
    };
  }

  return {
    ...part,
    repeatCount: total,
    completedRepeats: clamped,
    completed: allDone,
  };
}

export function completeCurrentPartPiece(part: ProjectPart): {
  updated: ProjectPart;
  completedCount: number;
  totalCount: number;
  finishedAll: boolean;
} {
  const total = getPartRepeatCount(part);
  if (total <= 1) {
    return {
      updated: { ...part, completed: true },
      completedCount: 1,
      totalCount: 1,
      finishedAll: true,
    };
  }

  const currentDone = getPartCompletedRepeats(part);
  const nextDone = Math.min(total, currentDone + 1);
  const finishedAll = nextDone >= total;
  const updated = setPartCompletedRepeats(part, nextDone, { resetRound: !finishedAll });
  return {
    updated,
    completedCount: nextDone,
    totalCount: total,
    finishedAll,
  };
}

export function finishAndRestartPartPiece(part: ProjectPart): {
  updated: ProjectPart;
  completedCount: number;
  totalCount: number;
} {
  const firstRound = part.rounds[0]?.number ?? 1;
  const currentTotal = getPartRepeatCount(part);
  const currentDone = getPartCompletedRepeats(part);
  const alreadyAllDone = isPartCompleted(part);

  // If the part was already marked done, keep existing completed count and add one more piece to work.
  // Otherwise, credit the piece the user just finished and ensure there is a next piece ready at R1.
  const nextCompleted = alreadyAllDone
    ? currentDone
    : Math.min(MAX_PART_REPEATS, currentDone + 1);
  const nextTotal = Math.min(MAX_PART_REPEATS, Math.max(currentTotal, nextCompleted + 1));

  if (nextTotal <= 1) {
    return {
      updated: {
        ...part,
        completed: false,
        currentRound: firstRound,
        stitchCounter: 0,
        roundStartedAt: Date.now(),
      },
      completedCount: nextCompleted,
      totalCount: 1,
    };
  }

  const clampedCompleted = Math.min(nextCompleted, nextTotal - 1);
  return {
    updated: {
      ...part,
      repeatCount: nextTotal,
      completedRepeats: clampedCompleted,
      completed: false,
      currentRound: firstRound,
      stitchCounter: 0,
      roundStartedAt: Date.now(),
    },
    completedCount: clampedCompleted,
    totalCount: nextTotal,
  };
}

export function findNextIncompletePart(
  parts: ProjectPart[],
  activePartId: string
): ProjectPart | null {
  if (parts.length <= 1) return null;
  const activeIdx = parts.findIndex((p) => p.id === activePartId);
  const startIdx = activeIdx >= 0 ? activeIdx : 0;

  for (let offset = 1; offset < parts.length; offset++) {
    const candidate = parts[(startIdx + offset) % parts.length];
    if (candidate.id !== activePartId && !isPartCompleted(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function togglePartCompleted(part: ProjectPart): ProjectPart {
  const total = getPartRepeatCount(part);
  if (total <= 1) {
    return { ...part, completed: !part.completed };
  }
  const done = getPartCompletedRepeats(part);
  if (done >= total) {
    return setPartCompletedRepeats(part, Math.max(0, total - 1));
  }
  return setPartCompletedRepeats(part, total);
}

export function getPartOverallProgressPct(part: ProjectPart): number | null {
  const totalRepeats = getPartRepeatCount(part);
  const doneRepeats = getPartCompletedRepeats(part);
  const effectiveTotal = getPartEffectiveTotalRounds(part);

  if (totalRepeats > 1) {
    if (doneRepeats >= totalRepeats) return 100;
    if (effectiveTotal !== null && effectiveTotal > 0) {
      const currentIdx = part.rounds.findIndex((r) => r.number === part.currentRound);
      const completedInCurrent =
        part.rowRepeat
          ? Math.min(Math.max(part.currentRound, 0), effectiveTotal)
          : currentIdx >= 0
            ? currentIdx + 1
            : Math.min(Math.max(part.currentRound, 0), effectiveTotal);
      const totalUnits = totalRepeats * effectiveTotal;
      const doneUnits = doneRepeats * effectiveTotal + completedInCurrent;
      return Math.min(100, Math.round((doneUnits / totalUnits) * 100));
    }
    return Math.min(100, Math.round((doneRepeats / totalRepeats) * 100));
  }

  if (effectiveTotal !== null && effectiveTotal > 0) {
    if (part.completed) return 100;
    return Math.min(
      100,
      Math.round((Math.min(part.currentRound, effectiveTotal) / effectiveTotal) * 100)
    );
  }
  if (part.completed) return 100;
  return null;
}

export interface ResolvedRoundStep extends RoundStep {
  /** True when synthesized dynamically from part.rowRepeat */
  isRepeatVirtual?: boolean;
  /** Label of the source template round/row (e.g. "Row 2") */
  repeatSourceLabel?: string;
  /** Number of the source template round/row (e.g. 2) */
  repeatSourceNumber?: number;
  /** 1-based repeat cycle number (original rows are cycle 1, first repeat is cycle 2, etc.) */
  repeatCycle?: number;
  /** True when this virtual repeat row matches rowRepeat.endOnRound */
  matchesEndOnRound?: boolean;
}

function getLabelPrefixFromStep(label: string): string {
  const m = label.match(/^(Row\s+|Rnd\s+|Round\s+|Rd\s+|R)/i);
  if (!m) return 'R';
  const raw = m[1];
  if (/^row/i.test(raw)) return 'Row ';
  if (/^round/i.test(raw)) return 'Rnd ';
  if (/^rnd/i.test(raw)) return 'Rnd ';
  if (/^rd/i.test(raw)) return 'Rnd ';
  return 'R';
}

export function isValidRowRepeatRule(
  rule: RowRepeatRule | undefined,
  rounds: RoundStep[]
): rule is RowRepeatRule {
  if (!rule) return false;
  if (
    !Number.isFinite(rule.startRound) ||
    !Number.isFinite(rule.endRound) ||
    rule.startRound < 1 ||
    rule.endRound < rule.startRound
  ) {
    return false;
  }
  if (
    rule.targetEndRound !== undefined &&
    (!Number.isFinite(rule.targetEndRound) || rule.targetEndRound <= rule.endRound)
  ) {
    return false;
  }
  // Ensure at least the start and end template rounds exist in the part
  const hasStart = rounds.some((r) => r.number === rule.startRound);
  const hasEnd = rounds.some((r) => r.number === rule.endRound);
  return hasStart && hasEnd;
}

export function resolvePartRoundStep(
  part: Pick<ProjectPart, 'rounds' | 'rowRepeat'>,
  roundNumber: number
): ResolvedRoundStep | undefined {
  const exact = part.rounds.find((r) => r.number === roundNumber);
  if (exact) {
    const rule = isValidRowRepeatRule(part.rowRepeat, part.rounds) ? part.rowRepeat : undefined;
    if (rule && roundNumber >= rule.startRound && roundNumber <= rule.endRound) {
      return {
        ...exact,
        repeatSourceLabel: exact.label,
        repeatSourceNumber: exact.number,
        repeatCycle: 1,
        matchesEndOnRound: rule.endOnRound === exact.number,
      };
    }
    return exact;
  }

  const rule = isValidRowRepeatRule(part.rowRepeat, part.rounds) ? part.rowRepeat : undefined;
  if (
    rule &&
    roundNumber > rule.endRound &&
    (rule.targetEndRound === undefined || roundNumber <= rule.targetEndRound)
  ) {
    const cycleLen = rule.endRound - rule.startRound + 1;
    const offset = (roundNumber - rule.startRound) % cycleLen;
    const sourceNum = rule.startRound + offset;
    const repeatCycle = Math.floor((roundNumber - rule.startRound) / cycleLen) + 1;
    const template = part.rounds.find((r) => r.number === sourceNum);
    if (template) {
      const prefix = getLabelPrefixFromStep(template.label);
      return {
        id: `${template.id}_rep_${roundNumber}`,
        number: roundNumber,
        label: `${prefix}${roundNumber}`,
        instruction: template.instruction,
        stitchCount: template.stitchCount,
        note: template.note,
        isRepeatVirtual: true,
        repeatSourceLabel: template.label,
        repeatSourceNumber: sourceNum,
        repeatCycle,
        matchesEndOnRound: rule.endOnRound === sourceNum,
      };
    }
  }

  // Fallback for parts whose step numbers aren't sequential 1..N (when no rowRepeat applies)
  if (!rule && roundNumber >= 1 && roundNumber <= part.rounds.length) {
    return part.rounds[roundNumber - 1];
  }

  return undefined;
}

/**
 * Returns the effective total round/row count for progress & display.
 * Returns `null` when a part has an open-ended rowRepeat ("until desired size").
 */
export function getPartEffectiveTotalRounds(
  part: Pick<ProjectPart, 'rounds' | 'rowRepeat'>
): number | null {
  if (part.rounds.length === 0) return 0;
  const rule = isValidRowRepeatRule(part.rowRepeat, part.rounds) ? part.rowRepeat : undefined;
  if (rule) {
    if (rule.targetEndRound === undefined) return null;
    const maxListed = Math.max(...part.rounds.map((r) => r.number));
    return Math.max(part.rounds.length, maxListed, rule.targetEndRound);
  }
  return part.rounds.length;
}

export function isPartOnLastRound(
  part: Pick<ProjectPart, 'rounds' | 'rowRepeat' | 'currentRound'>
): boolean {
  if (part.rounds.length === 0) return false;
  const rule = isValidRowRepeatRule(part.rowRepeat, part.rounds) ? part.rowRepeat : undefined;
  if (rule) {
    if (rule.targetEndRound === undefined) return false;
    const maxListed = Math.max(...part.rounds.map((r) => r.number));
    const finalTarget = Math.max(maxListed, rule.targetEndRound);
    return part.currentRound === finalTarget;
  }
  const lastRoundNumber = part.rounds[part.rounds.length - 1].number;
  return part.currentRound === lastRoundNumber;
}

export function isPartInOpenRepeatZone(
  part: Pick<ProjectPart, 'rounds' | 'rowRepeat' | 'currentRound'>
): boolean {
  const rule = isValidRowRepeatRule(part.rowRepeat, part.rounds) ? part.rowRepeat : undefined;
  return Boolean(rule && rule.targetEndRound === undefined && part.currentRound >= rule.endRound);
}

export function formatRowRepeatRange(
  rule: Pick<RowRepeatRule, 'startRound' | 'endRound'>,
  unit: 'row' | 'round' = 'row'
): string {
  const cap = unit === 'row' ? 'Row' : 'Rnd';
  if (rule.startRound === rule.endRound) {
    return `${cap} ${rule.startRound}`;
  }
  const plural = unit === 'row' ? 'Rows' : 'Rnds';
  return `${plural} ${rule.startRound}–${rule.endRound}`;
}

export interface FoundationChainInfo {
  isFoundation: true;
  /** Extracted chain count pill, e.g. "28 ch" or "7 ch" or "20 fsc" */
  chainCount?: string;
  /** Clean text with any redundant leading "Foundation:" prefix removed */
  displayText: string;
}

const EXPLICIT_FOUNDATION_PREFIX_RE =
  /^(?:foundation(?:\s+(?:chain|row|round))?|starting\s+chain|base\s+chain)\s*[:\-–—]\s*/i;

const FOUNDATION_CUE_RE =
  /^(?:(?:foundation(?:\s+(?:chain|row|round))?|starting\s+chain|base\s+chain)\s*[:\-–—]|(?:make\s+a\s+)?(?:foundation\s+)?(?:chain|ch)\s+(?:of\s+)?\d+|(?:start|begin)\s+.*?\b(?:foundation\s+chain|ch(?:ain)?\s+\d+)|f(?:sc|dc|hdc)\s+\d+)/i;

const FOUNDATION_CHAIN_COUNT_RE =
  /\b(?:(?:foundation\s+)?chain\s+(?:of\s+)?(\d+(?:\s*[-–—]\s*\d+)?)|ch\s+(\d+(?:\s*[-–—]\s*\d+)?)|(\d+(?:\s*[-–—]\s*\d+)?)\s*ch\b|(f(?:sc|dc|hdc))\s+(\d+(?:\s*[-–—]\s*\d+)?))\b/i;

export const MAX_PROJECT_TIMES_MADE = 9999;

export function getProjectTimesMade(project: Pick<CrochetProject, 'timesMade'>): number {
  const raw = project.timesMade;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.min(MAX_PROJECT_TIMES_MADE, Math.floor(raw));
}

export function isProjectInactive(project: Pick<CrochetProject, 'inactive'>): boolean {
  return Boolean(project.inactive);
}

export function areAllProjectPartsCompleted(project: Pick<CrochetProject, 'parts'>): boolean {
  return project.parts.length > 0 && project.parts.every((p) => isPartCompleted(p));
}

export function hasAnyProjectProgress(project: Pick<CrochetProject, 'parts'>): boolean {
  return project.parts.some((p) => {
    const firstRound = p.rounds[0]?.number ?? 1;
    return (
      p.completed ||
      getPartCompletedRepeats(p) > 0 ||
      p.currentRound > firstRound ||
      p.stitchCounter > 0
    );
  });
}

/**
 * Resets all parts' round/stitch/completion progress back to the start while preserving
 * rounds, row repeats, supplies, notes, abbreviations, and timesMade count.
 */
export function resetProjectProgress(project: CrochetProject): CrochetProject {
  const resetParts: ProjectPart[] = project.parts.map((part) => {
    const firstRound = part.rounds[0]?.number ?? 1;
    const totalRepeats = getPartRepeatCount(part);
    const { roundStartedAt: _rs, completedRepeats: _cr, ...rest } = part;
    return {
      ...rest,
      currentRound: firstRound,
      stitchCounter: 0,
      completed: false,
      ...(totalRepeats > 1 ? { repeatCount: totalRepeats, completedRepeats: 0 } : {}),
    };
  });

  return {
    ...project,
    parts: resetParts,
    activePartId: resetParts[0]?.id ?? project.activePartId,
  };
}

export interface CompleteProjectRunOptions {
  incrementTimesMade?: boolean;
  clearProgress?: boolean;
  markInactive?: boolean;
}

/**
 * Logs a completed project run: optionally increments timesMade, resets current progress
 * for future restarts, and marks the project inactive so it stays out of active WIPs.
 */
export function completeProjectRun(
  project: CrochetProject,
  options: CompleteProjectRunOptions = {}
): CrochetProject {
  const {
    incrementTimesMade = true,
    clearProgress = true,
    markInactive = true,
  } = options;

  const base = clearProgress ? resetProjectProgress(project) : { ...project };
  const prevMade = getProjectTimesMade(project);
  const nextMade = incrementTimesMade
    ? Math.min(MAX_PROJECT_TIMES_MADE, prevMade + 1)
    : prevMade;

  return {
    ...base,
    timesMade: nextMade > 0 ? nextMade : undefined,
    ...(incrementTimesMade ? { lastMadeAt: Date.now() } : {}),
    inactive: markInactive ? true : false,
  };
}

/**
 * Brings an inactive project back into Active projects, optionally clearing old progress.
 */
export function restartProjectRun(
  project: CrochetProject,
  options: { clearProgress?: boolean } = {}
): CrochetProject {
  const shouldClear = options.clearProgress ?? areAllProjectPartsCompleted(project);
  const base = shouldClear ? resetProjectProgress(project) : { ...project };
  return {
    ...base,
    inactive: false,
  };
}

export function parseFoundationChainInfo(text?: string): FoundationChainInfo | null {
  const trimmed = text?.trim();
  if (!trimmed) return null;
  if (!FOUNDATION_CUE_RE.test(trimmed)) return null;

  const displayText = trimmed.replace(EXPLICIT_FOUNDATION_PREFIX_RE, '').trim() || trimmed;
  const countMatch = displayText.match(FOUNDATION_CHAIN_COUNT_RE);
  let chainCount: string | undefined;
  if (countMatch) {
    if (countMatch[4] && countMatch[5]) {
      chainCount = `${countMatch[5].replace(/\s*[-–—]\s*/, '–')} ${countMatch[4].toLowerCase()}`;
    } else {
      const rawNum = countMatch[1] || countMatch[2] || countMatch[3];
      if (rawNum) {
        chainCount = `${rawNum.replace(/\s*[-–—]\s*/, '–')} ch`;
      }
    }
  }

  return {
    isFoundation: true,
    chainCount,
    displayText,
  };
}

export interface ParsedStitchCount {
  raw: string;
  /** Primary display token, e.g. "24", "18–20", or custom text like "12 sc, 2 ch" */
  value: string;
  /** Human-friendly unit label when separated from the value, e.g. "stitches", "stitch", "sc"; null if already embedded in value */
  unit: string | null;
  /** Exact numeric total when stitchCount represents a single integer count */
  numeric?: number;
}

export function getRoundStepUnit(label?: string): 'row' | 'round' {
  if (label && /^rows?\b/i.test(label.trim())) {
    return 'row';
  }
  return 'round';
}

export function parseStitchCountDisplay(raw?: string): ParsedStitchCount | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  const singleMatch = trimmed.match(/^(\d+)\s*([a-zA-Z]+)?$/);
  if (singleMatch) {
    const num = parseInt(singleMatch[1], 10);
    const rawUnit = singleMatch[2]?.trim();
    const isGenericStitchUnit = !rawUnit || /^(?:sts?|stitches?)$/i.test(rawUnit);
    return {
      raw: trimmed,
      value: singleMatch[1],
      unit: isGenericStitchUnit ? (num === 1 ? 'stitch' : 'stitches') : rawUnit,
      numeric: Number.isFinite(num) ? num : undefined,
    };
  }

  const rangeMatch = trimmed.match(/^(\d+)\s*[-–—]\s*(\d+)\s*(?:sts?|stitches?)?$/i);
  if (rangeMatch) {
    return {
      raw: trimmed,
      value: `${rangeMatch[1]}–${rangeMatch[2]}`,
      unit: 'stitches',
    };
  }

  return {
    raw: trimmed,
    value: trimmed,
    unit: null,
  };
}
