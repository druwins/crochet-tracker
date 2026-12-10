export type PdfExtractMode = 'auto' | 'stream' | 'two-column' | 'single-column';

export interface PdfTextSpan {
  x: number;
  y: number;
  width: number;
  height: number;
  str: string;
  hasEOL?: boolean;
}

interface TextFragment {
  x: number;
  xEnd: number;
  y: number;
  height: number;
  text: string;
}

interface VisualRow {
  y: number;
  height: number;
  fragments: TextFragment[];
}

const Y_LINE_TOLERANCE = 3.5;

/**
 * Splits spans that contain wide multi-space gaps (3+ spaces) and trims
 * leading/trailing whitespace while adjusting x and width proportionally so
 * trailing spaces never bleed into a column gutter.
 */
function normalizeSpans(rawSpans: PdfTextSpan[]): PdfTextSpan[] {
  const out: PdfTextSpan[] = [];

  for (const raw of rawSpans) {
    const normalized = raw.str.replace(/\u00a0/g, ' ');
    if (!normalized.trim()) {
      // Preserve explicit EOL hint on previous span if this was an empty EOL marker
      if (raw.hasEOL && out.length > 0) {
        out[out.length - 1].hasEOL = true;
      }
      continue;
    }

    const totalLen = normalized.length;
    const height = raw.height > 0 ? raw.height : 10;
    const totalWidth = raw.width > 0 ? raw.width : totalLen * height * 0.45;
    const charWidth = totalLen > 0 ? totalWidth / totalLen : 0;

    // Split on runs of 3+ consecutive spaces in case a PDF packs two columns into one text item
    const parts = normalized.split(/(\s{3,})/);
    let offset = 0;

    const produced: PdfTextSpan[] = [];
    for (const part of parts) {
      const partLen = part.length;
      if (part.trim().length > 0) {
        const leadingSpaces = part.length - part.trimStart().length;
        const trimmed = part.trim();
        const subX = raw.x + (offset + leadingSpaces) * charWidth;
        const subWidth = Math.max(1, trimmed.length * charWidth);
        produced.push({
          x: subX,
          y: raw.y,
          width: subWidth,
          height,
          str: trimmed,
          hasEOL: false,
        });
      }
      offset += partLen;
    }

    if (produced.length > 0 && raw.hasEOL) {
      produced[produced.length - 1].hasEOL = true;
    }
    out.push(...produced);
  }

  return out;
}

/**
 * Inspects spans in their original PDF content-stream order to determine whether
 * the PDF already emits text column-by-column (as Adobe/Chrome copy-paste sees it)
 * versus interleaving left and right columns row-by-row.
 */
function analyzeStreamOrder(spans: PdfTextSpan[]): {
  isStreamColumnOrdered: boolean;
  sameRowWideJumps: number;
  upwardColumnJumps: number;
} {
  let sameRowWideJumps = 0;
  let upwardColumnJumps = 0;
  let currentLineChars = 0;

  for (let i = 0; i < spans.length; i++) {
    const curr = spans[i];
    if (i === 0) {
      currentLineChars = curr.str.length;
      continue;
    }
    const prev = spans[i - 1];
    const dy = curr.y - prev.y;
    const fontSize = Math.max(prev.height, curr.height, 8);
    const sameBaseline = Math.abs(dy) <= Math.max(Y_LINE_TOLERANCE, fontSize * 0.42);

    if (sameBaseline) {
      const prevEnd = prev.x + prev.width;
      const gap = curr.x - prevEnd;
      // Wide horizontal jump across columns on the exact same baseline (ignoring tiny stitch counts like "(6)")
      if (gap >= Math.max(10, fontSize * 1.05) && currentLineChars >= 6 && curr.str.length >= 6) {
        sameRowWideJumps++;
      }
      currentLineChars += curr.str.length;
    } else {
      // Big upward jump in PDF y (bottom of Col 1 -> top of Col 2)
      if (dy > Math.max(36, fontSize * 3.5)) {
        upwardColumnJumps++;
      }
      currentLineChars = curr.str.length;
    }
  }

  // If the PDF has upward column jumps and almost no row-by-row cross-column jumps,
  // its native stream order is already column-ordered (just like PDF copy/paste!).
  const isStreamColumnOrdered =
    sameRowWideJumps <= 1 || (upwardColumnJumps >= 1 && sameRowWideJumps <= 2);

  return { isStreamColumnOrdered, sameRowWideJumps, upwardColumnJumps };
}

