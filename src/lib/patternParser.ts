import { createId, type RoundStep } from '../types';

export interface ParseOptions {
  expandRanges?: boolean;
}

export interface ParsedSection {
  name: string;
  rounds: RoundStep[];
}

export interface ParseResult {
  rounds: RoundStep[];
  sections: ParsedSection[];
}

// Matches round/row headers like:
// R1: ..., R1 ..., Rd 1: ..., Rnd 1: ..., Round 1 ..., Row 1: ..., R4-6: ..., Rnd 11 – 20: ..., 1. ..., 1) ...
// Captures explicit separator in group 4 so we know whether a standalone bare header (like photo label "Rnd 18") had punctuation.
// Note: only allows plural 's' after nd/ound/ow/d so "RS 1" (Right Side) does not falsely match.
const ROUND_HEADER_RE =
  /^(?:(r(?:nds?|ounds?|ows?|ds?)|r)\s*\.?\s*(\d+)(?:\s*(?:[-–—]|to)\s*r?(?:nds?|ounds?|ows?|ds?)?\.?\s*(\d+))?(\s*[:.)\-–—]\s*|\s+|$)|(\d+)(?:\s*[-–—]\s*(\d+))?\s*[.)]\s+)(.*)$/i;

// Trailing stitch count patterns like "(18)", "[18]", "(18 sts)", "[43] 8", "— 18 sts"
const TRAILING_STITCH_RE =
  /(?:\s*[\(\[]\s*(\d+\s*(?:sts?|sc|dc|hdc|tr|ch|stitches)?)\s*[\)\]]\s*(?:\d{1,2}\s*)?\.?|\s*[-–—]\s*(\d+\s*(?:sts?|sc|dc|hdc|tr|stitches))\s*\.?)$/i;

// Inline stitch count followed by a trailing note/instruction on the same line, e.g.:
// "dec x 6 (6). Fasten off, leaving a long tail." or "sc in all 18 st [18] Change to white yarn."
const MIDLINE_STITCH_SPLIT_RE =
  /[\(\[]\s*(\d+\s*(?:sts?|sc|dc|hdc|tr|ch|stitches)?)\s*[\)\]]\s*(?:([.;:\-–—])\s*|\s+)(.+)$/i;

