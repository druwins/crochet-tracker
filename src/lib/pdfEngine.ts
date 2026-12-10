import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  extractOrderedTextFromSpans,
  type PdfExtractMode,
  type PdfTextSpan,
} from './pdfLayout';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export async function loadPdfDocument(blob: Blob): Promise<PDFDocumentProxy> {
  const data = new Uint8Array(await blob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
  });
  return loadingTask.promise;
}

export async function extractPdfPageText(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  mode: PdfExtractMode = 'auto'
): Promise<string> {
  const clamped = Math.max(1, Math.min(pageNumber, pdf.numPages));
  const page = await pdf.getPage(clamped);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();

  const spans: PdfTextSpan[] = [];
  for (const item of content.items) {
    if (!('str' in item)) continue;
    const text = item.str;
    if (!text) continue;
    const transform = item.transform;
    const height =
      typeof item.height === 'number' && item.height > 0
        ? item.height
        : Math.hypot(transform[2], transform[3]) || 10;
    spans.push({
      x: transform[4],
      y: transform[5],
      width: typeof item.width === 'number' ? item.width : 0,
      height,
      str: text,
      hasEOL: Boolean(item.hasEOL),
    });
  }

  return extractOrderedTextFromSpans(spans, viewport.width, mode);
}

export async function extractPdfPagesText(
  pdf: PDFDocumentProxy,
  startPage: number,
  endPage: number,
  mode: PdfExtractMode = 'auto'
): Promise<string> {
  const from = Math.max(1, Math.min(startPage, pdf.numPages));
  const to = Math.max(from, Math.min(endPage, pdf.numPages));
  const chunks: string[] = [];
  for (let p = from; p <= to; p++) {
    const pageText = await extractPdfPageText(pdf, p, mode);
    if (pageText) chunks.push(pageText);
  }
  return chunks.join('\n\n');
}
