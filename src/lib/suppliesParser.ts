import {
  HOOK_SIZE_SUGGESTIONS,
  createId,
  type HookEntry,
  type PatternAbbreviation,
  type YarnEntry,
} from '../types';

export interface ParsedSupplies {
  hooks: Omit<HookEntry, 'id'>[];
  yarns: Omit<YarnEntry, 'id'>[];
  notions: string[];
  /** Optional gauge, target size, or finished size lines */
  details?: string[];
  /** Optional pattern stitch abbreviations */
  abbreviations?: PatternAbbreviation[];
}

export function hasParsedSupplies(supplies?: ParsedSupplies | null): boolean {
  if (!supplies) return false;
  return (
    supplies.hooks.length > 0 ||
    supplies.yarns.length > 0 ||
    supplies.notions.length > 0 ||
    (supplies.details?.length ?? 0) > 0 ||
    (supplies.abbreviations?.length ?? 0) > 0
  );
}

export function formatSuppliesDetectedSummary(supplies: ParsedSupplies): string {
  const parts: string[] = [];
  if (supplies.hooks.length > 0) {
    parts.push(`${supplies.hooks.length} ${supplies.hooks.length === 1 ? 'hook' : 'hooks'}`);
  }
  if (supplies.yarns.length > 0) {
    parts.push(`${supplies.yarns.length} ${supplies.yarns.length === 1 ? 'yarn' : 'yarns'}`);
  }
  const extraCount = supplies.notions.length + (supplies.details?.length ?? 0);
  if (extraCount > 0) {
    parts.push(`${extraCount} ${extraCount === 1 ? 'note' : 'notes'}`);
  }
  if (supplies.abbreviations && supplies.abbreviations.length > 0) {
    parts.push(
      `${supplies.abbreviations.length} ${supplies.abbreviations.length === 1 ? 'abbr.' : 'abbrs.'}`
    );
  }
  return parts.join(', ');
}

const SUPPLIES_SECTION_HEADING_RE =
  /^(?:[=\-*•\s]*)(?:you\s+will\s+need|what\s+you(?:'ll|\s+will)\s+need|materials?(?:\s+(?:needed|list|required|(?:&|and)\s*(?:tools|supplies|gauge|sizing|notions)))?|supplies(?:\s+(?:needed|list|required|(?:&|and)\s*(?:tools|gauge|notions)))?|tools\s*(?:&|and)\s*(?:materials?|supplies)|yarns?\s*(?:&|and)\s*(?:tools|materials?|supplies|gauge)|equipment|requirements?)(?:\s*\([^)]+\))?\s*(?::\s*(.*))?[=\-*•\s]*$/i;

const END_SUPPLIES_HEADING_RE =
  /^(?:[=\-*•\s]*)(?:(?:stitch\s+)?abbreviations?|notes?|pattern\s+notes?|gauge|tension|finished\s+size|size|measurements?|skill\s+level|difficulty|pattern(?:\s+instructions?)?|instructions?|stitch\s+(?:guide|key)|special\s+stitches?|tips?|assembly|finishing|video\s+tutorial|printable\s+pdf|copyright)(?:\s*\([^)]+\))?\s*:?\s*[=\-*•\s]*$/i;

const ROUND_START_RE =
  /^(?:r(?:nds?|ounds?|ows?|ds?)|r)\s*\.?\s*\d+(?:\s*[-–—]\s*\d+)?(?:\s*[:.)\-–—]|\s+)/i;

const WEB_NOISE_LINE_RE =
  /^(?:want\s+more\s+free\s+patterns|join\s+(?:my|our|the)\s+newsletter|subscribe\b|email\s+address|sign\s+up\b|this\s+post\s+contains\s+affiliate|affiliate\s+links?|jump\s+to\s+(?:pattern|recipe)|pin\s+(?:it|this)|share\s+this|leave\s+a\s+reply|table\s+of\s+contents|privacy\s+policy|advertisement)/i;

const INLINE_HOOK_META_RE = /^(?:crochet\s+)?hooks?\s*:\s*(.+)$/i;
const INLINE_YARN_META_RE = /^yarns?\s*:\s*(.+)$/i;
const INLINE_NOTIONS_META_RE = /^(?:notions?|other\s+(?:materials?|supplies)|accessories)\s*:\s*(.+)$/i;
const INLINE_DETAIL_META_RE = /^(?:target\s+size|finished\s+size|finished\s+measurements?|size|measurements?|gauge|tension|skill\s+level|difficulty)\s*:\s*(.+)$/i;

const MARKDOWN_LINK_RE = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

function stripMarkdownLinks(text: string): { text: string; firstUrl?: string } {
  let firstUrl: string | undefined;
  const cleaned = text.replace(MARKDOWN_LINK_RE, (_full, label: string, url: string) => {
    if (!firstUrl) firstUrl = url;
    return label;
  });
  return { text: cleaned, firstUrl };
}