// Section header with optional parenthetical note:
// e.g. "HEAD (in light gray yarn)", "SHOES (make 2, in pink yarn)", "BODY", "Arms (make 2)"
const ALL_CAPS_SECTION_RE =
  /^(?:[=\-*•\s]*)([A-Z][A-Z0-9\s/&'-]{1,32}?)(?:\s*\(([^)]{2,80})\)?)?\s*:?\s*[=\-*•\s]*$/;

const TITLE_SECTION_RE =
  /^(?:[=\-*•\s]*)([A-Za-z][A-Za-z0-9\s/&-]{1,36}(?:\s*\((?:make\s*\d+|x\s*\d+|\d+\s*x)\))?)\s*:?\s*[=\-*•\s]*$/;

const COMMON_NON_PART_HEADINGS = new Set([
  'materials',
  'materials needed',
  'you will need',
  'what you will need',
  'abbreviations',
  'notes',
  'note',
  'gauge',
  'supplies',
  'tools',
  'yarn',
  'assembly',
  'finishing',
  'pattern',
  'instructions',
  'stitch guide',
  'stitch key',
  'special stitches',
  'tips',
  'tip',
]);

// Between-round / finishing / setup phrases that must never be mistaken for a new part heading
// (even if written in ALL CAPS, Title Case, or followed by a colon).
const INSTRUCTION_HEADING_REJECT_RE =
  /^(?:change|switch|colou?r\s+change|fasten\s+off|finish\s+off|bind\s+off|end\s+off|fo\b|f\/o\b|stuff(?:ing)?|start\s+stuffing|continue|insert|place|attach|add|join|connect|cut|break|leave|weave|close|fold|flatten|sew|embroider|pin|shape|turn|work|repeat|rep\b|(?:make\s+a\s+)?chain\s+\d+|ch\s+\d+|magic\s+ring|foundation|invisible|do\s+not|don['’]t|stop|move|mark|remove|skip|pull|tie|hide|secure|push|bend|begin|start|end\s+here|finish\s+here|now\b|next\b|with\s+|in\s+|using\s+|from\s+|to\s+|important|reminder|attention|hint|note|tip|warning|nb\b|make\s+(?:a\s+second|another|\d+))\b/i;

// Strong cues that a line is a between-round / setup / finishing instruction rather than a stitch continuation
const BETWEEN_ROUND_CUE_RE =
  /^(?:(?:note|tip|warning|important|hint|reminder|attention|nb)\s*[:\-–—]|(?:change|switch)\s+(?:to|colou?r|yarn)|colou?r\s+change|fasten\s+off|finish\s+off|bind\s+off|end\s+off|f\/o\b|fo\b|invisible\s+(?:fasten\s+off|finish|join|close)|do\s+not\s+(?:fasten|cut|stuff|turn|join)|don['’]t\s+(?:fasten|cut|stuff|turn|join)|(?:start|begin|continue|keep)\s+stuffing|stuff\s+(?:the|firmly|lightly|as|now|before|head|body|arm|leg|piece|with)|(?:insert|place|attach|add)\s+(?:the\s+|your\s+)?(?:\d+\s*mm\s+)?(?:safety\s+|plastic\s+)?(?:eyes?|nose|wire|pipe\s+cleaner|cardboard|stuffing|fiberfill|marker|stitch\s+marker|arms?|legs?|ears?|tail)|embroider\b|sew\s+(?:the|together|opening|closed|shut)|close\s+(?:the\s+)?(?:opening|hole|gap|remaining|last)|(?:cut|break)\s+(?:the\s+)?yarn|leave\s+a\s+(?:long\s+)?tail|weave\s+in|flatten\s+(?:the|and|piece|opening)|fold\s+(?:the|in\s+half)|join\s+(?:the\s+)?(?:two\s+)?(?:legs?|arms?|ears?|pieces?|together)|connect\s+(?:the\s+)?(?:two\s+)?(?:legs?|arms?|pieces?)|now\s+(?:join|stuff|insert|place|attach|change|switch|sew|work|continue|we\s+will|you\s+will|flatten|fold)|from\s+(?:here|now)\s+on|stop\s+here|make\s+(?:a\s+second|another|one\s+more)|repeat\s+(?:rnds?|rounds?|rows?)\s+\d+|(?:with|in|using)\s+(?:colou?r\s+[a-z0-9]+|[a-z][a-z\s]{1,20}\s+yarn)\s*[:.]?$|sl\s*st\s+.*fasten\s+off)/i;

// Prose connectors after a round reference like "Rnd 8 and Rnd 9, 6 sts apart." or "Round 12 is where..."
const PROSE_AFTER_ROUND_REF_RE =
  /^(?:and|&|or|is|are|was|were|will|should|can|could|would|may|might|has|have|had|of|to|onwards?|onward|through|thru|that|which|where|when|forms?|marks?|creates?|makes?|gives?|becomes?|ends?|starts?|begins?|until|till|above|below)\b/i;

// Matches running page headers/footers like "Ming the kitten – 15" or "20 – Ming the kitten"
const RUNNING_PAGE_HEADER_RE = /^(?:\d{1,3}\s*[-–—]\s*.{2,45}|.{2,45}\s*[-–—]\s*\d{1,3})$/;

// Standalone page numbers like "15", "Page 15", "Page 3 of 12", "- 15 -"
const PAGE_NUMBER_RE =
  /^(?:[-–—•]\s*)?(?:page\s*)?\d{1,3}(?:\s*(?:of|\/)\s*\d{1,3})?(?:\s*[-–—•])?$/i;

// Photo/diagram labels and copyright lines that should never become between-round notes
const IGNORED_NOTE_NOISE_RE =
  /^(?:(?:photo|pic|picture|fig\.?|figure|image|img|diagram|chart|illustration)\s*\d*[a-z]?\.?|(?:back|front|top|bottom|left|right|side)\s+(?:side|view)|\d+\s*sts?\s+apart)$/i;

const COPYRIGHT_OR_URL_RE =
  /(?:©|\bcopyright\b|all\s+rights\s+reserved|https?:\/\/|www\.)/i;

const PRE_ROUND_METADATA_RE =
  /^(?:hook|hooks|yarn|yarns|gauge|tension|finished\s+size|size|measurements?|skill\s+level|difficulty|abbreviations?|materials?|supplies|tools|designed\s+by|pattern\s+by|author)\s*:/i;

const PRE_SECTION_SETUP_CUE_RE =
  /^(?:start|begin|ch\s+\d+|chain\s+\d+|make\s+a\s+(?:magic|foundation|chain)|work\s+in|using\s+|with\s+|in\s+|continue\s+from|leave\s+a\s+)/i;

// Heuristic to verify standalone unpunctuated "Rnd 18" headers or bare numbered lines actually have crochet instructions
// (excludes diagram callouts like "Rnd 18" + "11 st apart" and numbered prose like "1. Stuff firmly.")
const CROCHET_INSTRUCTION_RE =
  /\b(?:sc|inc|dec|invdec|hdc|dc|tr|dtr|sl\s*st|slst|ch|mr|mc|blo|flo|fpdc|bpdc|fphdc|bphdc|fpsc|bpsc|bobble|puff|popcorn|cluster|picot|sc2tog|dc2tog|hdc2tog|magic\s*ring|magic\s*circle|single\s+crochet|double\s+crochet|half\s+double|slip\s+stitch|increases?|decreases?|repeat|rep|around|across|turn|skip|fasten|join)\b|[\(\[]\s*\d+\s*(?:sts?)?\s*[\)\]]/i;

// Stitch-sequence cue used to prevent splitting a genuine mid-round parenthetical count
const MID_ROUND_STITCH_START_RE =
  /^(?:\d+\s*(?:sc|inc|dec|hdc|dc|tr|ch|sl\s*st|sts?)\b|(?:sc|inc|dec|hdc|dc|tr|ch)\s+in\b|x\s*\d+|repeat\s+from)/i;

const ABBREV_END_RE = /\b(?:approx|fig|no|e\.g|i\.e|rnd|rnds|st|sts|ch|cm|mm|in)\.$/i;

interface NoteLine {
  text: string;
  precededByBlank: boolean;
}

interface PendingRound {
  prefix: string;
  start: number;
  end?: number;
  bodyLines: string[];
  sectionName: string;
  wasBareStandalone: boolean;
  beforeNoteLines: NoteLine[];
  afterNoteLines: NoteLine[];
}

function extractStitchCount(text: string): {
  instruction: string;
  stitchCount?: string;
  inlineAfterNote?: string;
} {
  const trimmed = text.trim();
  const match = trimmed.match(TRAILING_STITCH_RE);
  if (match) {
    const rawCount = (match[1] || match[2] || '').trim();
    const cleaned = trimmed.slice(0, match.index).trim().replace(/[;,]+$/, '').trim();
    if (!cleaned) return { instruction: trimmed };
    return {
      instruction: cleaned,
      stitchCount: rawCount,
    };
  }

  // Check for an inline stitch count followed by a trailing note on the same line,
  // e.g. "dec x 6 (6). Fasten off, leaving a long tail." or "sc in all 18 st [18] Change to white yarn."
  const midMatch = trimmed.match(MIDLINE_STITCH_SPLIT_RE);
  if (midMatch && midMatch.index !== undefined) {
    const rawCount = midMatch[1].trim();
    const punct = midMatch[2] || '';
    const trailing = midMatch[3].trim();
    const beforeCount = trimmed.slice(0, midMatch.index).trim().replace(/[;,]+$/, '').trim();

    const trailingLooksLikeNote =
      trailing.length >= 3 &&
      !MID_ROUND_STITCH_START_RE.test(trailing) &&
      !TRAILING_STITCH_RE.test(trailing) &&
      (BETWEEN_ROUND_CUE_RE.test(trailing) ||
        (Boolean(punct) && /^[A-Z]/.test(trailing)) ||
        (!CROCHET_INSTRUCTION_RE.test(trailing) && /^[A-Z]/.test(trailing)));

    if (beforeCount && trailingLooksLikeNote) {
      return {
        instruction: beforeCount,
        stitchCount: rawCount,
        inlineAfterNote: trailing,
      };
    }
  }

  return { instruction: trimmed };
}

function normalizePrefix(rawPrefix: string | undefined): string {
  if (!rawPrefix) return 'R';
  const lower = rawPrefix.toLowerCase();
  if (lower.startsWith('row')) return 'Row ';
  if (lower.startsWith('round')) return 'Rnd ';
  if (lower.startsWith('rnd')) return 'Rnd ';
  if (lower.startsWith('rd')) return 'Rnd ';
  return 'R';
}

function toTitleCase(allCaps: string): string {
  return allCaps
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

type HeadingMatch =
  | { kind: 'part'; name: string }
  | { kind: 'non-part' }
  | null;

function classifyHeadingLine(line: string): HeadingMatch {
  const trimmed = line.trim();
  if (trimmed.length < 2 || trimmed.length > 90) return null;
  if (/^\d/.test(trimmed)) return null;
  // Never treat a round/row header (like "Rnd 20" or "Row 1") as a part heading!
  if (/^(?:r(?:nds?|ounds?|ows?|ds?)|r)\s*\.?\s*\d+/i.test(trimmed)) return null;
  // Don't treat "NOTE: Use a size..." or between-round instructions ("Fasten Off", "Change color:", "Join legs:") as part headings
  if (/^(?:note|tip|warning)\s*:/i.test(trimmed)) return null;
  if (INSTRUCTION_HEADING_REJECT_RE.test(trimmed)) return null;
  // Don't treat bulleted assembly lines or stitch instructions as headings
  if (/^[–—•\-*]\s/.test(trimmed)) return null;
  if (/[*\[\]]/.test(trimmed)) return null;

  // 1. Check ALL-CAPS heading with optional parenthetical note
  // e.g. "HEAD (in light gray yarn)", "ARM (make 2, start in light gray yarn)", "ASSEMBLY", "YOU WILL NEED"
  const capsMatch = trimmed.match(ALL_CAPS_SECTION_RE);
  if (capsMatch) {
    const base = capsMatch[1].trim();
    const parenNote = capsMatch[2]?.trim();
    const baseWords = base.split(/\s+/);

    if (
      base.length >= 2 &&
      baseWords.length <= 4 &&
      /[A-Z]{2,}/.test(base) &&
      !/\b(?:SC|INC|DEC|HDC|DC|TR|SLST|CH|BLO|FLO)\b/.test(base) &&
      !INSTRUCTION_HEADING_REJECT_RE.test(base)
    ) {
      if (COMMON_NON_PART_HEADINGS.has(base.toLowerCase())) {
        return { kind: 'non-part' };
      }

      const prettyBase = toTitleCase(base);
      if (parenNote) {
        // Keep make count if present inside note: e.g. "(make 2, in pink yarn)" -> "Shoes (make 2)"
        const makeMatch = parenNote.match(/\b(make\s*\d+|x\s*\d+|\d+\s*x)\b/i);
        if (makeMatch) {
          return { kind: 'part', name: `${prettyBase} (${makeMatch[1].toLowerCase()})` };
        }
        return { kind: 'part', name: prettyBase };
      }
      return { kind: 'part', name: prettyBase };
    }
  }

  // 2. Check Title-Case part heading without commas or stitch abbreviations
  if (trimmed.length > 48 || /,/.test(trimmed)) return null;
  if (/\b(?:sc|inc|dec|hdc|dc|tr|sl\s*st|slst|ch|mr|blo|flo|fo)\b/i.test(trimmed)) return null;

  const titleMatch = trimmed.match(TITLE_SECTION_RE);
  if (!titleMatch) return null;
  const candidate = titleMatch[1].trim();
  if (!candidate || !/^[A-Z]/.test(candidate)) return null;
  if (COMMON_NON_PART_HEADINGS.has(candidate.toLowerCase())) {
    return { kind: 'non-part' };
  }
  if (INSTRUCTION_HEADING_REJECT_RE.test(candidate)) return null;

  const wordCount = candidate.split(/\s+/).length;
  if (wordCount > 4) return null;

  const endsWithColon = trimmed.endsWith(':');
  const hasMakeCount = /\((?:make\s*\d+|x\s*\d+|\d+\s*x)\)/i.test(candidate);
  const isTitleLike = /^[A-Z][a-z]+(?:\s+[A-Z0-9(][a-zA-Z0-9)&/-]*)*$/.test(candidate);

  if (endsWithColon || hasMakeCount || isTitleLike) {
    return { kind: 'part', name: candidate };
  }

  return null;
}

function shouldContinuePendingRound(pending: PendingRound, nextLine: string): boolean {
  // Standalone round header with no body yet (e.g. "Round 5\n(1 sc, dec) x 4 (8)")
  if (pending.bodyLines.length === 0) {
    return true;
  }

  const currentJoined = pending.bodyLines.join(' ').replace(/\s+/g, ' ').trim();
  const prevLine = pending.bodyLines[pending.bodyLines.length - 1];

  // If the current round already ends with a stitch count like "(18)" or "[18]",
  // the stitch sequence is complete — a subsequent line is almost certainly a between-round instruction.
  if (TRAILING_STITCH_RE.test(currentJoined)) {
    const looksLikeLowercaseContinuationToCount =
      /^[a-z]/.test(nextLine) &&
      TRAILING_STITCH_RE.test(nextLine) &&
      !BETWEEN_ROUND_CUE_RE.test(nextLine);
    return looksLikeLowercaseContinuationToCount;
  }

  // If the previous line ends mid-clause (comma, semicolon, open paren/bracket, or dangling connector),
  // keep joining unless the next line is clearly a standalone uppercase instruction without a stitch count.
  if (
    /[,;(\[]$/.test(prevLine) ||
    /\b(?:and|or|in|to|of|into|from|with|next|each|last|first|2nd|3rd)\s*$/i.test(prevLine)
  ) {
    if (
      BETWEEN_ROUND_CUE_RE.test(nextLine) &&
      /^[A-Z]/.test(nextLine) &&
      !TRAILING_STITCH_RE.test(nextLine)
    ) {
      return false;
    }
    return true;
  }

  // If the next line itself ends with a stitch count and isn't a between-round cue, it completes this round.
  if (TRAILING_STITCH_RE.test(nextLine) && !BETWEEN_ROUND_CUE_RE.test(nextLine)) {
    return true;
  }

  // Clear between-round instructions break out of the round even when stitch counts are omitted.
  if (BETWEEN_ROUND_CUE_RE.test(nextLine)) {
    return false;
  }

  // Bulleted notes break out of the round.
  if (/^[•–—\-]\s+/.test(nextLine)) {
    return false;
  }

  // Previous line ended a sentence and next line starts uppercase prose with no crochet stitch tokens.
  if (/[.!]$/.test(prevLine) && /^[A-Z]/.test(nextLine) && !CROCHET_INSTRUCTION_RE.test(nextLine)) {
    return false;
  }

  // Standalone uppercase prose sentence with no crochet stitch tokens.
  if (/^[A-Z]/.test(nextLine) && /[.!]$/.test(nextLine) && !CROCHET_INSTRUCTION_RE.test(nextLine)) {
    return false;
  }

  return true;
}

function isIgnoredNoteLine(line: string, isBeforeFirstRound: boolean, sawAnySection: boolean): boolean {
  if (line.length < 3 || !/[a-zA-Z]/.test(line)) return true;
  if (IGNORED_NOTE_NOISE_RE.test(line)) return true;
  if (COPYRIGHT_OR_URL_RE.test(line)) return true;

  if (isBeforeFirstRound) {
    if (PRE_ROUND_METADATA_RE.test(line)) return true;
    // Before any part heading has appeared, only keep lines that clearly look like crochet setup instructions
    // (avoids pulling pattern titles / intro paragraphs into Round 1).
    if (
      !sawAnySection &&
      !BETWEEN_ROUND_CUE_RE.test(line) &&
      !PRE_SECTION_SETUP_CUE_RE.test(line) &&
      !CROCHET_INSTRUCTION_RE.test(line)
    ) {
      return true;
    }
  }

  return false;
}

function formatNoteLines(entries: NoteLine[]): string | undefined {
  if (entries.length === 0) return undefined;
  let result = '';
  for (const { text, precededByBlank } of entries) {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    if (!result) {
      result = cleaned;
      continue;
    }
    const prevEndsSentence = /[.!?]$/.test(result) && !ABBREV_END_RE.test(result);
    const nextIsBullet = /^[•–—\-*]\s/.test(cleaned);
    const nextStartsLower = /^[a-z]/.test(cleaned);
    if (precededByBlank || nextIsBullet || (prevEndsSentence && !nextStartsLower)) {
      result += '\n' + cleaned;
    } else {
      result += ' ' + cleaned;
    }
  }
  return result.trim() || undefined;
}

export function parseCrochetPatternText(rawText: string, options: ParseOptions = {}): ParseResult {
  const expandRanges = options.expandRanges ?? true;
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');

  const pending: PendingRound[] = [];
  let currentSection = 'Main';
  let sawAnySection = false;
  let inNonPatternBlock = false;
  let currentPending: PendingRound | null = null;
  let lastAcceptedInSection: PendingRound | null = null;
  let pendingBeforeNotes: NoteLine[] = [];
  let sectionHasExplicitPrefix = false;
  let hadBlankLine = false;

  const flushPending = () => {
    if (!currentPending) return;
    const joined = currentPending.bodyLines.join(' ').replace(/\s+/g, ' ').trim();
    // Filter out bare diagram callouts like "Rnd 18\n11 st apart" that have no punctuation & no stitch instructions
    if (
      joined &&
      (!currentPending.wasBareStandalone || CROCHET_INSTRUCTION_RE.test(joined))
    ) {
      pending.push(currentPending);
      lastAcceptedInSection = currentPending;
    } else if (currentPending.beforeNoteLines.length > 0 && !lastAcceptedInSection) {
      // Restore setup notes if a bare diagram callout was rejected before R1
      pendingBeforeNotes = [...currentPending.beforeNoteLines, ...pendingBeforeNotes];
    }
    currentPending = null;
  };

  const getLastNoteLine = (): NoteLine | undefined => {
    if (lastAcceptedInSection && lastAcceptedInSection.afterNoteLines.length > 0) {
      return lastAcceptedInSection.afterNoteLines[lastAcceptedInSection.afterNoteLines.length - 1];
    }
    if (pendingBeforeNotes.length > 0) {
      return pendingBeforeNotes[pendingBeforeNotes.length - 1];
    }
    return undefined;
  };

  const recordBetweenRoundLine = (line: string) => {
    if (inNonPatternBlock) return;
    const isBeforeFirstRound = !lastAcceptedInSection;
    if (isIgnoredNoteLine(line, isBeforeFirstRound, sawAnySection)) return;

    const entry: NoteLine = { text: line, precededByBlank: hadBlankLine };
    if (lastAcceptedInSection) {
      lastAcceptedInSection.afterNoteLines.push(entry);
    } else {
      pendingBeforeNotes.push(entry);
    }
    hadBlankLine = false;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushPending();
      hadBlankLine = true;
      continue;
    }

    // Skip standalone page numbers and running book page headers like "Ming the kitten – 15"
    if (PAGE_NUMBER_RE.test(line) || RUNNING_PAGE_HEADER_RE.test(line)) {
      continue;
    }

    // Check headings first (handles ALL-CAPS part headings and non-pattern blocks like ASSEMBLY / YOU WILL NEED)
    const heading = classifyHeadingLine(line);
    if (heading) {
      flushPending();
      hadBlankLine = false;
      pendingBeforeNotes = [];
      lastAcceptedInSection = null;
      if (heading.kind === 'part') {
        currentSection = heading.name;
        sawAnySection = true;
        inNonPatternBlock = false;
        sectionHasExplicitPrefix = false;
      } else {
        inNonPatternBlock = true;
      }
      continue;
    }

    const roundMatch = line.match(ROUND_HEADER_RE);
    if (roundMatch) {
      const explicitPrefix = roundMatch[1];
      const isBareNumeric = Boolean(roundMatch[5]);
      const prefix = normalizePrefix(explicitPrefix);
      const start = parseInt(roundMatch[2] || roundMatch[5], 10);
      const endRaw = roundMatch[3] || roundMatch[6];
      const end = endRaw ? parseInt(endRaw, 10) : undefined;
      const sep = roundMatch[4] || '';
      const body = (roundMatch[7] || '').trim();
      const hasPunctuationSep = /[:.)\-–—]/.test(sep) || isBareNumeric;
      const wasBareStandalone = !hasPunctuationSep && !body;

      // Ignore bare diagram callouts (e.g. "Rnd 4" inside photo labels after ASSEMBLY)
      if (inNonPatternBlock && wasBareStandalone) {
        continue;
      }

      // Guard against false positives like "2024. Copyright..."
      if (start > 500 || (end !== undefined && (end < start || end - start > 100))) {
        continue;
      }

      // Detect wrapped prose lines that happen to start with a round reference or numbered instruction step
      const lastNote = !currentPending ? getLastNoteLine() : undefined;
      const continuesMidSentenceNote =
        !body &&
        Boolean(lastNote) &&
        !hadBlankLine &&
        !/[.!?:]$/.test(lastNote!.text);

      const isUnpunctuatedProseRef =
        !hasPunctuationSep &&
        body.length > 0 &&
        (PROSE_AFTER_ROUND_REF_RE.test(body) || !CROCHET_INSTRUCTION_RE.test(body));

      const isNumberedProseStep =
        isBareNumeric &&
        (!CROCHET_INSTRUCTION_RE.test(body) ||
          (sectionHasExplicitPrefix &&
            !TRAILING_STITCH_RE.test(body) &&
            BETWEEN_ROUND_CUE_RE.test(body)));

      if (continuesMidSentenceNote || isUnpunctuatedProseRef || isNumberedProseStep) {
        // Fall through to treat this line as part of the between-round instruction!
        if (currentPending && shouldContinuePendingRound(currentPending, line)) {
          currentPending.bodyLines.push(line);
          hadBlankLine = false;
        } else {
          flushPending();
          recordBetweenRoundLine(line);
        }
        continue;
      }

      flushPending();
      inNonPatternBlock = false;
      if (explicitPrefix) {
        sectionHasExplicitPrefix = true;
      }
      currentPending = {
        prefix,
        start,
        end,
        bodyLines: body ? [body] : [],
        sectionName: currentSection,
        wasBareStandalone,
        beforeNoteLines: pendingBeforeNotes,
        afterNoteLines: [],
      };
      pendingBeforeNotes = [];
      hadBlankLine = false;
      continue;
    }

    // Continuation line for the current round vs between-round instruction
    if (!inNonPatternBlock) {
      if (currentPending && shouldContinuePendingRound(currentPending, line)) {
        currentPending.bodyLines.push(line);
        hadBlankLine = false;
      } else {
        flushPending();
        recordBetweenRoundLine(line);
      }
    }
  }

  flushPending();

  const sectionsMap = new Map<string, RoundStep[]>();
  const allRounds: RoundStep[] = [];

  for (const item of pending) {
    const joined = item.bodyLines.join(' ').replace(/\s+/g, ' ').trim();
    if (!joined) continue;
    const { instruction, stitchCount, inlineAfterNote } = extractStitchCount(joined);

    const beforeNote = formatNoteLines(item.beforeNoteLines);
    const allAfterEntries = inlineAfterNote
      ? [{ text: inlineAfterNote, precededByBlank: false }, ...item.afterNoteLines]
      : item.afterNoteLines;
    const afterNote = formatNoteLines(allAfterEntries);

    const addStep = (step: RoundStep) => {
      allRounds.push(step);
      const list = sectionsMap.get(item.sectionName) ?? [];
      list.push(step);
      sectionsMap.set(item.sectionName, list);
    };

    if (item.end !== undefined && item.end > item.start && expandRanges) {
      for (let num = item.start; num <= item.end; num++) {
        const rangeTag = `${item.prefix}${item.start}–${item.end}`;
        addStep({
          id: createId('rnd'),
          number: num,
          label: `${item.prefix}${num}`,
          instruction,
          stitchCount,
          note: `From ${rangeTag}`,
          ...(num === item.start && beforeNote ? { beforeNote } : {}),
          ...(num === item.end && afterNote ? { afterNote } : {}),
        });
      }
    } else if (item.end !== undefined && item.end > item.start) {
      addStep({
        id: createId('rnd'),
        number: item.start,
        label: `${item.prefix}${item.start}–${item.end}`,
        instruction,
        stitchCount,
        ...(beforeNote ? { beforeNote } : {}),
        ...(afterNote ? { afterNote } : {}),
      });
    } else {
      addStep({
        id: createId('rnd'),
        number: item.start,
        label: `${item.prefix}${item.start}`,
        instruction,
        stitchCount,
        ...(beforeNote ? { beforeNote } : {}),
        ...(afterNote ? { afterNote } : {}),
      });
    }
  }

  const sections: ParsedSection[] = sawAnySection
    ? Array.from(sectionsMap.entries())
        .filter(([, rounds]) => rounds.length > 0)
        .map(([name, rounds]) => ({ name, rounds }))
    : allRounds.length > 0
      ? [{ name: 'Main', rounds: allRounds }]
      : [];

  return {
    rounds: allRounds,
    sections,
  };
}