interface StreamLine {
  y: number;
  xMin: number;
  xMax: number;
  text: string;
}

/**
 * Reconstructs lines directly in PDF content-stream order (matching native browser/PDF
 * select-and-copy behavior while cleanly joining same-line runs).
 * Also hoists out-of-order full-width header/intro blocks (common in InDesign PDFs
 * where a title or "YOU WILL NEED" box at the top of the page appears mid-stream
 * between Column 1 and Column 2).
 */
function extractLinesInStreamOrder(spans: PdfTextSpan[], pageWidth?: number): string[] {
  if (spans.length === 0) return [];

  const lines: StreamLine[] = [];
  let lineText = '';
  let lineY = 0;
  let lineXMin = Infinity;
  let lineXMax = -Infinity;
  let prev: PdfTextSpan | null = null;

  const flush = () => {
    const cleaned = lineText.replace(/\s+/g, ' ').trim();
    if (cleaned) {
      lines.push({ y: lineY, xMin: lineXMin, xMax: lineXMax, text: cleaned });
    }
    lineText = '';
    lineXMin = Infinity;
    lineXMax = -Infinity;
  };

  for (const span of spans) {
    if (!prev) {
      lineText = span.str;
      lineY = span.y;
      lineXMin = span.x;
      lineXMax = span.x + span.width;
      prev = span;
      if (span.hasEOL) {
        flush();
        prev = null;
      }
      continue;
    }

    const fontSize = Math.max(prev.height, span.height, 8);
    const sameBaseline = Math.abs(span.y - prev.y) <= Math.max(Y_LINE_TOLERANCE, fontSize * 0.42);
    const prevEnd = prev.x + prev.width;
    const gap = span.x - prevEnd;

    // Start a new line if y changed, x jumped backwards significantly, or x jumped across a column gap
    const jumpedBack = span.x < prev.x - fontSize * 0.5;
    const wideColumnJump = gap >= Math.max(24, fontSize * 2.5) && span.str.length >= 8;

    if (!sameBaseline || jumpedBack || wideColumnJump) {
      flush();
      lineText = span.str;
      lineY = span.y;
      lineXMin = span.x;
      lineXMax = span.x + span.width;
    } else {
      const needsSpace = gap > fontSize * 0.12;
      lineText += (needsSpace ? ' ' : '') + span.str;
      lineXMin = Math.min(lineXMin, span.x);
      lineXMax = Math.max(lineXMax, span.x + span.width);
    }

    prev = span;
    if (span.hasEOL) {
      flush();
      prev = null;
    }
  }

  flush();
  if (lines.length <= 2) return lines.map((l) => l.text);

  // Detect any full-width upper block placed mid-stream between two lower columns
  const effectiveWidth =
    pageWidth && pageWidth > 0
      ? pageWidth
      : Math.max(...lines.map((l) => l.xMax)) - Math.min(...lines.map((l) => l.xMin));
  const centerX =
    pageWidth && pageWidth > 0
      ? pageWidth / 2
      : (Math.min(...lines.map((l) => l.xMin)) + Math.max(...lines.map((l) => l.xMax))) / 2;

  // Group into contiguous vertical runs (splitting whenever y jumps UPWARD by > 35pt
  // OR drops across a massive empty gap > 120pt such as a running page header above lower columns)
  const blocks: StreamLine[][] = [];
  for (const line of lines) {
    const curBlock = blocks[blocks.length - 1];
    if (!curBlock) {
      blocks.push([line]);
      continue;
    }
    const lastLine = curBlock[curBlock.length - 1];
    if (line.y - lastLine.y > 35 || lastLine.y - line.y > 120) {
      blocks.push([line]);
    } else {
      curBlock.push(line);
    }
  }

  if (blocks.length >= 3) {
    // Check if any block sits completely ABOVE an earlier narrower block and spans across centerX
    const blockMeta = blocks.map((blk, idx) => {
      const topY = Math.max(...blk.map((l) => l.y));
      const bottomY = Math.min(...blk.map((l) => l.y));
      const minX = Math.min(...blk.map((l) => l.xMin));
      const maxX = Math.max(...blk.map((l) => l.xMax));
      const crossesCenter = minX < centerX - 10 && maxX > centerX + 10;
      const isWide = maxX - minX > effectiveWidth * 0.52;
      return { blk, idx, topY, bottomY, crossesCenter, isWide };
    });

    // Hoist wide center-crossing blocks that sit physically ABOVE an earlier narrow column block
    // (e.g., Page 16 InDesign title + "YOU WILL NEED" placed mid-stream between Col 1 and Col 2)
    const hoisted: typeof blockMeta = [];
    const remaining: typeof blockMeta = [];
    let lastNarrowTopY: number | null = null;

    for (let i = 0; i < blockMeta.length; i++) {
      const b = blockMeta[i];
      const sitsAboveEarlierNarrow =
        lastNarrowTopY !== null &&
        b.crossesCenter &&
        b.isWide &&
        b.bottomY > lastNarrowTopY + 12;

      if (sitsAboveEarlierNarrow) {
        hoisted.push(b);
      } else {
        remaining.push(b);
        if (!b.crossesCenter && b.blk.length >= 2) {
          lastNarrowTopY = b.topY;
        }
      }
    }

    if (hoisted.length > 0) {
      hoisted.sort((a, b) => b.topY - a.topY);
      // Keep any running top-of-page header above hoisted blocks if its y is even higher
      const topHeaders = remaining.filter((b) => b.bottomY > hoisted[0].topY);
      const bodyBlocks = remaining.filter((b) => b.bottomY <= hoisted[0].topY);
      return [...topHeaders, ...hoisted, ...bodyBlocks].flatMap((b) => b.blk.map((l) => l.text));
    }
  }

  return lines.map((l) => l.text);
}

