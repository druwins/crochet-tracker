export interface HtmlPatternExtractResult {
  text: string;
  strippedBlocks: number;
  headingCount: number;
}

const STRIP_SUBTREE_TAGS = new Set([
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'iframe',
  'form',
  'nav',
  'aside',
  'footer',
  'button',
  'input',
  'select',
  'textarea',
  'label',
  'dialog',
  'figcaption',
]);

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

const PARAGRAPH_BLOCK_TAGS = new Set([
  'p',
  'li',
  'tr',
  'blockquote',
  'dt',
  'dd',
  'pre',
]);

const CONTAINER_BLOCK_TAGS = new Set([
  'div',
  'section',
  'article',
  'main',
  'header',
  'ul',
  'ol',
  'dl',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'figure',
  'details',
  'summary',
]);

const BOILERPLATE_ATTR_RE =
  /(?:^|[\s_-])(?:newsletter|subscribe|signup|sign-up|optin|opt-in|mailchimp|convertkit|flodesk|klaviyo|grow-me|mediavine|adthrive|raptive|ezoic|adsbygoogle|advertisement|sponsored|share-buttons|social-share|sharedaddy|wp-block-buttons|related-posts|jp-relatedposts|yarpp|comments-area|comment-respond|comment-list|wp-block-comments|cookie-notice|cookie-banner|breadcrumb|breadcrumbs|author-bio|sr-only|screen-reader-text|mv-ad|ad-slot|sidebar|popup-form|modal-backdrop)(?:$|[\s_-])/i;

const BOILERPLATE_ROLES = new Set([
  'navigation',
  'banner',
  'contentinfo',
  'complementary',
  'search',
  'form',
  'dialog',
]);

function isBoilerplateElement(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  if (STRIP_SUBTREE_TAGS.has(tag)) return true;
  if (el.hasAttribute('hidden')) return true;

  const ariaHidden = el.getAttribute('aria-hidden');
  if (ariaHidden && ariaHidden.toLowerCase() === 'true') return true;

  const role = el.getAttribute('role')?.trim().toLowerCase();
  if (role && BOILERPLATE_ROLES.has(role)) return true;

  const style = el.getAttribute('style') || '';
  if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(style)) return true;

  const id = el.getAttribute('id') || '';
  const className = typeof el.className === 'string' ? el.className : '';
  if ((id && BOILERPLATE_ATTR_RE.test(id)) || (className && BOILERPLATE_ATTR_RE.test(className))) {
    return true;
  }

  return false;
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractWithDomParser(html: string): HtmlPatternExtractResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const root = doc.body || doc.documentElement;

  let strippedBlocks = 0;
  let headingCount = 0;
  const chunks: string[] = [];

  const pushNewline = (count = 1) => {
    const target = '\n'.repeat(count);
    const tail = chunks[chunks.length - 1] || '';
    if (!tail) return;
    if (count === 2) {
      if (tail.endsWith('\n\n')) return;
      if (tail.endsWith('\n')) {
        chunks.push('\n');
        return;
      }
      chunks.push(target);
      return;
    }
    if (!tail.endsWith('\n')) {
      chunks.push('\n');
    }
  };

  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      // Text node
      const text = (node.nodeValue || '').replace(/\s+/g, ' ');
      if (text) chunks.push(text);
      return;
    }

    if (node.nodeType !== 1) return;
    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (isBoilerplateElement(el)) {
      strippedBlocks++;
      return;
    }

    if (tag === 'br') {
      chunks.push('\n');
      return;
    }

    if (tag === 'hr') {
      pushNewline(2);
      return;
    }

    if (HEADING_TAGS.has(tag)) {
      pushNewline(2);
      const beforeLen = chunks.length;
      for (const child of Array.from(el.childNodes)) {
        walk(child);
      }
      const produced = chunks.slice(beforeLen).join('').trim();
      if (produced) {
        headingCount++;
      }
      pushNewline(2);
      return;
    }

    if (PARAGRAPH_BLOCK_TAGS.has(tag)) {
      pushNewline(1);
      for (const child of Array.from(el.childNodes)) {
        walk(child);
      }
      pushNewline(1);
      return;
    }

    if (CONTAINER_BLOCK_TAGS.has(tag)) {
      pushNewline(1);
      for (const child of Array.from(el.childNodes)) {
        walk(child);
      }
      pushNewline(1);
      return;
    }

    if (tag === 'td' || tag === 'th') {
      for (const child of Array.from(el.childNodes)) {
        walk(child);
      }
      chunks.push(' ');
      return;
    }

    for (const child of Array.from(el.childNodes)) {
      walk(child);
    }
  };

  if (root) {
    walk(root);
  }

  return {
    text: normalizeExtractedText(chunks.join('')),
    strippedBlocks,
    headingCount,
  };
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  times: '×',
  bull: '•',
};

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    if (entity.startsWith('#')) {
      const code = parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? full;
  });
}

