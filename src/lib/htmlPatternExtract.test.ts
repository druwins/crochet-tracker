import { describe, expect, it } from 'vitest';
import { extractTextFromPatternHtml } from './htmlPatternExtract';
import { parseCrochetPatternText } from './patternParser';

describe('extractTextFromPatternHtml', () => {
  it('strips blog forms, newsletter widgets, nav/aside/ads, and preserves headings & lists', () => {
    const html = `
      <!--StartFragment-->
      <article class="entry-content">
        <nav class="breadcrumb"><a href="/">Home</a> &gt; Free Patterns</nav>
        <h2>You will need:</h2>
        <ul>
          <li>Approx 180g Red Heart Hygge in Rust</li>
          <li>Crochet Hook in Size 4mm</li>
          <li>12mm safety eyes</li>
        </ul>

        <div class="newsletter-signup-box">
          <h3>Want more Free patterns?</h3>
          <p>Join the newsletter for weekly free patterns!</p>
          <form>
            <label>Email Address</label>
            <input type="email" />
            <button type="submit">Subscribe</button>
          </form>
        </div>

        <aside class="mediavine-ad-slot">Sponsored Ad Content</aside>

        <h3>Nose/Mouth</h3>
        <p>Round 1: SC 5 in magic circle.<br>Round 2: SC INC in each around. (10)</p>

        <h3>Body and Head</h3>
        <p>Round 1: In a magic circle, 6 SC.</p>
        <p>Round 2: SC INC in each around. (12)</p>

        <div class="share-buttons"><button>Pin It</button><button>Share</button></div>
      </article>
      <!--EndFragment-->
    `;

    const extracted = extractTextFromPatternHtml(html);

    expect(extracted.strippedBlocks).toBeGreaterThanOrEqual(4);
    expect(extracted.headingCount).toBe(3);
    expect(extracted.text).not.toContain('Subscribe');
    expect(extracted.text).not.toContain('Sponsored Ad Content');
    expect(extracted.text).not.toContain('Pin It');
    expect(extracted.text).not.toContain('Home');
    expect(extracted.text).toContain('You will need:');
    expect(extracted.text).toContain('Nose/Mouth');
    expect(extracted.text).toContain('Body and Head');

    // End-to-end check into the crochet pattern parser
    const parsed = parseCrochetPatternText(extracted.text, { expandRanges: true });
    expect(parsed.sections.map((s) => s.name)).toEqual(['Nose/Mouth', 'Body and Head']);
    expect(parsed.rounds).toHaveLength(4);
    expect(parsed.supplies?.hooks).toEqual([{ size: '4.0 mm (G-6)' }]);
    expect(parsed.supplies?.yarns).toEqual([
      { name: 'Red Heart Hygge (Approx 180g)', color: 'Rust' },
    ]);
    expect(parsed.supplies?.notions).toEqual(['12mm safety eyes']);
  });

  it('decodes HTML entities and removes hidden elements', () => {
    const html = `
      <div>
        <h2>Arms (make 2)</h2>
        <span style="display: none">Hidden SEO text</span>
        <span aria-hidden="true">Decorative icon</span>
        <p>Rounds 4&ndash;6: sc around (12)</p>
      </div>
    `;
    const extracted = extractTextFromPatternHtml(html);
    expect(extracted.text).toBe('Arms (make 2)\n\nRounds 4–6: sc around (12)');
  });
});