/**
 * Groups positioned PDF spans into horizontal visual rows, merging adjacent
 * words on the same baseline into fragments while keeping column gutters split.
 */
function buildVisualRows(cleaned: PdfTextSpan[]): VisualRow[] {
  if (cleaned.length === 0) return [];

  const sorted = [...cleaned].sort((a, b) => {
    if (Math.abs(a.y - b.y) > Y_LINE_TOLERANCE) return b.y - a.y;
    return a.x - b.x;
  });

  const rawRows: PdfTextSpan[][] = [];
  for (const span of sorted) {
    const last = rawRows[rawRows.length - 1];
    if (!last) {
      rawRows.push([span]);
      continue;
    }
    const rowY = last[0].y;
    const tol = Math.max(Y_LINE_TOLERANCE, Math.min(last[0].height, span.height) * 0.42);
    if (Math.abs(span.y - rowY) <= tol) {
      last.push(span);
    } else {
      rawRows.push([span]);
    }
  }

  const visualRows: VisualRow[] = [];
  for (const rowSpans of rawRows) {
    rowSpans.sort((a, b) => a.x - b.x);
    const fragments: TextFragment[] = [];

    for (const span of rowSpans) {
      const spanEnd = span.x + span.width;
      const prev = fragments[fragments.length - 1];
      if (!prev) {
        fragments.push({
          x: span.x,
          xEnd: spanEnd,
          y: span.y,
          height: span.height,
          text: span.str,
        });
        continue;
      }

      const gap = span.x - prev.xEnd;
      const fontSize = Math.max(prev.height, span.height, 8);
      const maxInlineGap = Math.max(6.5, fontSize * 0.88);

      if (gap <= maxInlineGap) {
        const needsSpace = gap > fontSize * 0.12;
        prev.text = prev.text + (needsSpace ? ' ' : '') + span.str;
        prev.xEnd = Math.max(prev.xEnd, spanEnd);
        prev.height = Math.max(prev.height, span.height);
      } else {
        fragments.push({
          x: span.x,
          xEnd: spanEnd,
          y: span.y,
          height: span.height,
          text: span.str,
        });
      }
    }

    const normalizedFrags = fragments
      .map((f) => ({ ...f, text: f.text.replace(/\s+/g, ' ').trim() }))
      .filter((f) => f.text.length > 0);

    if (normalizedFrags.length > 0) {
      visualRows.push({
        y: normalizedFrags[0].y,
        height: Math.max(...normalizedFrags.map((f) => f.height)),
        fragments: normalizedFrags,
      });
    }
  }

  return visualRows;
}