function attrsMatchBoilerplate(tag: string, rawAttrs: string): boolean {
  if (STRIP_SUBTREE_TAGS.has(tag)) return true;
  if (/\bhidden(?:\s*=|\s|$)/i.test(rawAttrs)) return true;
  if (/\baria-hidden\s*=\s*["']?true["']?/i.test(rawAttrs)) return true;
  if (/\bstyle\s*=\s*["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(rawAttrs)) {
    return true;
  }

  const roleMatch = rawAttrs.match(/\brole\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if (roleMatch) {
    const role = (roleMatch[1] || roleMatch[2] || roleMatch[3] || '').trim().toLowerCase();
    if (BOILERPLATE_ROLES.has(role)) return true;
  }

  const attrRegex = /\b(?:class|id)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(rawAttrs)) !== null) {
    const val = m[1] || m[2] || m[3] || '';
    if (val && BOILERPLATE_ATTR_RE.test(val)) return true;
  }

  return false;
}

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/**
 * Dependency-free fallback HTML cleaner used in non-DOM environments (e.g., Node/Vitest)
 * when DOMParser is unavailable.
 */
export function extractTextFromPatternHtmlFallback(html: string): HtmlPatternExtractResult {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, '');
  const tokenRe = /<(\/)?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*?)(\/)?>|([^<]+)/g;

  let strippedBlocks = 0;
  let headingCount = 0;
  const skipStack: string[] = [];
  const chunks: string[] = [];

  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(withoutComments)) !== null) {
    const [, isClose, rawTag, rawAttrs = '', selfClosing, textChunk] = match;

    if (textChunk !== undefined) {
      if (skipStack.length === 0) {
        const decoded = decodeHtmlEntities(textChunk).replace(/\s+/g, ' ');
        if (decoded) chunks.push(decoded);
      }
      continue;
    }

    const tag = rawTag.toLowerCase();
    const isVoid = Boolean(selfClosing) || VOID_HTML_TAGS.has(tag);

    if (isClose) {
      if (skipStack.length > 0) {
        const idx = skipStack.lastIndexOf(tag);
        if (idx >= 0) {
          skipStack.splice(idx);
        }
        continue;
      }
      if (HEADING_TAGS.has(tag)) {
        chunks.push('\n\n');
      } else if (PARAGRAPH_BLOCK_TAGS.has(tag) || CONTAINER_BLOCK_TAGS.has(tag)) {
        chunks.push('\n');
      } else if (tag === 'td' || tag === 'th') {
        chunks.push(' ');
      }
      continue;
    }

    if (skipStack.length > 0) {
      if (!isVoid) skipStack.push(tag);
      continue;
    }

    if (attrsMatchBoilerplate(tag, rawAttrs)) {
      strippedBlocks++;
      if (!isVoid) skipStack.push(tag);
      continue;
    }

    if (tag === 'br') {
      chunks.push('\n');
    } else if (tag === 'hr') {
      chunks.push('\n\n');
    } else if (HEADING_TAGS.has(tag)) {
      chunks.push('\n\n');
      headingCount++;
    } else if (PARAGRAPH_BLOCK_TAGS.has(tag) || CONTAINER_BLOCK_TAGS.has(tag)) {
      chunks.push('\n');
    }
  }

  return {
    text: normalizeExtractedText(chunks.join('')),
    strippedBlocks,
    headingCount,
  };
}

/**
 * Extracts clean, line-structured crochet pattern text from pasted web page HTML.
 * Strips newsletter forms, buttons, nav/aside/footer elements, ads, and hidden nodes
 * while preserving heading and paragraph boundaries for the pattern parser.
 */
export function extractTextFromPatternHtml(html: string): HtmlPatternExtractResult {
  if (!html || !html.trim()) {
    return { text: '', strippedBlocks: 0, headingCount: 0 };
  }
  if (typeof DOMParser !== 'undefined') {
    return extractWithDomParser(html);
  }
  return extractTextFromPatternHtmlFallback(html);
}
