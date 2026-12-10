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

export interface ProjectPart {
  id: string;
  name: string;
  currentRound: number;
  stitchCounter: number;
  rounds: RoundStep[];
  completed: boolean;
  bookmark?: PatternBookmark;
}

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
