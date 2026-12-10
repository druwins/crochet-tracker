import JSZip from 'jszip';
import DOMPurify from 'dompurify';

export interface EpubChapterMeta {
  index: number;
  id: string;
  href: string;
  fullPath: string;
  title: string;
}

export interface EpubTocItem {
  label: string;
  chapterIndex: number;
  fragment?: string;
  depth: number;
}

export interface ParsedEpub {
  title: string;
  author?: string;
  zip: JSZip;
  chapters: EpubChapterMeta[];
  toc: EpubTocItem[];
}

export interface RenderedEpubChapter {
  html: string;
  plainText: string;
  objectUrls: string[];
}

export function resolveRelativePath(baseFilePath: string, relativeHref: string): string {
  const cleanHref = relativeHref.split('#')[0].split('?')[0];
  let decodedHref = cleanHref;
  try {
    decodedHref = decodeURIComponent(cleanHref);
  } catch {
    decodedHref = cleanHref;
  }

  if (decodedHref.startsWith('/')) {
    return decodedHref.replace(/^\/+/, '');
  }

  const baseDirParts = baseFilePath.includes('/')
    ? baseFilePath.slice(0, baseFilePath.lastIndexOf('/')).split('/').filter(Boolean)
    : [];
  const relParts = decodedHref.split('/');

  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      baseDirParts.pop();
    } else {
      baseDirParts.push(part);
    }
  }
  return baseDirParts.join('/');
}

function getZipFileCaseInsensitive(zip: JSZip, path: string): JSZip.JSZipObject | null {
  const direct = zip.file(path);
  if (direct) return direct;
  const lower = path.toLowerCase();
  const match = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
  return match ? zip.file(match) : null;
}

function guessImageMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

function parseXml(xmlText: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    return parser.parseFromString(xmlText, 'text/html');
  }
  return doc;
}

function parseChapterDoc(xhtmlText: string): Document {
  const parser = new DOMParser();
  // HTML parser is more forgiving of real-world EPUB XHTML quirks while preserving structure
  return parser.parseFromString(xhtmlText, 'text/html');
}