const HOOK_CONTEXT_RE = /\b(?:crochet\s+)?hooks?\b/i;

const NOTION_KEYWORD_RE =
  /\b(?:tapestry\s+needles?|yarn\s+needles?|darning\s+needles?|sewing\s+needles?|embroidery\s+needles?|needles?|stitch\s+markers?|markers?|safety\s+eyes?|plastic\s+eyes?|glass\s+eyes?|eyes?|safety\s+noses?|poly-?fill?|fiber-?fill?|fibre-?fill?|toy\s+stuffing|stuffing|scissors|sewing\s+pins?|straight\s+pins?|t-pins?|pins?|craft\s+wire|floral\s+wire|aluminum\s+wire|wire|pipe\s+cleaners?|chenille\s+stems?|cardboard|plastic\s+canvas|buttons?|felt|hot\s+glue|fabric\s+glue|glue|blush|measuring\s+tape|tape\s+measure|row\s+counter|pom-?pom\s+maker|embroidery\s+(?:floss|thread)|sewing\s+thread|keychain|keyring|rattle\s+insert|squeaker|poly\s+pellets|pellets|glass\s+beads|weighted\s+beads)\b/i;

const YARN_WEIGHT_PATTERNS: Array<{ re: RegExp; value: string }> = [
  { re: /\b(?:super\s+bulky|super\s+chunky|category\s*6|#\s*6\b|weight\s*6\b|blanket\s+yarn)\b/i, value: '6 — Super Bulky' },
  { re: /\b(?:jumbo|category\s*7|#\s*7\b|weight\s*7\b)\b/i, value: '7 — Jumbo' },
  { re: /\b(?:bulky|chunky|12-?ply|category\s*5|#\s*5\b|weight\s*5\b)\b/i, value: '5 — Bulky' },
  { re: /\b(?:worsted|aran|medium\s+weight|medium\s*\(4\)|10-?ply|category\s*4|#\s*4\b|weight\s*4\b)\b/i, value: '4 — Medium (Worsted)' },
  { re: /\b(?:dk|double\s+knit(?:ting)?|light\s+weight|light\s+worsted|8-?ply|category\s*3|#\s*3\b|weight\s*3\b)\b/i, value: '3 — Light (DK)' },
  { re: /\b(?:sport(?:\s+weight)?|fine\s+weight|baby\s+weight|5-?ply|category\s*2|#\s*2\b|weight\s*2\b)\b/i, value: '2 — Fine (Sport)' },
  { re: /\b(?:fingering|super\s+fine|sock\s+weight|4-?ply|category\s*1|#\s*1\b|weight\s*1\b)\b/i, value: '1 — Super Fine (Fingering)' },
  { re: /\b(?:lace\s+weight|2-?ply|thread\s+weight|category\s*0|#\s*0\b|weight\s*0\b)\b/i, value: '0 — Lace' },
];

const YARN_BRAND_RE =
  /\b(?:red\s+heart|lion\s+brand|bernat|caron|paintbox|scheepjes|drops|hobbii|ricorumi|yarnart|lily\s+sugar|i\s+love\s+this\s+yarn|hobby\s+lobby|premier|big\s+twist|knit\s+picks|stylecraft|patons|cascade|malabrigo|schachenmayr|catania|parfait|sweet\s+snuggles|loops\s*(?:&|and)\s*threads|mainstays|alize|gazzal|himalaya|woolease|wool-ease|hygge|velvet|chenille)\b/i;

const YARN_QTY_RE =
  /\b(?:approx\.?|approximately|about|around)?\s*\d+(?:\.\d+)?(?:\s*[-–—]\s*\d+(?:\.\d+)?)?\s*(?:g|gr|grams?|oz|ounces?|m|meters?|metres?|yds?|yards?|skeins?|balls?|cakes?)\b/i;

const US_LETTER_TO_MM: Record<string, number> = {
  b: 2.25,
  c: 2.75,
  d: 3.25,
  e: 3.5,
  f: 3.75,
  g: 4.0,
  h: 5.0,
  i: 5.5,
  j: 6.0,
  k: 6.5,
  l: 8.0,
  m: 9.0,
  n: 10.0,
};

// Map numeric mm size to canonical HOOK_SIZE_SUGGESTIONS label when available
const MM_TO_SUGGESTION = new Map<number, string>();
for (const suggestion of HOOK_SIZE_SUGGESTIONS) {
  const m = suggestion.match(/^(\d+(?:\.\d+)?)\s*mm/i);
  if (m) {
    MM_TO_SUGGESTION.set(parseFloat(m[1]), suggestion);
  }
}

function formatHookMm(mm: number): string {
  const exact = MM_TO_SUGGESTION.get(mm);
  if (exact) return exact;
  const formatted = Number.isInteger(mm) ? `${mm}.0` : String(mm);
  return `${formatted} mm`;
}

function parseHooksFromLine(line: string, forceHookContext = false): Omit<HookEntry, 'id'>[] {
  const hasContext = forceHookContext || HOOK_CONTEXT_RE.test(line);
  if (!hasContext) return [];

  const found: Omit<HookEntry, 'id'>[] = [];
  const seenSizes = new Set<string>();

  // Extract optional note from parenthetical that isn't itself just a hook size (e.g. "(for bulky yarn)")
  let note: string | undefined;
  let parenHasMm = false;
  let parenText = '';
  let mainWithoutParen = line;
  const parenMatch = line.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const inner = parenMatch[1].trim();
    parenText = inner;
    parenHasMm = /(\d+(?:\.\d+)?)\s*mm\b/i.test(inner);
    const isJustSize = /^(?:(?:us\s*)?[a-p](?:[-/\s]?\d+(?:\.\d+)?)?|\d+(?:\.\d+)?\s*mm|size\s+[a-p0-9./-]+)$/i.test(
      inner
    );
    if (!isJustSize && inner.length >= 3 && inner.length <= 80) {
      note = inner;
    }
    if (parenHasMm) {
      mainWithoutParen = line.replace(parenMatch[0], ' ');
    }
  }

  const collectMm = (source: string, itemNote?: string) => {
    const mmRegex = /(\d+(?:\.\d+)?)\s*mm\b/gi;
    let match: RegExpExecArray | null;
    while ((match = mmRegex.exec(source)) !== null) {
      const val = parseFloat(match[1]);
      if (Number.isFinite(val) && val >= 0.5 && val <= 25) {
        const size = formatHookMm(val);
        if (!seenSizes.has(size)) {
          seenSizes.add(size);
          found.push(itemNote ? { size, note: itemNote } : { size });
        }
      }
    }
  };

  // 1. Match millimeter sizes (if the parenthetical mentions an alternate hook size, attach the note specifically to it)
  if (parenHasMm) {
    collectMm(mainWithoutParen, undefined);
    collectMm(parenText, note);
  } else {
    collectMm(line, note);
  }

  // 2. Fallback: US letter hook like "Size G crochet hook" or "US H-8 hook"
  if (found.length === 0) {
    const letterRegex = /\b(?:us\s+|size\s+)?([b-n])(?:[-/]\d+(?:\.\d+)?)?\s*(?:crochet\s+)?hook\b|\b(?:us|size)\s+([b-n])(?:[-/]\d+(?:\.\d+)?)?\b/gi;
    let match: RegExpExecArray | null;
    while ((match = letterRegex.exec(line)) !== null) {
      const letter = (match[1] || match[2] || '').toLowerCase();
      const mm = US_LETTER_TO_MM[letter];
      if (mm) {
        const size = formatHookMm(mm);
        if (!seenSizes.has(size)) {
          seenSizes.add(size);
          found.push(note ? { size, note } : { size });
        }
      }
    }
  }

  return found;
}

function detectYarnWeight(text: string): string | undefined {
  for (const { re, value } of YARN_WEIGHT_PATTERNS) {
    if (re.test(text)) return value;
  }
  return undefined;
}

function detectYarnMaterial(text: string): string | undefined {
  const hasCotton = /\bcotton\b/i.test(text);
  const hasAcrylic = /\bacrylic\b/i.test(text);
  const hasWool = /\b(?:wool|merino)\b/i.test(text);
  if (hasCotton && hasAcrylic) return 'Cotton / Acrylic Blend';
  if (hasWool && hasAcrylic) return 'Wool / Acrylic Blend';
  if (/\b(?:chenille|velvet)\b/i.test(text)) return 'Chenille / Velvet';
  if (hasCotton) return 'Cotton';
  if (hasAcrylic) return 'Acrylic';
  if (hasWool) return 'Wool';
  if (/\bbamboo\b/i.test(text)) return 'Bamboo';
  if (/\balpaca\b/i.test(text)) return 'Alpaca';
  if (/\blinen\b/i.test(text)) return 'Linen';
  if (/\bmohair\b/i.test(text)) return 'Mohair';
  if (/\b(?:polyester|blanket\s+yarn)\b/i.test(text)) return 'Polyester / Blanket';
  if (/\b(?:t-?shirt\s+yarn|macrame\s+cord|cotton\s+cord)\b/i.test(text)) return 'T-Shirt / Cord';
  if (/\bsilk\b/i.test(text)) return 'Silk Blend';
  return undefined;
}

function cleanColorPhrase(raw: string): string | undefined {
  const cleaned = raw
    .replace(/\b(?:yarn|weight|cotton|acrylic|wool|merino|polyester|worsted|bulky|dk|sport|fingering|aran|chunky)\b/gi, '')
    .replace(/^[\s:,\-–—]+|[\s:,\-–—.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length < 2 || cleaned.length > 48) return undefined;
  // Reject quantity-only or filler words
  if (/^(?:approx\.?|about|around|of|a|an|the|small|amount|bit|scrap|scraps|some|leftover|\d+.*)$/i.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

function looksLikeYarnLine(line: string, forceYarnContext = false): boolean {
  if (forceYarnContext) return true;
  if (/\byarn\b/i.test(line)) return true;
  if (YARN_BRAND_RE.test(line)) return true;
  if (detectYarnWeight(line)) return true;
  if (YARN_QTY_RE.test(line) && (detectYarnMaterial(line) || /\bin\s+[A-Za-z]/.test(line))) {
    return true;
  }
  return false;
}

function parseYarnFromLine(line: string, url?: string): Omit<YarnEntry, 'id'> {
  const weight = detectYarnWeight(line);
  const material = detectYarnMaterial(line);

  // Pull parenthetical note if present (e.g. "(I used I Love this Yarn from Hobby Lobby)")
  let parenBrandNote: string | undefined;
  let parenInner = '';
  let mainText = line;
  const parenMatch = line.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const inner = parenMatch[1].trim();
    parenInner = inner;
    const usedMatch = inner.match(/^(?:i\s+used|such\s+as|e\.?g\.?,?|like)\s+(.+?)\.?$/i);
    if (usedMatch) {
      parenBrandNote = usedMatch[1].trim();
    } else if (YARN_BRAND_RE.test(inner)) {
      parenBrandNote = inner.replace(/\.$/, '').trim();
    }
    mainText = line.replace(parenMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }

  // Extract amount/quantity if present (e.g. "Approx 180g", "50g", "2 skeins", "about 50–65 yards")
  let quantity: string | undefined;
  const qtyMatch = mainText.match(YARN_QTY_RE) ?? parenInner.match(YARN_QTY_RE);
  if (qtyMatch) {
    quantity = qtyMatch[0].replace(/\s+/g, ' ').trim();
  }

  // Extract color:
  // 1) "in <Color>" (e.g., "Approx 180g Red Heart Hygge in Rust", "cotton yarn in light gray, pink, and white")
  let color: string | undefined;
  let withoutColor = mainText;
  const inColorMatch = mainText.match(/\bin\s+(?:colou?r\s+)?([A-Za-z][A-Za-z0-9\s,&/'-]{1,48}?)(?:\s*(?:for\s+.+)|$)/i);
  if (inColorMatch) {
    const candidate = cleanColorPhrase(inColorMatch[1]);
    if (candidate) {
      color = candidate;
      withoutColor = mainText.slice(0, inColorMatch.index).trim();
    }
  }

  // 2) "color: <Color>" or trailing ": <Color>"
  if (!color) {
    const colonColorMatch = mainText.match(/(?:colou?r|shade)\s*[:\-–—]\s*([A-Za-z][A-Za-z0-9\s,&/'-]{1,48})$/i);
    if (colonColorMatch) {
      const candidate = cleanColorPhrase(colonColorMatch[1]);
      if (candidate) {
        color = candidate;
        withoutColor = mainText.slice(0, colonColorMatch.index).trim();
      }
    }
  }

  // 3) Leading color before weight/material/yarn (e.g. "Approx 50g of Ivory worsted weight yarn")
  if (!color) {
    const strippedQty = mainText
      .replace(YARN_QTY_RE, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^(?:of|small\s+amount\s+of|scraps?\s+of|leftover|a\s+little)\s+/i, '')
      .trim();

    const beforeDescMatch = strippedQty.match(
      /^([A-Za-z][a-zA-Z\s/-]{1,28}?)\s+(?:super\s+bulky|super\s+chunky|worsted|aran|bulky|chunky|dk|double\s+knit|sport|fingering|lace|medium|light|cotton|acrylic|wool|merino|chenille|velvet|polyester|yarn)\b/i
    );
    if (beforeDescMatch && !YARN_BRAND_RE.test(beforeDescMatch[1])) {
      const candidate = cleanColorPhrase(beforeDescMatch[1]);
      if (candidate && candidate.split(/\s+/).length <= 3) {
        color = candidate;
        withoutColor = strippedQty.slice(beforeDescMatch[1].length).trim();
      }
    }
  }

  // Extract clean yarn brand / line name (keep fiber word when part of a branded line like "Caron All Day Cotton")
  const hasBrandWithoutGenericYarn = YARN_BRAND_RE.test(withoutColor) && !/\byarns?\b/i.test(withoutColor);
  let baseName = withoutColor
    .replace(YARN_QTY_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:of|small\s+amount\s+of|scraps?\s+of)\s+/i, '')
    .replace(/\b(?:super\s+bulky|super\s+chunky|worsted|aran|bulky|chunky|dk|double\s+knit(?:ting)?|sport|fingering|lace|medium|light)\s*(?:weight)?\b/gi, ' ');

  if (!hasBrandWithoutGenericYarn) {
    baseName = baseName.replace(
      /\b(?:100%\s*)?(?:cotton|acrylic|wool|merino|bamboo|alpaca|linen|mohair|polyester|silk)\b/gi,
      ' '
    );
  }

  baseName = baseName
    .replace(/\b(?:weight\s*)?yarns?\b/gi, ' ')
    .replace(/\b(?:in|of|and|with|weight)\s*$/i, '')
    .replace(/^[\s:,\-–—/]+|[\s:,\-–—/.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!baseName && parenBrandNote) {
    baseName = parenBrandNote;
  } else if (baseName && parenBrandNote && !baseName.toLowerCase().includes(parenBrandNote.toLowerCase())) {
    baseName = `${baseName} (${parenBrandNote})`;
  }

  let name: string | undefined;
  if (baseName && quantity) {
    name = `${baseName} (${quantity})`;
  } else if (baseName) {
    name = baseName;
  } else if (quantity && (color || weight || material)) {
    name = quantity;
  }

  const entry: Omit<YarnEntry, 'id'> = {};
  if (name) entry.name = name;
  if (weight) entry.weight = weight;
  if (color) entry.color = color;
  if (material) entry.material = material;
  if (url) entry.url = url;

  if (!entry.name && !entry.weight && !entry.color && !entry.material) {
    entry.name = line.trim();
  }

  return entry;
}

function splitTopLevelBy(text: string, delimiterRe: RegExp): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);

    if (depth === 0 && delimiterRe.test(ch)) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function splitMixedSupplyLine(line: string): string[] {
  // Always split on pipes or semicolons outside parentheses
  const majorParts = splitTopLevelBy(line, /[|;]/);
  const result: string[] = [];

  for (const chunk of majorParts) {
    // Only split on commas if the line mixes multiple supply categories (e.g. "Fingering weight yarn, 2.5 mm hook, safety eyes")
    const commaParts = splitTopLevelBy(chunk, /,/);
    if (commaParts.length >= 2) {
      let hasHook = false;
      let hasYarn = false;
      let hasNotion = false;
      for (const p of commaParts) {
        if (HOOK_CONTEXT_RE.test(p)) hasHook = true;
        else if (NOTION_KEYWORD_RE.test(p) && !/\byarn\b/i.test(p)) hasNotion = true;
        else if (looksLikeYarnLine(p)) hasYarn = true;
      }
      const categoryCount = Number(hasHook) + Number(hasYarn) + Number(hasNotion);
      if (categoryCount >= 2) {
        result.push(...commaParts);
        continue;
      }
    }
    result.push(chunk);
  }

  return result;
}

function normalizeNotionText(raw: string): string {
  const cleaned = raw.replace(/\s*\(affiliate\s+link\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (/^[a-z]/.test(cleaned)) {
    return cleaned[0].toUpperCase() + cleaned.slice(1);
  }
  return cleaned;
}

function looksLikeSectionHeadingBoundary(line: string): boolean {
  if (END_SUPPLIES_HEADING_RE.test(line)) return true;
  if (ROUND_START_RE.test(line)) return true;
  if (WEB_NOISE_LINE_RE.test(line)) return true;

  // Short part heading like "HEAD", "HEAD (in gray)", "Nose/Mouth", "Body and Head"
  // Exclude known supply lines (hooks, yarns, notions)
  if (
    HOOK_CONTEXT_RE.test(line) ||
    NOTION_KEYWORD_RE.test(line) ||
    looksLikeYarnLine(line) ||
    YARN_QTY_RE.test(line)
  ) {
    return false;
  }

  // Known amigurumi/garment part heading words starting a new pattern section
  if (
    /^(?:head|body|arms?|legs?|ears?|horns?|tail|wings?|nose|mouth|snout|muzzle|feet|foot|shoes?|hat|scarf|eyes?|hair|mane|wings?|fins?|shell|leaves?|petals?|flowers?|front|back|sleeves?)(?:\s*(?:\/|&|and)\s*[a-z]+)?(?:\s*\([^)]+\))?\s*:?$/i.test(
      line
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Extracts hooks, yarns, and notions from a pattern's "You will need" / "Materials" /
 * "Supplies" section or inline metadata lines (e.g. "Hook: 3.5 mm | Yarn: Worsted cotton").
 * Works for both books (PDF/EPUB) and web/blog patterns.
 */
export function extractSuppliesFromText(rawText: string): ParsedSupplies {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

  const hooks: Omit<HookEntry, 'id'>[] = [];
  const yarns: Omit<YarnEntry, 'id'>[] = [];
  const notions: string[] = [];
  const details: string[] = [];

  const seenHookSizes = new Set<string>();
  const seenYarnKeys = new Set<string>();
  const seenNotions = new Set<string>();
  const seenDetails = new Set<string>();

  const addHook = (entry: Omit<HookEntry, 'id'>) => {
    const key = entry.size.toLowerCase();
    if (seenHookSizes.has(key)) return;
    seenHookSizes.add(key);
    hooks.push(entry);
  };

  const addYarn = (entry: Omit<YarnEntry, 'id'>) => {
    const key = [entry.name, entry.weight, entry.color, entry.material]
      .map((v) => (v || '').trim().toLowerCase())
      .join('|');
    if (!key.replace(/\|/g, '') || seenYarnKeys.has(key)) return;
    seenYarnKeys.add(key);
    yarns.push(entry);
  };

  const addNotion = (raw: string) => {
    const text = normalizeNotionText(raw);
    if (!text || text.length < 2 || text.length > 140) return;
    if (/^(?:optional|other|additional|tools|materials?|supplies)\s*:?$/i.test(text)) return;
    const key = text.toLowerCase();
    if (seenNotions.has(key)) return;
    seenNotions.add(key);
    notions.push(text);
  };

  const addDetail = (raw: string) => {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text || text.length < 3 || text.length > 220) return;
    const key = text.toLowerCase();
    if (seenDetails.has(key)) return;
    seenDetails.add(key);
    details.push(text);
  };

  const classifyCandidateLine = (rawLine: string, forceKind?: 'hook' | 'yarn' | 'notion') => {
    const mdStripped = stripMarkdownLinks(rawLine);
    const stripped = mdStripped.text
      .replace(/^[•▪▸▹◦‣⁃*\-–—✓✔]\s+/, '')
      .replace(/\s*\(affiliate\s+link\)\s*/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!stripped || stripped.length < 2) return;
    if (WEB_NOISE_LINE_RE.test(stripped)) return;
    if (/https?:\/\/|www\.|©|\bcopyright\b/i.test(stripped)) return;

    // Inline gauge / target size / finished size metadata goes to details rather than notions
    if (INLINE_DETAIL_META_RE.test(stripped)) {
      addDetail(stripped);
      return;
    }

    const chunks = splitMixedSupplyLine(stripped);
    for (const chunk of chunks) {
      // Check inline labels like "Hook: 3.5 mm" or "Yarn: Worsted cotton"
      const hookMeta = chunk.match(INLINE_HOOK_META_RE);
      if (hookMeta) {
        const parsedHooks = parseHooksFromLine(hookMeta[1], true);
        parsedHooks.forEach(addHook);
        continue;
      }
      const yarnMeta = chunk.match(INLINE_YARN_META_RE);
      if (yarnMeta) {
        addYarn(parseYarnFromLine(yarnMeta[1], mdStripped.firstUrl));
        continue;
      }
      const notionMeta = chunk.match(INLINE_NOTIONS_META_RE);
      if (notionMeta) {
        splitTopLevelBy(notionMeta[1], /,/).forEach(addNotion);
        continue;
      }

      if (forceKind === 'hook') {
        parseHooksFromLine(chunk, true).forEach(addHook);
        continue;
      }
      if (forceKind === 'yarn') {
        addYarn(parseYarnFromLine(chunk, mdStripped.firstUrl));
        continue;
      }
      if (forceKind === 'notion') {
        addNotion(chunk);
        continue;
      }

      // 1. Hook detection
      const parsedHooks = parseHooksFromLine(chunk, false);
      if (parsedHooks.length > 0) {
        parsedHooks.forEach(addHook);
        continue;
      }

      // 2. Notion-before-yarn guard (prevents "Tapestry Needle (... for the bulky yarn)" from becoming a yarn)
      const isPrimaryNotion =
        NOTION_KEYWORD_RE.test(chunk) &&
        !/^(?:approx\.?|about|around|\d+\s*(?:g|oz|skeins?|balls?|yds?|m)\b)/i.test(chunk) &&
        !YARN_BRAND_RE.test(chunk);

      if (isPrimaryNotion) {
        addNotion(chunk);
        continue;
      }

      // 3. Yarn detection
      if (looksLikeYarnLine(chunk, false)) {
        addYarn(parseYarnFromLine(chunk, mdStripped.firstUrl));
        continue;
      }

      // 4. Everything else in the supplies section is a notion/material
      addNotion(chunk);
    }
  };

  let inSuppliesBlock = false;
  let suppliesLineCount = 0;
  let sawAnyRound = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (ROUND_START_RE.test(line)) {
      inSuppliesBlock = false;
      sawAnyRound = true;
      continue;
    }

    // Check if a supplies section starts here
    const headingMatch = line.match(SUPPLIES_SECTION_HEADING_RE);
    if (headingMatch && !sawAnyRound) {
      inSuppliesBlock = true;
      suppliesLineCount = 0;
      const trailing = headingMatch[1]?.trim();
      if (trailing) {
        classifyCandidateLine(trailing);
      }
      continue;
    }

    if (inSuppliesBlock) {
      if (suppliesLineCount >= 40 || looksLikeSectionHeadingBoundary(line)) {
        inSuppliesBlock = false;
        continue;
      }
      suppliesLineCount++;
      classifyCandidateLine(line);
      continue;
    }

    // Outside a supplies heading (before rounds begin), still capture explicit metadata lines
    // like "Hook: 3.5 mm | Yarn: Worsted cotton" or "Target Size: 8\" x 8\""
    if (!sawAnyRound) {
      if (
        INLINE_HOOK_META_RE.test(line) ||
        INLINE_YARN_META_RE.test(line) ||
        INLINE_NOTIONS_META_RE.test(line) ||
        INLINE_DETAIL_META_RE.test(line)
      ) {
        classifyCandidateLine(line);
      }
    }
  }

  const abbreviations = extractAbbreviationsFromText(rawText);

  return {
    hooks,
    yarns,
    notions,
    ...(details.length > 0 ? { details } : {}),
    ...(abbreviations.length > 0 ? { abbreviations } : {}),
  };
}

const ABBREV_SECTION_HEADING_RE =
  /^(?:[=\-*•\s]*)(?:(?:stitch\s+)?abbreviations?|stitch\s+(?:key|guide|glossary)|glossary)(?:\s*\([^)]+\))?\s*:?\s*[=\-*•\s]*$/i;

const ABBREV_LINE_RE =
  /^(?:[•▪▸▹◦‣⁃*\-–—]\s+)?([A-Za-z][A-Za-z0-9/+]{0,11}(?:\s+[A-Za-z0-9/+]{1,7}){0,2})\s*(?::|=|\s+[-–—]\s+|[-–—]\s+)\s*(.+)$/;

const ABBREV_REJECT_KEY_RE =
  /^(?:hook|hooks|yarn|yarns|gauge|tension|size|target\s+size|finished\s+size|materials?|supplies|tools|notions?|note|notes|tip|tips|warning|important|foundation(?:\s+chain)?|starting\s+chain|repeat|edging(?:\s+round)?|border(?:\s+round)?|weave\s+ends|optional\s+.+|row\s*\d+|rnd\s*\d+|round\s*\d+|r\d+)$/i;

const KNOWN_CROCHET_ABBR_RE =
  /^(?:ch|sc|dc|hdc|tr|dtr|trtr|sl\s*st|slst|ss|st|sts|sk|sp|sps|inc|dec|inv\s*dec|invdec|sc2tog|sc3tog|dc2tog|dc3tog|hdc2tog|mr|mc|blo|flo|fpdc|bpdc|fphdc|bphdc|fpsc|bpsc|fptr|bptr|fo|f\/o|pm|sm|yo|tog|rep|rs|ws|beg|prev|rem|rnd|rnds|lp|lps|cl|pc|bo|ps|fsc|fhdc|fdc|sc\s+inc|sc\s+dec)$/i;

const CROCHET_MEANING_CUE_RE =
  /\b(?:chain|single\s+crochet|double\s+crochet|half\s+double|treble|triple|slip\s+stitch|stitch|stitches|skip|space|increase|decrease|invisible|magic\s+(?:ring|circle)|back\s+loop|front\s+loop|front\s+post|back\s+post|fasten\s+off|place\s+marker|stitch\s+marker|yarn\s+over|together|repeat|right\s+side|wrong\s+side|beginning|previous|remaining|round|loop|cluster|popcorn|bobble|puff|picot|foundation)\b/i;

export function isAbbreviationDefinitionLine(line: string, insideAbbrevBlock = false): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 120) return false;
  if (ROUND_START_RE.test(trimmed)) return false;
  const m = trimmed.match(ABBREV_LINE_RE);
  if (!m) return false;
  const abbr = m[1].trim();
  const meaning = m[2].trim();
  if (!abbr || !meaning || meaning.length > 100) return false;
  if (ABBREV_REJECT_KEY_RE.test(abbr)) return false;
  if (insideAbbrevBlock) {
    // Inside an explicit Abbreviations section, accept any concise key/value pair that isn't a full sentence
    return abbr.length <= 16 && abbr.split(/\s+/).length <= 3;
  }
  return KNOWN_CROCHET_ABBR_RE.test(abbr) && CROCHET_MEANING_CUE_RE.test(meaning);
}

export function extractAbbreviationsFromText(rawText: string): PatternAbbreviation[] {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const results: PatternAbbreviation[] = [];
  const seen = new Set<string>();

  const add = (abbr: string, meaning: string) => {
    const cleanAbbr = abbr.trim();
    const cleanMeaning = meaning.trim().replace(/[.;]+$/, '').trim();
    if (!cleanAbbr || !cleanMeaning) return;
    const key = cleanAbbr.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ abbr: cleanAbbr, meaning: cleanMeaning });
  };

  let inAbbrevBlock = false;
  let blockLineCount = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inAbbrevBlock && results.length > 0) {
        // Blank line after we've already captured abbreviations ends the block
        inAbbrevBlock = false;
      }
      continue;
    }

    if (ABBREV_SECTION_HEADING_RE.test(line)) {
      inAbbrevBlock = true;
      blockLineCount = 0;
      continue;
    }

    if (ROUND_START_RE.test(line)) {
      inAbbrevBlock = false;
      continue;
    }

    if (inAbbrevBlock) {
      blockLineCount++;
      if (blockLineCount > 40) {
        inAbbrevBlock = false;
        continue;
      }
      // Handle semicolon/comma-separated abbreviation lines like "ch: chain; sc: single crochet"
      const segments = line.includes(';') ? line.split(';').map((s) => s.trim()) : [line];
      let matchedAny = false;
      for (const seg of segments) {
        if (isAbbreviationDefinitionLine(seg, true)) {
          const m = seg.match(ABBREV_LINE_RE);
          if (m) {
            add(m[1], m[2]);
            matchedAny = true;
          }
        }
      }
      if (!matchedAny) {
        inAbbrevBlock = false;
      }
      continue;
    }

    // Outside an explicit abbreviations heading, still recognize unambiguous standalone entries before rounds
    if (isAbbreviationDefinitionLine(line, false)) {
      const m = line.match(ABBREV_LINE_RE);
      if (m) add(m[1], m[2]);
    }
  }

  return results;
}

export function mergeAbbreviations(
  existing: PatternAbbreviation[] | undefined,
  extracted: PatternAbbreviation[] | undefined
): PatternAbbreviation[] {
  const result = (existing ?? []).map((a) => ({ ...a }));
  if (!extracted || extracted.length === 0) return result;
  const seen = new Set(result.map((a) => a.abbr.trim().toLowerCase()));
  for (const item of extracted) {
    const key = item.abbr.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({ abbr: item.abbr.trim(), meaning: item.meaning.trim() });
  }
  return result;
}

/**
 * Merges newly extracted hooks into existing project hooks without duplicating sizes.
 */
export function mergeExtractedHooks(
  existing: HookEntry[],
  extracted: Omit<HookEntry, 'id'>[]
): HookEntry[] {
  const result = existing.map((h) => ({ ...h }));
  const norm = (s: string) => {
    const m = s.match(/(\d+(?:\.\d+)?)\s*mm/i);
    return m ? `${parseFloat(m[1])}mm` : s.trim().toLowerCase();
  };
  const seen = new Set(result.map((h) => norm(h.size)));

  for (const item of extracted) {
    const key = norm(item.size);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      id: createId('hook'),
      size: item.size,
      ...(item.note ? { note: item.note } : {}),
    });
  }
  return result;
}

/**
 * Merges newly extracted yarns into existing project yarns without duplicating entries.
 */
export function mergeExtractedYarns(
  existing: YarnEntry[],
  extracted: Omit<YarnEntry, 'id'>[]
): YarnEntry[] {
  const result = existing.map((y) => ({ ...y }));
  const keyOf = (y: Omit<YarnEntry, 'id'>) =>
    [y.name, y.weight, y.color, y.material]
      .map((v) => (v || '').trim().toLowerCase())
      .join('|');
  const seen = new Set(result.map(keyOf));

  for (const item of extracted) {
    const key = keyOf(item);
    if (!key.replace(/\|/g, '') || seen.has(key)) continue;
    seen.add(key);
    result.push({
      id: createId('yarn'),
      ...(item.name ? { name: item.name } : {}),
      ...(item.weight ? { weight: item.weight } : {}),
      ...(item.color ? { color: item.color } : {}),
      ...(item.material ? { material: item.material } : {}),
      ...(item.url ? { url: item.url } : {}),
    });
  }
  return result;
}

/**
 * Appends extracted notions/materials and optional gauge/size details into project notes cleanly without duplicating items.
 */
export function mergeNotionsIntoNotes(
  existingNotes: string | undefined,
  notions: string[],
  details?: string[]
): string {
  let result = (existingNotes || '').trim();

  if (details && details.length > 0) {
    const lowerResult = result.toLowerCase();
    const missingDetails = details.filter((d) => !lowerResult.includes(d.toLowerCase()));
    if (missingDetails.length > 0) {
      const detailBlock = missingDetails.join('\n');
      result = result ? `${result}\n\n${detailBlock}` : detailBlock;
    }
  }

  if (notions.length === 0) return result;

  const lowerBase = result.toLowerCase();
  const missing = notions.filter((n) => !lowerBase.includes(n.toLowerCase()));
  if (missing.length === 0) return result;

  const block = `Other materials:\n${missing.map((n) => `• ${n}`).join('\n')}`;
  if (!result) return block;
  return `${result}\n\n${block}`;
}
