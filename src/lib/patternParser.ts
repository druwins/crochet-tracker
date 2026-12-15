import { createId, MAX_PART_REPEATS, type RoundStep, type RowRepeatRule } from '../types';
import {
  extractSuppliesFromText,
  hasParsedSupplies,
  isAbbreviationDefinitionLine,
  type ParsedSupplies,
} from './suppliesParser';

export type { ParsedSupplies };

export interface ParseOptions {
  expandRanges?: boolean;
}

export interface ParsedSection {
  name: string;
  rounds: RoundStep[];
  /** Detected target piece count when heading/setup requests making this section multiple times (e.g. 2 legs, 6 sun rays) */
  repeatCount?: number;
  /** Detected repeating row/round cycle within this section (e.g. Repeat Rows 2 and 3 until desired size) */
  rowRepeat?: RowRepeatRule;
}

export type ParseConfidence = 'high' | 'review' | 'none';

export type UnparsedDecision = 'ignore' | 'step' | 'note' | 'foundation';

export interface UnparsedLine {
  id: string;
  lineNumber: number;
  text: string;
  sectionName: string;
  reason: 'unrecognized-instruction' | 'unrecognized-section';
  suggestedAction: Exclude<UnparsedDecision, 'ignore'>;
}

export interface ParseResult {
  rounds: RoundStep[];
  sections: ParsedSection[];
  /** Extracted hooks, yarns, and notions from "You will need" / "Materials" / metadata lines */
  supplies?: ParsedSupplies;
  /** Parser confidence: 'high' when cleanly parsed, 'review' when lines need user decisions, 'none' when no steps matched */
  confidence: ParseConfidence;
  /** Meaningful lines that looked like pattern content but couldn't be confidently placed */
  unparsedLines: UnparsedLine[];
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
// e.g. "HEAD (in light gray yarn)", "SHOES (make 2, in pink yarn)", "BODY", "Arms (make 2)", "SUN RAYS x6"
const ALL_CAPS_SECTION_RE =
  /^(?:[=\-*•\s]*)([A-Z][A-Z0-9\s/&'×-]{1,36}?)(?:\s*\(([^)]{2,80})\)?)?\s*:?\s*[=\-*•\s]*$/;

const TITLE_SECTION_RE =
  /^(?:[=\-*•\s]*)([A-Za-z][A-Za-z0-9\s/&×'-]{1,42}(?:\s*\((?:[^)]{2,60})\))?)\s*:?\s*[=\-*•\s]*$/;

const WORD_NUMBER_MAP: Record<string, number> = {
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

const NUM_TOKEN_SRC = '(?:\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';

const STITCH_NOUN_RE =
  /^(?:sc|dc|hdc|tr|dtr|ch|chains?|st|sts|stitches?|sl|slst|inc|dec|invdec|mr|mc|magic|foundation|knot|loop|ring|slip|single|double|half|treble|bobble|puff|popcorn|cluster|picot|blo|flo|rnds?|rounds?|rows?)\b/i;

function parseRepeatNumber(token: string | undefined): number | undefined {
  if (!token) return undefined;
  const lower = token.trim().toLowerCase();
  const val = lower in WORD_NUMBER_MAP ? WORD_NUMBER_MAP[lower] : parseInt(lower, 10);
  if (!Number.isFinite(val) || val < 2 || val > MAX_PART_REPEATS) return undefined;
  return val;
}

const HEADING_REPEAT_PATTERNS: RegExp[] = [
  new RegExp(`\\b(?:make|crochet|work)\\s+(${NUM_TOKEN_SRC})\\b`, 'i'),
  new RegExp(`(?:^|[\\s(,;:\\-–—])(?:x|×)\\s*(${NUM_TOKEN_SRC})(?=$|[\\s),;:.])`, 'i'),
  new RegExp(`(?:^|[\\s(,;:\\-–—])(${NUM_TOKEN_SRC})\\s*(?:x|×)(?=$|[\\s),;:.])`, 'i'),
  new RegExp(`\\b(?:repeat|do)\\s+(?:this\\s+)?(?:section\\s+|part\\s+|piece\\s+)?(${NUM_TOKEN_SRC})\\s+times\\b`, 'i'),
  new RegExp(`\\b(${NUM_TOKEN_SRC})\\s+(?:times|pieces?|pcs)\\b`, 'i'),
];

function extractRepeatFromHeadingText(text: string): number | undefined {
  for (const re of HEADING_REPEAT_PATTERNS) {
    const m = text.match(re);
    if (m) {
      const n = parseRepeatNumber(m[1]);
      if (n !== undefined) return n;
    }
  }
  return undefined;
}

const TRAILING_PAREN_REPEAT_RE = new RegExp(
  `\\s*\\((?:(?:make|crochet|work)\\s+${NUM_TOKEN_SRC}(?:\\s+(?:pieces?|pcs|times))?|(?:x|×)\\s*${NUM_TOKEN_SRC}|${NUM_TOKEN_SRC}\\s*(?:x|×)|(?:repeat\\s+|do\\s+)?${NUM_TOKEN_SRC}\\s+(?:times|pieces?|pcs))\\)\\s*$`,
  'i'
);

const TRAILING_BARE_REPEAT_RE = new RegExp(
  `(?:\\s*[-–—:]\\s*|\\s+)(?:(?:make|crochet)\\s+${NUM_TOKEN_SRC}(?:\\s+(?:pieces?|pcs))?|(?:x|×)\\s*${NUM_TOKEN_SRC}|${NUM_TOKEN_SRC}\\s*(?:x|×)|${NUM_TOKEN_SRC}\\s+(?:times|pieces?|pcs))\\s*$`,
  'i'
);

/**
 * Parses a part label such as "Arms (make 2)", "Sun Rays x6", or "Legs - make 2"
 * into a clean display name and optional repeatCount (>= 2).
 */
export function parsePartNameAndRepeat(raw: string): { name: string; repeatCount?: number } {
  const trimmed = raw.trim().replace(/:$/, '').trim();
  if (!trimmed) return { name: '' };

  // Check trailing parenthetical first: e.g. "Sun Rays (make 6)" or "Legs (x2)"
  const parenMatch = trimmed.match(TRAILING_PAREN_REPEAT_RE);
  if (parenMatch) {
    const count = extractRepeatFromHeadingText(parenMatch[0]);
    const cleaned = trimmed.slice(0, parenMatch.index).trim();
    if (cleaned && count) {
      return { name: cleaned, repeatCount: count };
    }
  }

  // Check trailing unparenthesized suffix: e.g. "Sun Rays x6", "Legs 2x", "Arms - make 2"
  const bareMatch = trimmed.match(TRAILING_BARE_REPEAT_RE);
  if (bareMatch) {
    const count = extractRepeatFromHeadingText(bareMatch[0]);
    const cleaned = trimmed.slice(0, bareMatch.index).trim();
    if (cleaned && count) {
      return { name: cleaned, repeatCount: count };
    }
  }

  return { name: trimmed };
}

const PURE_REPEAT_LINE_RE = new RegExp(
  `^(?:(?:make|crochet|work)\\s+(${NUM_TOKEN_SRC})(?:\\s+(?:pieces?|pcs|total|in\\s+total|of\\s+(?:these|them)))?|(?:repeat|do)\\s+(?:this\\s+)?(?:section|part|piece|pattern)?\\s*(${NUM_TOKEN_SRC})\\s+times|(?:x|×)\\s*(${NUM_TOKEN_SRC})|(${NUM_TOKEN_SRC})\\s*(?:x|×))\\.?$`,
  'i'
);

const NOTE_MAKE_COUNT_RE = new RegExp(
  `^(?:make|crochet)\\s+(${NUM_TOKEN_SRC})(?:\\s+([a-zA-Z]+))?`,
  'i'
);

const NOTE_REPEAT_SECTION_RE = new RegExp(
  `^(?:repeat|do)\\s+(?:this\\s+)?(?:section|part|piece|pattern)\\s+(${NUM_TOKEN_SRC})\\s+times\\b`,
  'i'
);

const NOTE_MAKE_SECOND_RE =
  /^make\s+(?:a\s+second|another|one\s+more)\b/i;

function extractSectionNoteRepeatCount(
  line: string,
  position: 'before' | 'after'
): { count: number; isPureCountLine: boolean } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const pureMatch = trimmed.match(PURE_REPEAT_LINE_RE);
  if (pureMatch) {
    const token = pureMatch[1] || pureMatch[2] || pureMatch[3] || pureMatch[4];
    const count = parseRepeatNumber(token);
    if (count !== undefined) {
      return { count, isPureCountLine: true };
    }
  }

  const repeatSecMatch = trimmed.match(NOTE_REPEAT_SECTION_RE);
  if (repeatSecMatch) {
    const count = parseRepeatNumber(repeatSecMatch[1]);
    if (count !== undefined) {
      return { count, isPureCountLine: false };
    }
  }

  const makeMatch = trimmed.match(NOTE_MAKE_COUNT_RE);
  if (makeMatch) {
    const count = parseRepeatNumber(makeMatch[1]);
    const nextWord = makeMatch[2] || '';
    if (count !== undefined && (!nextWord || !STITCH_NOUN_RE.test(nextWord))) {
      // Allow phrases like "Make 2 in beige yarn.", "Make 6 rays.", "Make 2 pieces"
      return { count, isPureCountLine: false };
    }
  }

  if (position === 'after' && NOTE_MAKE_SECOND_RE.test(trimmed)) {
    return { count: 2, isPureCountLine: false };
  }

  return null;
}

const COMMON_NON_PART_HEADINGS = new Set([
  'materials',
  'materials needed',
  'materials list',
  'materials & gauge',
  'materials and gauge',
  'materials & tools',
  'materials and tools',
  'materials & supplies',
  'materials and supplies',
  'materials & notions',
  'materials and notions',
  'materials & sizing',
  'materials and sizing',
  'you will need',
  'what you will need',
  'abbreviations',
  'stitch abbreviations',
  'glossary',
  'notes',
  'pattern notes',
  'note',
  'gauge',
  'gauge & sizing',
  'gauge and sizing',
  'sizing',
  'supplies',
  'supplies needed',
  'supplies & gauge',
  'supplies and gauge',
  'tools',
  'tools and materials',
  'tools & materials',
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
  // Common web/blog UI boilerplate from copy-pasting free patterns
  'subscribe',
  'sign up',
  'email address',
  'email',
  'newsletter',
  'comments',
  'leave a reply',
  'leave a comment',
  'related posts',
  'you may also like',
  'table of contents',
  'jump to pattern',
  'jump to recipe',
  'pin it',
  'pin this',
  'share',
  'share this',
  'print',
  'print pattern',
  'privacy policy',
  'advertisement',
  'sponsored',
  'video tutorial',
  'printable pdf',
  'shop',
  'search',
  'menu',
]);

// Prose-only assembly/finishing headings and blog newsletter CTAs that should terminate the prior section
const NON_PART_HEADING_PREFIX_RE =
  /^(?:attaching\b|assembling\b|assembly\b|finishing\b|sewing\b|embroidering\b|putting\s+together\b|how\s+to\s+(?:assemble|attach|sew|finish)\b|want\s+more\s+free\s+patterns\b|join\s+(?:my|our|the)\s+newsletter\b|sign\s+up\s+for\s+(?:my|our|the)?\s*(?:free\s+)?newsletter\b|subscribe\s+to\s+(?:my|our|the)\s+newsletter\b)/i;

const TITLE_CONNECTOR_WORD = '(?:and|or|of|the|for|with|in|on|to|&)';
const TITLE_CAP_WORD = "[A-Z][a-zA-Z0-9']*(?:/[A-Z][a-zA-Z0-9']*)*";
const TITLE_LIKE_HEADING_RE = new RegExp(
  `^${TITLE_CAP_WORD}(?:\\s+(?:${TITLE_CONNECTOR_WORD}|${TITLE_CAP_WORD}|\\d+))*$`
);

// Between-round / finishing / setup phrases that must never be mistaken for a new part heading
// (even if written in ALL CAPS, Title Case, or followed by a colon).
const INSTRUCTION_HEADING_REJECT_RE =
  /^(?:change|switch|colou?r\s+change|fasten\s+off|finish\s+off|bind\s+off|end\s+off|fo\b|f\/o\b|stuff(?:ing)?|start\s+stuffing|continue|insert|place|attach|add|join|connect|cut|break|leave|weave|close|fold|flatten|sew|embroider|pin|shape|turn|work|repeat|rep\b|(?:make\s+a\s+)?chain\s+\d+|ch\s+\d+|magic\s+ring|foundation|invisible|do\s+not|don['’]t|stop|move|mark|remove|skip|pull|tie|hide|secure|push|bend|begin|start|end\s+here|finish\s+here|now\b|next\b|with\s+|in\s+|using\s+|from\s+|to\s+|important|reminder|attention|hint|note|tip|warning|nb\b|make\s+(?:a\s+second|another|\d+))\b/i;

// Strong cues that a line is a between-round / setup / finishing instruction rather than a stitch continuation
const BETWEEN_ROUND_CUE_RE =
  /^(?:(?:note|tip|warning|important|hint|reminder|attention|nb|repeat)\s*[:\-–—]|(?:change|switch)\s+(?:to|colou?r|yarn)|colou?r\s+change|fasten\s+off|finish\s+off|bind\s+off|end\s+off|f\/o\b|fo\b|invisible\s+(?:fasten\s+off|finish|join|close)|do\s+not\s+(?:fasten|cut|stuff|turn|join)|don['’]t\s+(?:fasten|cut|stuff|turn|join)|(?:start|begin|continue|keep)\s+stuffing|stuff\s+(?:the|firmly|lightly|as|now|before|head|body|arm|leg|piece|with)|(?:insert|place|attach|add)\s+(?:the\s+|your\s+)?(?:\d+\s*mm\s+)?(?:safety\s+|plastic\s+)?(?:eyes?|nose|wire|pipe\s+cleaner|cardboard|stuffing|fiberfill|marker|stitch\s+marker|arms?|legs?|ears?|tail)|embroider\b|sew\s+(?:the|together|opening|closed|shut)|close\s+(?:the\s+)?(?:opening|hole|gap|remaining|last)|(?:cut|break)\s+(?:the\s+)?yarn|leave\s+a\s+(?:long\s+)?tail|weave\s+in|flatten\s+(?:the|and|piece|opening)|fold\s+(?:the|in\s+half)|join\s+(?:the\s+)?(?:two\s+)?(?:legs?|arms?|ears?|pieces?|together)|connect\s+(?:the\s+)?(?:two\s+)?(?:legs?|arms?|pieces?)|now\s+(?:join|stuff|insert|place|attach|change|switch|sew|work|continue|we\s+will|you\s+will|flatten|fold)|from\s+(?:here|now)\s+on|stop\s+here|make\s+(?:a\s+second|another|one\s+more)|repeat\s+(?:rnds?|rounds?|rows?)\s+\d+|(?:with|in|using)\s+(?:colou?r\s+[a-z0-9]+|[a-z][a-z\s]{1,20}\s+yarn)\s*[:.]?$|sl\s*st\s+.*fasten\s+off)/i;

// Matches row/round repeat cycle directives like:
// "Repeat: Repeat Rows 2 and 3 until the square measures about 7.5\"–8\" tall (around 24–28 rows total), ending after a Row 3 repeat."
// "Repeat Rows 2-3 until desired length."
// "Repeat Rounds 3 to 5 for 10 more times."
// "Repeat Row 2 until Row 20."
const ROW_REPEAT_LINE_RE =
  /^(?:repeat\s*[:\-–—]\s*)?(?:repeat|rep\.?)\s+(?:r(?:nds?|ounds?|ows?|ds?)|r)\s*\.?\s*(\d+)(?:\s*(?:and|&|through|thru|to|[-–—])\s*(?:r(?:nds?|ounds?|ows?|ds?)|r)?\s*\.?\s*(\d+))?(.*)$/i;

const ROW_REPEAT_END_ON_RE =
  /ending\s+(?:after|on|with)\s+(?:a\s+)?(?:r(?:nds?|ounds?|ows?|ds?)|r)\s*\.?\s*(\d+)\b/i;

const ROW_REPEAT_TIMES_RE =
  /^\s*(?:for\s+)?(\d+)\s+(?:more\s+)?times\b/i;

const ROW_REPEAT_UNTIL_ROUND_RE =
  /(?:until|to|through|thru)\s+(?:r(?:nds?|ounds?|ows?|ds?)|r)\s*\.?\s*(\d+)\b(?!\s*[-–—]\s*\d+)/i;

const ROW_REPEAT_EXACT_TOTAL_RE =
  /(?:until\s+(?:you\s+have\s+)?|for\s+a\s+total\s+of\s+)(\d+)\s+(?:rows?|rounds?|rnds?)\b(?!\s*[-–—]\s*\d+)/i;

const FOUNDATION_EXPLICIT_LINE_RE =
  /^(?:foundation(?:\s+(?:chain|row|round))?|starting\s+chain|base\s+chain)\s*[:\-–—]\s*.+/i;

const NAMED_STEP_LINE_RE =
  /^([A-Za-z][A-Za-z0-9\s/&'-]{1,36}):\s+(.+)$/;

const NAMED_STEP_FINISHING_CUE_RE =
  /\b(?:edging|border|loop|weave|tails?|fasten\s+off|slip\s+stitch|sl\s*st|corners?|edges?|block|sew|join|attach|sc|dc|hdc|tr|ch)\b/i;

export function parseRowRepeatLine(line: string): RowRepeatRule | null {
  const trimmed = line.trim();
  const match = trimmed.match(ROW_REPEAT_LINE_RE);
  if (!match) return null;

  const startRound = parseInt(match[1], 10);
  const endRound = match[2] ? parseInt(match[2], 10) : startRound;
  const tail = (match[3] || '').trim();

  if (
    !Number.isFinite(startRound) ||
    !Number.isFinite(endRound) ||
    startRound < 1 ||
    endRound < startRound ||
    endRound - startRound > 50
  ) {
    return null;
  }

  let targetEndRound: number | undefined;
  const cycleLen = endRound - startRound + 1;

  const timesMatch = tail.match(ROW_REPEAT_TIMES_RE);
  if (timesMatch) {
    const times = parseInt(timesMatch[1], 10);
    if (Number.isFinite(times) && times >= 1 && times <= 200) {
      targetEndRound = endRound + times * cycleLen;
    }
  }

  if (targetEndRound === undefined) {
    const untilMatch = tail.match(ROW_REPEAT_UNTIL_ROUND_RE);
    if (untilMatch) {
      const before = tail.slice(0, untilMatch.index ?? 0);
      if (!/\b(?:around|approx\.?|approximately|about)\s*$/i.test(before)) {
        const val = parseInt(untilMatch[1], 10);
        if (Number.isFinite(val) && val > endRound && val <= 999) {
          targetEndRound = val;
        }
      }
    }
  }

  if (targetEndRound === undefined) {
    const totalMatch = tail.match(ROW_REPEAT_EXACT_TOTAL_RE);
    if (totalMatch) {
      const before = tail.slice(0, totalMatch.index ?? 0);
      if (!/\b(?:around|approx\.?|approximately|about)\s*$/i.test(before)) {
        const val = parseInt(totalMatch[1], 10);
        if (Number.isFinite(val) && val > endRound && val <= 999) {
          targetEndRound = val;
        }
      }
    }
  }

  let endOnRound: number | undefined;
  const endOnMatch = tail.match(ROW_REPEAT_END_ON_RE);
  if (endOnMatch) {
    const val = parseInt(endOnMatch[1], 10);
    if (Number.isFinite(val) && val >= startRound && val <= endRound) {
      endOnRound = val;
    }
  }

  const cleanedTail = tail.replace(/^[,;:\-–—\s]+/, '').trim();
  const note = cleanedTail
    ? cleanedTail[0].toUpperCase() + cleanedTail.slice(1)
    : undefined;

  return {
    startRound,
    endRound,
    ...(targetEndRound !== undefined ? { targetEndRound } : {}),
    ...(endOnRound !== undefined ? { endOnRound } : {}),
    ...(note ? { note } : {}),
  };
}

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
  /^(?:hook|hooks|yarn|yarns|gauge|tension|target\s+size|finished\s+size|size|measurements?|skill\s+level|difficulty|abbreviations?|materials?|supplies|tools|designed\s+by|pattern\s+by|author)\s*:/i;

const PRE_SECTION_SETUP_CUE_RE =
  /^(?:foundation(?:\s+(?:chain|row|round))?\s*[:\-–—]|starting\s+chain\s*[:\-–—]|base\s+chain\s*[:\-–—]|start|begin|ch\s+\d+|chain\s+\d+|make\s+a\s+(?:magic|foundation|chain)|work\s+in|using\s+|with\s+|in\s+|continue\s+from|leave\s+a\s+)/i;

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
  /** Explicit display label for non-numbered named steps (e.g. "Edging Round", "Weave Ends") */
  customLabel?: string;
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

type NonPartBlockKind = 'supplies' | 'abbreviations' | 'web-noise' | 'finishing' | 'other';

type HeadingMatch =
  | { kind: 'part'; name: string; repeatCount?: number }
  | { kind: 'non-part'; blockKind: NonPartBlockKind; rawName: string }
  | null;

const WEB_NOISE_HEADINGS = new Set([
  'subscribe',
  'sign up',
  'email address',
  'email',
  'newsletter',
  'comments',
  'leave a reply',
  'leave a comment',
  'related posts',
  'you may also like',
  'table of contents',
  'jump to pattern',
  'jump to recipe',
  'pin it',
  'pin this',
  'share',
  'share this',
  'print',
  'print pattern',
  'privacy policy',
  'advertisement',
  'sponsored',
  'video tutorial',
  'printable pdf',
  'shop',
  'search',
  'menu',
]);

const SUPPLIES_NON_PART_HEADINGS = new Set([
  'materials',
  'materials needed',
  'materials list',
  'materials & gauge',
  'materials and gauge',
  'materials & tools',
  'materials and tools',
  'materials & supplies',
  'materials and supplies',
  'materials & notions',
  'materials and notions',
  'materials & sizing',
  'materials and sizing',
  'you will need',
  'what you will need',
  'gauge',
  'gauge & sizing',
  'gauge and sizing',
  'sizing',
  'supplies',
  'supplies needed',
  'supplies & gauge',
  'supplies and gauge',
  'tools',
  'tools and materials',
  'tools & materials',
  'yarn',
]);

const ABBREV_NON_PART_HEADINGS = new Set([
  'abbreviations',
  'stitch abbreviations',
  'glossary',
  'stitch guide',
  'stitch key',
  'special stitches',
]);

function classifyNonPartBlockKind(rawName: string): NonPartBlockKind {
  const lower = rawName.trim().toLowerCase().replace(/:$/, '').trim();
  if (WEB_NOISE_HEADINGS.has(lower) || /^(?:want\s+more\s+free|join\s+(?:my|our|the)\s+newsletter|sign\s+up|subscribe)/i.test(lower)) {
    return 'web-noise';
  }
  if (SUPPLIES_NON_PART_HEADINGS.has(lower)) return 'supplies';
  if (ABBREV_NON_PART_HEADINGS.has(lower)) return 'abbreviations';
  if (/^(?:attaching|assembling|assembly|finishing|sewing|embroidering|putting\s+together|how\s+to\s+(?:assemble|attach|sew|finish))/i.test(lower)) {
    return 'finishing';
  }
  return 'other';
}

function classifyHeadingLine(line: string): HeadingMatch {
  const trimmed = line.trim();
  if (trimmed.length < 2 || trimmed.length > 90) return null;
  if (/^\d/.test(trimmed)) return null;
  // Never treat a round/row header (like "Rnd 20" or "Row 1") as a part heading!
  if (/^(?:r(?:nds?|ounds?|ows?|ds?)|r)\s*\.?\s*\d+/i.test(trimmed)) return null;
  // Don't treat "NOTE: Use a size..." or between-round instructions ("Fasten Off", "Change color:", "Join legs:") as part headings
  if (/^(?:note|tip|warning)\s*:/i.test(trimmed)) return null;
  if (NON_PART_HEADING_PREFIX_RE.test(trimmed)) {
    const clean = trimmed.replace(/:$/, '').trim();
    return { kind: 'non-part', blockKind: classifyNonPartBlockKind(clean), rawName: clean };
  }
  if (INSTRUCTION_HEADING_REJECT_RE.test(trimmed)) return null;
  // Don't treat bulleted assembly lines or stitch instructions as headings
  if (/^[–—•\-*]\s/.test(trimmed)) return null;
  if (/[*\[\]]/.test(trimmed)) return null;

  // 1. Check ALL-CAPS heading with optional parenthetical note
  // e.g. "HEAD (in light gray yarn)", "ARM (make 2, start in light gray yarn)", "SUN RAYS x6", "ASSEMBLY", "YOU WILL NEED"
  const capsMatch = trimmed.match(ALL_CAPS_SECTION_RE);
  if (capsMatch) {
    const rawBase = capsMatch[1].trim();
    const parenNote = capsMatch[2]?.trim();
    const parsedBase = parsePartNameAndRepeat(rawBase);
    const base = parsedBase.name;
    const baseWords = base.split(/\s+/);

    if (
      base.length >= 2 &&
      baseWords.length <= 4 &&
      /[A-Z]{2,}/.test(base) &&
      !/\b(?:SC|INC|DEC|HDC|DC|TR|SLST|CH|BLO|FLO)\b/.test(base) &&
      !INSTRUCTION_HEADING_REJECT_RE.test(base)
    ) {
      if (COMMON_NON_PART_HEADINGS.has(base.toLowerCase())) {
        return {
          kind: 'non-part',
          blockKind: classifyNonPartBlockKind(base),
          rawName: toTitleCase(base),
        };
      }

      const prettyBase = toTitleCase(base);
      const repeatCount =
        parsedBase.repeatCount ??
        (parenNote ? extractRepeatFromHeadingText(parenNote) : undefined);

      return repeatCount && repeatCount > 1
        ? { kind: 'part', name: prettyBase, repeatCount }
        : { kind: 'part', name: prettyBase };
    }
  }

  // 2. Check Title-Case part heading without stitch abbreviations
  if (trimmed.length > 64) return null;
  if (/\b(?:sc|inc|dec|hdc|dc|tr|sl\s*st|slst|ch|mr|blo|flo|fo)\b/i.test(trimmed)) return null;

  const titleMatch = trimmed.match(TITLE_SECTION_RE);
  if (!titleMatch) return null;
  const candidate = titleMatch[1].trim();
  if (!candidate || !/^[A-Z]/.test(candidate)) return null;

  // Allow parenthetical repeat/yarn notes like "Sun Rays (make 6)" or "Shoes (make 2, pink)"
  const parenIdx = candidate.indexOf('(');
  const beforeParen = parenIdx >= 0 ? candidate.slice(0, parenIdx).trim() : candidate;
  const parenContent =
    parenIdx >= 0 ? candidate.slice(parenIdx + 1).replace(/\)\s*$/, '').trim() : undefined;

  if (/,/.test(beforeParen)) return null;

  const parsedBefore = parsePartNameAndRepeat(beforeParen);
  const cleanName = parsedBefore.name;
  if (!cleanName || !/^[A-Z]/.test(cleanName)) return null;
  if (COMMON_NON_PART_HEADINGS.has(cleanName.toLowerCase())) {
    return {
      kind: 'non-part',
      blockKind: classifyNonPartBlockKind(cleanName),
      rawName: cleanName,
    };
  }
  if (INSTRUCTION_HEADING_REJECT_RE.test(cleanName)) return null;

  const wordCount = cleanName.split(/\s+/).length;
  if (wordCount > 4) return null;

  const repeatCount =
    parsedBefore.repeatCount ??
    (parenContent ? extractRepeatFromHeadingText(parenContent) : undefined);

  const endsWithColon = trimmed.endsWith(':');
  const hasMakeCount = Boolean(repeatCount && repeatCount > 1);
  const isTitleLike = TITLE_LIKE_HEADING_RE.test(cleanName);

  // If there's a parenthetical without a repeat count and without a colon, accept short yarn/color notes
  // OR descriptive stitch/subtitle notes on a Title-Case heading (e.g. "Dishrag Pattern (Textured Ridge Stitch)")
  // while rejecting parenthetical stitch counts like "(18)" or "(14 sc)".
  if (parenContent && !hasMakeCount && !endsWithColon) {
    const looksLikeStitchCountParen =
      /^\d+\s*(?:sts?|sc|dc|hdc|tr|ch|stitches)?$/i.test(parenContent) ||
      /\b\d+\s*(?:sc|dc|hdc|tr|ch|sts?)\b/i.test(parenContent);
    const isShortYarnNote = /\byarn|colou?r|hook|in\s+/i.test(parenContent);
    const isDescriptiveTitleParen =
      isTitleLike &&
      !looksLikeStitchCountParen &&
      parenContent.length <= 48 &&
      !/[.!?]$/.test(parenContent);
    if (!isShortYarnNote && !isDescriptiveTitleParen) {
      return null;
    }
  }

  if (endsWithColon || hasMakeCount || isTitleLike) {
    const displayName =
      /^[A-Z0-9\s/&'-]+$/.test(cleanName) && /[A-Z]{2,}/.test(cleanName)
        ? toTitleCase(cleanName)
        : cleanName;
    return repeatCount && repeatCount > 1
      ? { kind: 'part', name: displayName, repeatCount }
      : { kind: 'part', name: displayName };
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
    if (isAbbreviationDefinitionLine(line, false)) return true;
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

function extractSectionKeywords(sectionName: string): string[] {
  const stopWords = new Set(['and', 'or', 'of', 'the', 'for', 'with', 'in', 'on', 'to', 'main', 'part', 'piece']);
  return sectionName
    .toLowerCase()
    .split(/[^a-z]+/)
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
    .filter((w) => w.length >= 3 && !stopWords.has(w));
}

function textMentionsKeyword(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((kw) => new RegExp(`\\b${kw}s?\\b`, 'i').test(lower));
}

/**
 * If a pattern places a short setup/stuffing note right above the next section heading
 * (separated by a blank line from the previous part's finishing note) and that note
 * explicitly names the upcoming part (e.g. "Stuff the first half of the leg only." above "Leg"),
 * move it from the previous part's afterNote to the new part's beforeNote.
 */
function rescueTrailingPreHeadingNotes(
  prevLastRound: PendingRound | null,
  prevSectionName: string,
  nextSectionName: string
): NoteLine[] {
  if (!prevLastRound || prevLastRound.afterNoteLines.length === 0) return [];

  let splitIdx = -1;
  for (let i = prevLastRound.afterNoteLines.length - 1; i >= 0; i--) {
    if (prevLastRound.afterNoteLines[i].precededByBlank) {
      splitIdx = i;
      break;
    }
  }
  if (splitIdx < 0) return [];

  const candidateLines = prevLastRound.afterNoteLines.slice(splitIdx);
  if (candidateLines.length === 0 || candidateLines.length > 2) return [];

  const candidateText = candidateLines.map((l) => l.text).join(' ');
  if (/\b(?:fasten\s+off|finish\s+off|bind\s+off|sew\s+the\s+remaining|close\s+the\s+hole)\b/i.test(candidateText)) {
    return [];
  }

  const nextKeywords = extractSectionKeywords(nextSectionName);
  if (nextKeywords.length === 0) return [];
  const prevKeywords = extractSectionKeywords(prevSectionName).filter(
    (kw) => !nextKeywords.includes(kw)
  );

  if (
    textMentionsKeyword(candidateText, nextKeywords) &&
    !textMentionsKeyword(candidateText, prevKeywords)
  ) {
    prevLastRound.afterNoteLines.splice(splitIdx);
    return candidateLines.map((l, idx) => ({
      text: l.text,
      precededByBlank: idx === 0 ? false : l.precededByBlank,
    }));
  }

  return [];
}

export function parseCrochetPatternText(rawText: string, options: ParseOptions = {}): ParseResult {
  const expandRanges = options.expandRanges ?? true;
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');

  const pending: PendingRound[] = [];
  const sectionRepeats = new Map<string, number>();
  const sectionRowRepeats = new Map<string, RowRepeatRule>();
  const unparsedLines: UnparsedLine[] = [];
  const seenUnparsedLineNums = new Set<number>();
  let currentSection = 'Main';
  let sawAnySection = false;
  let inNonPatternBlock = false;
  let nonPatternBlockKind: NonPartBlockKind = 'other';
  let nonPatternBlockName = 'Notes';
  let currentPending: PendingRound | null = null;
  let lastAcceptedInSection: PendingRound | null = null;
  let pendingBeforeNotes: Array<NoteLine & { lineNumber?: number }> = [];
  let sectionHasExplicitPrefix = false;
  let hadBlankLine = false;

  const recordUnparsed = (
    lineNumber: number,
    text: string,
    sectionName: string,
    reason: UnparsedLine['reason']
  ) => {
    const cleaned = text.trim();
    if (!cleaned || cleaned.length < 4 || seenUnparsedLineNums.has(lineNumber)) return;
    if (
      IGNORED_NOTE_NOISE_RE.test(cleaned) ||
      COPYRIGHT_OR_URL_RE.test(cleaned) ||
      PRE_ROUND_METADATA_RE.test(cleaned) ||
      isAbbreviationDefinitionLine(cleaned, false)
    ) {
      return;
    }
    seenUnparsedLineNums.add(lineNumber);
    const suggestedAction: UnparsedLine['suggestedAction'] =
      FOUNDATION_EXPLICIT_LINE_RE.test(cleaned) || /^(?:make\s+a\s+)?(?:foundation\s+)?ch(?:ain)?\s+\d+/i.test(cleaned)
        ? 'foundation'
        : CROCHET_INSTRUCTION_RE.test(cleaned) || NAMED_STEP_LINE_RE.test(cleaned) || NAMED_STEP_FINISHING_CUE_RE.test(cleaned)
          ? 'step'
          : 'note';
    unparsedLines.push({
      id: `unparsed_${lineNumber}`,
      lineNumber,
      text: cleaned,
      sectionName,
      reason,
      suggestedAction,
    });
  };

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

  /**
   * When a part section (e.g. "Simple Border & Finishing") contains labeled instruction steps
   * like "Edging Round: ...", "Optional Hanging Loop: ...", "Weave Ends: ..." without numbered
   * rows/rounds, convert them into trackable sequential steps instead of dropping the section.
   * If a part section has leftover non-labeled text with no numbered rounds, surface those lines
   * as unparsedLines so the user can decide how to handle them instead of silently dropping them.
   */
  const flushNamedStepsIfNeeded = () => {
    if (inNonPatternBlock || lastAcceptedInSection || pendingBeforeNotes.length === 0) {
      return;
    }

    if (sawAnySection) {
      const steps: Array<{ label: string; bodyLines: string[] }> = [];
      for (const entry of pendingBeforeNotes) {
        const m = entry.text.match(NAMED_STEP_LINE_RE);
        if (m) {
          const label = m[1].trim();
          const body = m[2].trim();
          const isMetaOrAbbrev =
            PRE_ROUND_METADATA_RE.test(entry.text) ||
            isAbbreviationDefinitionLine(entry.text, false) ||
            /^(?:note|notes|tip|tips|warning|important)$/i.test(label);
          if (!isMetaOrAbbrev && body) {
            steps.push({ label, bodyLines: [body] });
            continue;
          }
        }
        if (steps.length > 0) {
          steps[steps.length - 1].bodyLines.push(entry.text);
        }
      }

      if (steps.length > 0) {
        const combinedText = steps.map((s) => `${s.label}: ${s.bodyLines.join(' ')}`).join('\n');
        const hasActionableWork =
          CROCHET_INSTRUCTION_RE.test(combinedText) || NAMED_STEP_FINISHING_CUE_RE.test(combinedText);
        if (hasActionableWork) {
          steps.forEach((step, idx) => {
            pending.push({
              prefix: '',
              start: idx + 1,
              customLabel: step.label,
              bodyLines: step.bodyLines,
              sectionName: currentSection,
              wasBareStandalone: false,
              beforeNoteLines: [],
              afterNoteLines: [],
            });
          });
          pendingBeforeNotes = [];
          return;
        }
      }
    }

    // Leftover unattached lines in a section with zero parsed rounds -> surface for user review!
    for (const entry of pendingBeforeNotes) {
      if (entry.lineNumber !== undefined) {
        recordUnparsed(entry.lineNumber, entry.text, currentSection, 'unrecognized-section');
      }
    }
    pendingBeforeNotes = [];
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

  const recordBetweenRoundLine = (line: string, lineNumber: number) => {
    if (inNonPatternBlock) {
      if (
        nonPatternBlockKind === 'finishing' &&
        (CROCHET_INSTRUCTION_RE.test(line) ||
          NAMED_STEP_FINISHING_CUE_RE.test(line) ||
          BETWEEN_ROUND_CUE_RE.test(line))
      ) {
        recordUnparsed(lineNumber, line, nonPatternBlockName, 'unrecognized-section');
      }
      return;
    }
    const isBeforeFirstRound = !lastAcceptedInSection;

    if (!isBeforeFirstRound) {
      const rowRepeat = parseRowRepeatLine(line);
      if (rowRepeat && !sectionRowRepeats.has(currentSection)) {
        sectionRowRepeats.set(currentSection, rowRepeat);
        hadBlankLine = false;
        return;
      }
    }

    const repeatFromNote = extractSectionNoteRepeatCount(
      line,
      isBeforeFirstRound ? 'before' : 'after'
    );
    if (repeatFromNote) {
      if (!sectionRepeats.has(currentSection)) {
        sectionRepeats.set(currentSection, repeatFromNote.count);
      }
      if (isBeforeFirstRound && repeatFromNote.isPureCountLine) {
        hadBlankLine = false;
        return;
      }
    }

    if (isIgnoredNoteLine(line, isBeforeFirstRound, sawAnySection)) return;

    const entry = { text: line, precededByBlank: hadBlankLine, lineNumber };
    if (lastAcceptedInSection) {
      lastAcceptedInSection.afterNoteLines.push(entry);
    } else {
      pendingBeforeNotes.push(entry);
    }
    hadBlankLine = false;
  };

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const lineNumber = lineIdx + 1;
    const line = lines[lineIdx].trim();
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
      flushNamedStepsIfNeeded();
      const rescuedBeforeNotes =
        heading.kind === 'part'
          ? rescueTrailingPreHeadingNotes(lastAcceptedInSection, currentSection, heading.name)
          : [];
      hadBlankLine = false;
      pendingBeforeNotes = rescuedBeforeNotes;
      lastAcceptedInSection = null;
      if (heading.kind === 'part') {
        currentSection = heading.name;
        if (heading.repeatCount && heading.repeatCount > 1) {
          sectionRepeats.set(currentSection, heading.repeatCount);
        }
        sawAnySection = true;
        inNonPatternBlock = false;
        sectionHasExplicitPrefix = false;
      } else {
        inNonPatternBlock = true;
        nonPatternBlockKind = heading.blockKind;
        nonPatternBlockName = heading.rawName;
      }
      continue;
    }

    // Explicit Foundation / Starting Chain lines exit non-pattern blocks (e.g. right after Abbreviations)
    if (inNonPatternBlock && FOUNDATION_EXPLICIT_LINE_RE.test(line)) {
      inNonPatternBlock = false;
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
          recordBetweenRoundLine(line, lineNumber);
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
        recordBetweenRoundLine(line, lineNumber);
      }
    } else {
      recordBetweenRoundLine(line, lineNumber);
    }
  }

  flushPending();
  flushNamedStepsIfNeeded();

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
        label: item.customLabel ?? `${item.prefix}${item.start}`,
        instruction,
        stitchCount,
        ...(beforeNote ? { beforeNote } : {}),
        ...(afterNote ? { afterNote } : {}),
      });
    }
  }

  const buildSection = (name: string, rounds: RoundStep[]): ParsedSection => {
    const repeatCount = sectionRepeats.get(name);
    const rawRowRepeat = sectionRowRepeats.get(name);
    const validRowRepeat =
      rawRowRepeat &&
      rounds.some((r) => r.number === rawRowRepeat.startRound) &&
      rounds.some((r) => r.number === rawRowRepeat.endRound)
        ? rawRowRepeat
        : undefined;

    return {
      name,
      rounds,
      ...(repeatCount && repeatCount > 1 ? { repeatCount } : {}),
      ...(validRowRepeat ? { rowRepeat: validRowRepeat } : {}),
    };
  };

  const sections: ParsedSection[] = sawAnySection
    ? Array.from(sectionsMap.entries())
        .filter(([, rounds]) => rounds.length > 0)
        .map(([name, rounds]) => buildSection(name, rounds))
    : allRounds.length > 0
      ? [buildSection('Main', allRounds)]
      : [];

  const extractedSupplies = extractSuppliesFromText(rawText);
  const confidence: ParseConfidence =
    allRounds.length === 0 ? 'none' : unparsedLines.length > 0 ? 'review' : 'high';

  return {
    rounds: allRounds,
    sections,
    ...(hasParsedSupplies(extractedSupplies) ? { supplies: extractedSupplies } : {}),
    confidence,
    unparsedLines,
  };
}

/**
 * Applies user decisions for unparsed/ambiguous lines cleanly on top of a ParseResult.
 */
export function applyParseDecisions(
  parsed: ParseResult,
  decisions: Record<string, UnparsedDecision>
): { rounds: RoundStep[]; sections: ParsedSection[] } {
  const sections: ParsedSection[] = parsed.sections.map((s) => ({
    ...s,
    rounds: s.rounds.map((r) => ({ ...r })),
    ...(s.rowRepeat ? { rowRepeat: { ...s.rowRepeat } } : {}),
  }));

  const findOrCreateSection = (name: string): ParsedSection => {
    const cleanName = name.trim() || 'Main';
    const existing = sections.find(
      (s) => s.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) return existing;
    const created: ParsedSection = { name: cleanName, rounds: [] };
    sections.push(created);
    return created;
  };

  for (const item of parsed.unparsedLines) {
    const decision = decisions[item.id] ?? 'ignore';
    if (decision === 'ignore') continue;

    if (decision === 'step') {
      const targetSec = findOrCreateSection(item.sectionName);
      const nextNum =
        targetSec.rounds.length > 0
          ? Math.max(...targetSec.rounds.map((r) => r.number)) + 1
          : 1;
      const cleanedText = item.text.replace(/^[•–—\-*]\s+/, '').trim();
      const namedMatch = cleanedText.match(NAMED_STEP_LINE_RE);
      const label = namedMatch ? namedMatch[1].trim() : `Step ${nextNum}`;
      const rawBody = namedMatch ? namedMatch[2].trim() : cleanedText;
      const { instruction, stitchCount } = extractStitchCount(rawBody);
      targetSec.rounds.push({
        id: createId('rnd'),
        number: nextNum,
        label,
        instruction,
        ...(stitchCount ? { stitchCount } : {}),
      });
    } else if (decision === 'foundation') {
      const targetSec =
        sections.find((s) => s.name.trim().toLowerCase() === item.sectionName.trim().toLowerCase()) ??
        sections[0];
      if (targetSec && targetSec.rounds.length > 0) {
        const first = targetSec.rounds[0];
        first.beforeNote = first.beforeNote
          ? `${item.text}\n${first.beforeNote}`
          : item.text;
      }
    } else if (decision === 'note') {
      const targetSec =
        sections.find((s) => s.name.trim().toLowerCase() === item.sectionName.trim().toLowerCase()) ??
        sections[sections.length - 1];
      if (targetSec && targetSec.rounds.length > 0) {
        const last = targetSec.rounds[targetSec.rounds.length - 1];
        last.afterNote = last.afterNote ? `${last.afterNote}\n${item.text}` : item.text;
      }
    }
  }

  const nonEmptySections = sections.filter((s) => s.rounds.length > 0);
  const rounds = nonEmptySections.flatMap((s) => s.rounds);
  return { rounds, sections: nonEmptySections };
}

/**
 * Simple, deterministic line-to-step converter for manual entry:
 * turns every non-empty line into a sequential Row/Round/Step without complex heuristics.
 */
export function convertRawLinesToSteps(
  rawText: string,
  prefix: 'Row ' | 'Rnd ' | 'Step ' = 'Row '
): RoundStep[] {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line, idx) => {
    const cleaned = line.replace(/^[•–—\-*]\s+/, '').trim();
    const namedMatch = cleaned.match(NAMED_STEP_LINE_RE);
    const label = namedMatch ? namedMatch[1].trim() : `${prefix}${idx + 1}`;
    const rawBody = namedMatch ? namedMatch[2].trim() : cleaned;
    const { instruction, stitchCount } = extractStitchCount(rawBody);
    return {
      id: createId('rnd'),
      number: idx + 1,
      label,
      instruction,
      ...(stitchCount ? { stitchCount } : {}),
    };
  });
}