export async function parseEpubBlob(blob: Blob): Promise<ParsedEpub> {
  const zip = await JSZip.loadAsync(blob);

  // 1. Locate OPF path from META-INF/container.xml
  const containerFile = getZipFileCaseInsensitive(zip, 'META-INF/container.xml');
  if (!containerFile) {
    throw new Error('Invalid EPUB: missing META-INF/container.xml');
  }
  const containerXml = await containerFile.async('text');
  const containerDoc = parseXml(containerXml);
  const rootfileEl = containerDoc.querySelector('rootfile');
  const opfPath = rootfileEl?.getAttribute('full-path');
  if (!opfPath) {
    throw new Error('Invalid EPUB: missing rootfile path in container.xml');
  }

  // 2. Parse OPF manifest, spine, and metadata
  const opfFile = getZipFileCaseInsensitive(zip, opfPath);
  if (!opfFile) {
    throw new Error(`Invalid EPUB: missing OPF file at ${opfPath}`);
  }
  const opfXml = await opfFile.async('text');
  const opfDoc = parseXml(opfXml);

  const titleEl =
    opfDoc.getElementsByTagNameNS('*', 'title')[0] || opfDoc.querySelector('title');
  const creatorEl =
    opfDoc.getElementsByTagNameNS('*', 'creator')[0] || opfDoc.querySelector('creator');
  const title = titleEl?.textContent?.trim() || 'Untitled EPUB';
  const author = creatorEl?.textContent?.trim() || undefined;

  const manifestMap = new Map<
    string,
    { href: string; mediaType: string; properties: string; fullPath: string }
  >();

  const itemEls = Array.from(opfDoc.querySelectorAll('manifest > item, item'));
  let navPath: string | null = null;
  let ncxPath: string | null = null;

  for (const el of itemEls) {
    const id = el.getAttribute('id');
    const href = el.getAttribute('href');
    if (!id || !href) continue;
    const mediaType = el.getAttribute('media-type') || '';
    const properties = el.getAttribute('properties') || '';
    const fullPath = resolveRelativePath(opfPath, href);
    manifestMap.set(id, { href, mediaType, properties, fullPath });

    if (properties.split(/\s+/).includes('nav')) {
      navPath = fullPath;
    }
    if (mediaType === 'application/x-dtbncx+xml') {
      ncxPath = fullPath;
    }
  }

  // Spine order
  const spineEl = opfDoc.querySelector('spine');
  if (!ncxPath && spineEl?.getAttribute('toc')) {
    const tocId = spineEl.getAttribute('toc')!;
    ncxPath = manifestMap.get(tocId)?.fullPath ?? null;
  }

  const itemrefEls = Array.from(opfDoc.querySelectorAll('spine > itemref, itemref'));
  const chapters: EpubChapterMeta[] = [];
  const pathToChapterIndex = new Map<string, number>();

  for (const ref of itemrefEls) {
    const idref = ref.getAttribute('idref');
    if (!idref) continue;
    const item = manifestMap.get(idref);
    if (!item) continue;
    const index = chapters.length;
    chapters.push({
      index,
      id: idref,
      href: item.href,
      fullPath: item.fullPath,
      title: `Section ${index + 1}`,
    });
    pathToChapterIndex.set(item.fullPath.toLowerCase(), index);
  }

  if (chapters.length === 0) {
    throw new Error('No readable chapters found inside this EPUB.');
  }

  // 3. Parse Table of Contents (EPUB 3 nav preferred, fallback to EPUB 2 ncx)
  const toc: EpubTocItem[] = [];

  if (navPath) {
    const navFile = getZipFileCaseInsensitive(zip, navPath);
    if (navFile) {
      const navText = await navFile.async('text');
      const navDoc = parseChapterDoc(navText);
      const navEl =
        navDoc.querySelector('nav[epub\\:type="toc"], nav[role="doc-toc"], nav') ?? navDoc.body;

      const walkList = (listEl: Element, depth: number) => {
        for (const child of Array.from(listEl.children)) {
          if (child.tagName.toLowerCase() !== 'li') continue;
          const link = child.querySelector(':scope > a');
          if (link) {
            const rawHref = link.getAttribute('href') || '';
            const label = link.textContent?.replace(/\s+/g, ' ').trim() || '';
            const [hrefPart, fragment] = rawHref.split('#');
            const targetPath = resolveRelativePath(navPath!, hrefPart);
            const chapterIndex = pathToChapterIndex.get(targetPath.toLowerCase());
            if (label && chapterIndex !== undefined) {
              toc.push({ label, chapterIndex, fragment, depth });
              if (chapters[chapterIndex].title.startsWith('Section ')) {
                chapters[chapterIndex].title = label;
              }
            }
          }
          const nested = child.querySelector(':scope > ol, :scope > ul');
          if (nested) walkList(nested, depth + 1);
        }
      };

      const rootList = navEl?.querySelector('ol, ul');
      if (rootList) walkList(rootList, 0);
    }
  }

  if (toc.length === 0 && ncxPath) {
    const ncxFile = getZipFileCaseInsensitive(zip, ncxPath);
    if (ncxFile) {
      const ncxText = await ncxFile.async('text');
      const ncxDoc = parseXml(ncxText);
      const navMap = ncxDoc.querySelector('navMap');

      const walkNavPoints = (parent: Element, depth: number) => {
        for (const child of Array.from(parent.children)) {
          if (child.localName !== 'navPoint') continue;
          const label =
            child.querySelector('navLabel > text')?.textContent?.replace(/\s+/g, ' ').trim() || '';
          const src = child.querySelector('content')?.getAttribute('src') || '';
          const [hrefPart, fragment] = src.split('#');
          const targetPath = resolveRelativePath(ncxPath!, hrefPart);
          const chapterIndex = pathToChapterIndex.get(targetPath.toLowerCase());
          if (label && chapterIndex !== undefined) {
            toc.push({ label, chapterIndex, fragment, depth });
            if (chapters[chapterIndex].title.startsWith('Section ')) {
              chapters[chapterIndex].title = label;
            }
          }
          walkNavPoints(child, depth + 1);
        }
      };

      if (navMap) walkNavPoints(navMap, 0);
    }
  }

  // Fallback TOC entries from chapters if none were declared
  if (toc.length === 0) {
    for (const ch of chapters) {
      toc.push({ label: ch.title, chapterIndex: ch.index, depth: 0 });
    }
  }

  return { title, author, zip, chapters, toc };
}

