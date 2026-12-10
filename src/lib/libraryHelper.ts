import {
  cleanDocumentTitle,
  createId,
  detectPatternKind,
  type LibraryDocument,
  type PatternMeta,
  type PatternRange,
} from '../types';
import { saveLibraryDocument, savePatternFile } from './db';
import { parseEpubBlob } from './epubEngine';
import { loadPdfDocument } from './pdfEngine';

/**
 * Stores a pattern file once in the shared Pattern Library (IndexedDB),
 * extracting title/author/pageCount metadata for PDF & EPUB collections.
 */
export async function addFileToLibrary(file: File): Promise<LibraryDocument> {
  const detected = detectPatternKind(file);
  const kind: LibraryDocument['kind'] = detected === 'none' ? 'pdf' : detected;
  const now = Date.now();
  const id = createId('lib');

  let title = cleanDocumentTitle(file.name) || 'Untitled Pattern';
  let author: string | undefined;
  let pageCount: number | undefined;
  let fileId: string | undefined;
  let textContent: string | undefined;

  if (kind === 'text') {
    textContent = await file.text();
  } else {
    fileId = createId('file');
    await savePatternFile({
      id: fileId,
      blob: file,
      name: file.name,
      mimeType:
        file.type ||
        (kind === 'epub'
          ? 'application/epub+zip'
          : kind === 'pdf'
            ? 'application/pdf'
            : 'application/octet-stream'),
      updatedAt: now,
    });

    // Best-effort metadata extraction for PDF/EPUB collections
    try {
      if (kind === 'epub') {
        const parsed = await parseEpubBlob(file);
        if (parsed.title && parsed.title !== 'Untitled EPUB') {
          title = parsed.title;
        }
        author = parsed.author;
        pageCount = parsed.chapters.length;
      } else if (kind === 'pdf') {
        const pdf = await loadPdfDocument(file);
        pageCount = pdf.numPages;
        pdf.destroy();
      }
    } catch {
      // Metadata extraction is optional; keep filename fallback
    }
  }

  const doc: LibraryDocument = {
    id,
    title,
    author,
    kind,
    fileName: file.name,
    mimeType: file.type,
    fileSize: file.size,
    fileId,
    textContent,
    pageCount,
    createdAt: now,
    updatedAt: now,
  };

  await saveLibraryDocument(doc);
  return doc;
}

export function buildPatternMetaFromLibrary(
  doc: LibraryDocument,
  range?: PatternRange
): PatternMeta {
  return {
    kind: doc.kind,
    libraryDocId: doc.id,
    libraryTitle: doc.title,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    fileId: doc.fileId,
    textContent: doc.textContent,
    pageCount: doc.pageCount,
    range,
  };
}