interface GutterCandidate {
  splitX: number;
  score: number;
}

function detectColumnGutter(
  rows: VisualRow[],
  regionMinX: number,
  regionMaxX: number,
  forceSplit: boolean
): number | null {
  const regionWidth = regionMaxX - regionMinX;
  if (regionWidth < 180 || rows.length < 3) return null;

  const searchStart = regionMinX + regionWidth * (forceSplit ? 0.3 : 0.24);
  const searchEnd = regionMinX + regionWidth * (forceSplit ? 0.7 : 0.76);
  const step = Math.max(2, regionWidth / 160);
  const center = (regionMinX + regionMaxX) / 2;

  let best: GutterCandidate | null = null;

  for (let x = searchStart; x <= searchEnd; x += step) {
    let totalValidBandScore = 0;
    let totalTwoColRows = 0;
    let totalCrossingRows = 0;

    let bandTwoCol = 0;
    let bandLeftOnly = 0;
    let bandRightOnly = 0;
    let bandLeftChars = 0;
    let bandRightChars = 0;
    let bandLeftCount = 0;
    let bandRightCount = 0;
    let bandMaxRightChars = 0;
    let bandMaxLeftChars = 0;

    const closeBand = () => {
      const avgLeft = bandLeftCount > 0 ? bandLeftChars / bandLeftCount : 0;
      const avgRight = bandRightCount > 0 ? bandRightChars / bandRightCount : 0;

      const genuineBothSides =
        (avgLeft >= 5 || bandMaxLeftChars >= 10) &&
        (avgRight >= 5 || bandMaxRightChars >= 10);

      const isMultiColBand =
        genuineBothSides &&
        (bandTwoCol >= 2 || (bandLeftOnly >= 3 && bandRightOnly >= 3));

      if (isMultiColBand || (forceSplit && bandTwoCol >= 1)) {
        const bandScore =
          bandTwoCol * 3.5 +
          Math.min(bandLeftOnly, bandRightOnly) * 1.6 +
          (bandLeftOnly + bandRightOnly) * 0.25;
        totalValidBandScore += bandScore;
      }

      bandTwoCol = 0;
      bandLeftOnly = 0;
      bandRightOnly = 0;
      bandLeftChars = 0;
      bandRightChars = 0;
      bandLeftCount = 0;
      bandRightCount = 0;
      bandMaxRightChars = 0;
      bandMaxLeftChars = 0;
    };

    for (const row of rows) {
      let hasLeft = false;
      let hasRight = false;
      let crosses = false;
      let maxLeftEnd = -Infinity;
      let minRightStart = Infinity;
      let rowLeftTextLen = 0;
      let rowRightTextLen = 0;

      for (const frag of row.fragments) {
        if (frag.xEnd <= x + 2) {
          hasLeft = true;
          maxLeftEnd = Math.max(maxLeftEnd, frag.xEnd);
          rowLeftTextLen += frag.text.length;
        } else if (frag.x >= x - 2) {
          hasRight = true;
          minRightStart = Math.min(minRightStart, frag.x);
          rowRightTextLen += frag.text.length;
        } else {
          crosses = true;
        }
      }

      if (crosses) {
        totalCrossingRows++;
        closeBand();
        continue;
      }

      if (hasLeft && hasRight && minRightStart - maxLeftEnd >= 6) {
        bandTwoCol++;
        totalTwoColRows++;
        bandLeftChars += rowLeftTextLen;
        bandRightChars += rowRightTextLen;
        bandLeftCount++;
        bandRightCount++;
        bandMaxLeftChars = Math.max(bandMaxLeftChars, rowLeftTextLen);
        bandMaxRightChars = Math.max(bandMaxRightChars, rowRightTextLen);
      } else if (hasLeft) {
        bandLeftOnly++;
        bandLeftChars += rowLeftTextLen;
        bandLeftCount++;
        bandMaxLeftChars = Math.max(bandMaxLeftChars, rowLeftTextLen);
      } else if (hasRight) {
        bandRightOnly++;
        bandRightChars += rowRightTextLen;
        bandRightCount++;
        bandMaxRightChars = Math.max(bandMaxRightChars, rowRightTextLen);
      }
    }
    closeBand();

    if (totalValidBandScore <= 0) continue;

    const centerPenalty = (Math.abs(x - center) / regionWidth) * 3;
    const score = forceSplit
      ? totalValidBandScore + totalTwoColRows * 2 - totalCrossingRows * 0.8 - centerPenalty
      : totalValidBandScore - totalCrossingRows * 0.35 - centerPenalty;

    if (!best || score > best.score) {
      best = { splitX: x, score };
    }
  }

  if (forceSplit) {
    return best ? best.splitX : center;
  }
  return best && best.score >= 5 ? best.splitX : null;
}