function extractReadablePlainText(body: HTMLElement): string {
  const blocks: string[] = [];
  const blockTags = new Set([
    'P',
    'DIV',
    'LI',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'TR',
    'BLOCKQUOTE',
    'PRE',
    'DT',
    'DD',
  ]);

  let currentLine = '';
  const flush = () => {
    const trimmed = currentLine.replace(/\s+/g, ' ').trim();
    if (trimmed) blocks.push(trimmed);
    currentLine = '';
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      currentLine += node.textContent || '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return;
    if (tag === 'BR') {
      flush();
      return;
    }
    const isBlock = blockTags.has(tag);
    if (isBlock) flush();
    for (const child of Array.from(el.childNodes)) {
      walk(child);
    }
    if (isBlock) flush();
  };

  walk(body);
  flush();
  return blocks.join('\n');
}

export async function renderEpubChapter(
  epub: ParsedEpub,
  chapterIndex: number
): Promise<RenderedEpubChapter> {
  const chapter = epub.chapters[chapterIndex];
  if (!chapter) {
    throw new Error('Chapter not found');
  }

  const chapterFile = getZipFileCaseInsensitive(epub.zip, chapter.fullPath);
  if (!chapterFile) {
    throw new Error(`Chapter file missing in EPUB: ${chapter.fullPath}`);
  }

  const xhtml = await chapterFile.async('text');
  const doc = parseChapterDoc(xhtml);
  const body = doc.body;
  const objectUrls: string[] = [];

  const pathToChapterIndex = new Map<string, number>();
  epub.chapters.forEach((ch) => pathToChapterIndex.set(ch.fullPath.toLowerCase(), ch.index));

  // Resolve embedded <img> tags to Blob URLs
  const imgEls = Array.from(body.querySelectorAll('img'));
  for (const img of imgEls) {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:') || src.startsWith('http://') || src.startsWith('https://')) {
      continue;
    }
    const resolved = resolveRelativePath(chapter.fullPath, src);
    const imgFile = getZipFileCaseInsensitive(epub.zip, resolved);
    if (imgFile) {
      const arrayBuf = await imgFile.async('arraybuffer');
      const blob = new Blob([arrayBuf], { type: guessImageMime(resolved) });
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      img.setAttribute('src', url);
      img.setAttribute('loading', 'lazy');
    }
  }

  // Resolve SVG <image> tags (common for cover pages in EPUBs)
  const svgImages = Array.from(body.querySelectorAll('image'));
  for (const svgImg of svgImages) {
    const href = svgImg.getAttribute('href') || svgImg.getAttribute('xlink:href');
    if (!href || href.startsWith('data:') || href.startsWith('http')) continue;
    const resolved = resolveRelativePath(chapter.fullPath, href);
    const imgFile = getZipFileCaseInsensitive(epub.zip, resolved);
    if (imgFile) {
      const arrayBuf = await imgFile.async('arraybuffer');
      const blob = new Blob([arrayBuf], { type: guessImageMime(resolved) });
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      // Replace SVG wrapper with clean responsive <img> if it's a single-image SVG page
      const parentSvg = svgImg.closest('svg');
      if (parentSvg && parentSvg.querySelectorAll('image').length === 1) {
        const replacement = doc.createElement('img');
        replacement.setAttribute('src', url);
        replacement.setAttribute('alt', 'Pattern illustration');
        parentSvg.replaceWith(replacement);
      } else {
        svgImg.setAttribute('href', url);
      }
    }
  }

  // Rewrite internal EPUB links so they navigate chapters in-app
  const linkEls = Array.from(body.querySelectorAll('a[href]'));
  for (const a of linkEls) {
    const href = a.getAttribute('href') || '';
    if (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:')) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      continue;
    }
    const [hrefPart, fragment] = href.split('#');
    const targetPath = hrefPart
      ? resolveRelativePath(chapter.fullPath, hrefPart)
      : chapter.fullPath;
    const targetIndex = pathToChapterIndex.get(targetPath.toLowerCase());
    if (targetIndex !== undefined) {
      a.setAttribute('href', '#');
      a.setAttribute('data-epub-chapter', String(targetIndex));
      if (fragment) a.setAttribute('data-epub-fragment', fragment);
    }
  }

  // Strip inline styles that force tiny unreadable fonts or dark-mode-breaking backgrounds
  for (const styled of Array.from(body.querySelectorAll('[style]'))) {
    styled.removeAttribute('style');
  }

  const plainText = extractReadablePlainText(body);

  const cleanHtml = DOMPurify.sanitize(body.innerHTML, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['data-epub-chapter', 'data-epub-fragment', 'target', 'rel'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|blob|data):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
  });

  return {
    html: cleanHtml,
    plainText,
    objectUrls,
  };
}
