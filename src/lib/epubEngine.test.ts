import { describe, expect, it } from 'vitest';
import { resolveRelativePath } from './epubEngine';

describe('resolveRelativePath', () => {
  it('resolves relative sibling and parent paths inside EPUB archives', () => {
    expect(resolveRelativePath('OEBPS/content.opf', 'text/chapter1.xhtml')).toBe(
      'OEBPS/text/chapter1.xhtml'
    );
    expect(resolveRelativePath('OEBPS/text/chapter1.xhtml', '../images/bear%20head.jpg')).toBe(
      'OEBPS/images/bear head.jpg'
    );
    expect(resolveRelativePath('OEBPS/text/ch1.xhtml', 'ch2.xhtml#round-4')).toBe(
      'OEBPS/text/ch2.xhtml'
    );
    expect(resolveRelativePath('content.opf', '/images/cover.png')).toBe('images/cover.png');
  });
});