function extractRowsInReadingOrder(
  rows: VisualRow[],
  regionMinX: number,
  regionMaxX: number,
  mode: PdfExtractMode,
  depth = 0
): string[] {
  if (rows.length === 0) return [];

  if (mode === 'single-column') {
    return rows
      .map((row) => row.fragments.map((f) => f.text).join(' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  const forceSplit = mode === 'two-column' && depth === 0;
  const maxDepth = mode === 'two-column' ? 1 : 2;
  const splitX =
    depth < maxDepth ? detectColumnGutter(rows, regionMinX, regionMaxX, forceSplit) : null;

  if (splitX === null) {
    return rows
      .map((row) => row.fragments.map((f) => f.text).join(' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  const output: string[] = [];
  let leftBandRows: VisualRow[] = [];
  let rightBandRows: VisualRow[] = [];

  const flushBand = () => {
    if (leftBandRows.length > 0) {
      output.push(
        ...extractRowsInReadingOrder(leftBandRows, regionMinX, splitX, mode, depth + 1)
      );
      leftBandRows = [];
    }
    if (rightBandRows.length > 0) {
      output.push(
        ...extractRowsInReadingOrder(rightBandRows, splitX, regionMaxX, mode, depth + 1)
      );
      rightBandRows = [];
    }
  };

  for (const row of rows) {
    const crossesGutter = row.fragments.some(
      (f) => f.x < splitX - 2 && f.xEnd > splitX + 2
    );

    if (crossesGutter) {
      flushBand();
      const line = row.fragments.map((f) => f.text).join(' ').replace(/\s+/g, ' ').trim();
      if (line) output.push(line);
      continue;
    }

    const leftFrags = row.fragments.filter((f) => f.xEnd <= splitX + 2);
    const rightFrags = row.fragments.filter((f) => f.x >= splitX - 2);

    if (leftFrags.length > 0) {
      leftBandRows.push({ y: row.y, height: row.height, fragments: leftFrags });
    }
    if (rightFrags.length > 0) {
      rightBandRows.push({ y: row.y, height: row.height, fragments: rightFrags });
    }
  }

  flushBand();
  return output;
}

/**
 * Extracts text lines in natural reading order from positioned PDF text spans.
 * In 'auto' mode: preserves native PDF stream order whenever the PDF is already
 * column-ordered (matching PDF viewer copy-paste), and falls back to spatial
 * column-gutter splitting when the PDF interleaves columns row-by-row.
 */
export function extractOrderedTextFromSpans(
  rawSpans: PdfTextSpan[],
  pageWidth?: number,
  mode: PdfExtractMode = 'auto'
): string {
  const cleaned = normalizeSpans(rawSpans);
  if (cleaned.length === 0) return '';

  if (mode === 'stream') {
    return extractLinesInStreamOrder(cleaned, pageWidth).join('\n');
  }

  if (mode === 'auto') {
    const analysis = analyzeStreamOrder(cleaned);
    if (analysis.isStreamColumnOrdered) {
      return extractLinesInStreamOrder(cleaned, pageWidth).join('\n');
    }
  }

  const rows = buildVisualRows(cleaned);
  if (rows.length === 0) return '';

  let minX = Infinity;
  let maxX = -Infinity;
  for (const row of rows) {
    for (const frag of row.fragments) {
      if (frag.x < minX) minX = frag.x;
      if (frag.xEnd > maxX) maxX = frag.xEnd;
    }
  }

  const regionMinX = minX;
  const regionMaxX = Math.max(maxX, pageWidth ? Math.min(pageWidth, maxX + 40) : maxX);

  const lines = extractRowsInReadingOrder(rows, regionMinX, regionMaxX, mode, 0);
  return lines.join('\n');
}
