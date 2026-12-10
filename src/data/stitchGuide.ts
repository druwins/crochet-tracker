export type StitchCategory = 'essentials' | 'stitches' | 'techniques';

export interface StitchGuideItem {
  id: string;
  name: string;
  abbreviation?: string;
  /** Tokens matched inside round instructions to offer quick one-tap lookup */
  matchTokens: string[];
  category: StitchCategory;
  image: string;
  paragraphs: string[];
}

export const STITCH_GUIDE_ITEMS: StitchGuideItem[] = [
  {
    id: 'ch',
    name: 'Chain',
    abbreviation: 'ch',
    matchTokens: ['ch'],
    category: 'essentials',
    image: '/stitches/ch.svg',
    paragraphs: [
      'Used to build a starting foundation row, add turning height, or span open gaps.',
      'Start with a slip knot on your hook. Yarn over and pull the working yarn through the loop on the hook to form one chain. Keep tension relaxed and repeat for the number of chains called for.',
    ],
  },
  {
    id: 'sc',
    name: 'Single Crochet',
    abbreviation: 'sc',
    matchTokens: ['sc'],
    category: 'essentials',
    image: '/stitches/sc.svg',
    paragraphs: [
      'A dense, sturdy stitch widely used for amigurumi, bags, and structured fabric.',
      'Insert your hook into the target stitch, yarn over, and pull up a loop so two loops sit on the hook. Yarn over again and pull through both loops to finish the stitch.',
    ],
  },
  {
    id: 'slst',
    name: 'Slip Stitch',
    abbreviation: 'slst',
    matchTokens: ['slst', 'sl st'],
    category: 'essentials',
    image: '/stitches/slst.svg',
    paragraphs: [
      'Adds virtually no height—handy for joining rounds, traveling across stitches, or creating crisp edges.',
      'Insert your hook into the stitch, yarn over, and pull that same loop directly through both the stitch and the active loop on your hook in one motion.',
    ],
  },
  {
    id: 'magic-ring',
    name: 'Magic Ring',
    abbreviation: 'MR',
    matchTokens: ['mr', 'magic ring'],
    category: 'essentials',
    image: '/stitches/magic-ring.svg',
    paragraphs: [
      'An adjustable starting loop for working in the round that cinches completely shut with no center gap.',
      'Loop the yarn around your fingers with the working strand crossing over the tail. Slide your hook under the front strand, catch the working yarn, pull up a loop, and chain 1 to secure the ring. Work Round 1 stitches directly over both the ring and the tail end, then tug the tail firmly to close the center.',
      'Quick alternative: Chain 2 and work all Round 1 stitches into the second chain from the hook.',
    ],
  },
  {
    id: 'inc',
    name: 'Increase',
    abbreviation: 'inc',
    matchTokens: ['inc'],
    category: 'essentials',
    image: '/stitches/inc.svg',
    paragraphs: [
      'Expands stitch count to widen flat circles, spheres, or garment shaping.',
      'Work two stitches (typically two single crochets unless the pattern specifies another stitch) into the exact same stitch space.',
    ],
  },
  {
    id: 'dec',
    name: 'Invisible Decrease',
    abbreviation: 'dec',
    matchTokens: ['dec'],
    category: 'essentials',
    image: '/stitches/dec.svg',
    paragraphs: [
      'Reduces two stitches into one while keeping amigurumi fabric smooth and minimizing gaps.',
      'Insert your hook upward through the front loop only of the next stitch, then immediately through the front loop only of the following stitch. Yarn over and pull through both front loops (two loops remain on the hook), then yarn over and pull through both remaining loops.',
    ],
  },
  {
    id: 'hdc',
    name: 'Half Double Crochet',
    abbreviation: 'hdc',
    matchTokens: ['hdc'],
    category: 'stitches',
    image: '/stitches/hdc.svg',
    paragraphs: [
      'Sits between single and double crochet in height, producing a soft, slightly stretchy drape. Standard turning chain: 2.',
      'Yarn over first, insert your hook into the stitch, yarn over, and pull up a loop (three loops on the hook). Yarn over once more and draw through all three loops at once.',
    ],
  },
  {
    id: 'dc',
    name: 'Double Crochet',
    abbreviation: 'dc',
    matchTokens: ['dc'],
    category: 'stitches',
    image: '/stitches/dc.svg',
    paragraphs: [
      'A classic tall stitch that builds fabric quickly for blankets, shawls, and garments. Standard turning chain: 3.',
      'Yarn over, insert your hook into the stitch, yarn over, and pull up a loop (three loops on the hook). Yarn over and pull through the first two loops, then yarn over and pull through the last two loops.',
    ],
  },
  {
    id: 'tr',
    name: 'Treble (Triple) Crochet',
    abbreviation: 'tr',
    matchTokens: ['tr'],
    category: 'stitches',
    image: '/stitches/tr.svg',
    paragraphs: [
      'An extra-tall stitch suited to lacy textures and open stitch patterns. Standard turning chain: 4.',
      'Yarn over twice, insert your hook into the stitch, yarn over, and pull up a loop (four loops on the hook). Work off two loops at a time: yarn over and pull through two loops, repeat a second time, and yarn over to pull through the final two loops.',
    ],
  },
  {
    id: 'picot',
    name: 'Picot Stitch',
    abbreviation: 'picot',
    matchTokens: ['picot'],
    category: 'stitches',
    image: '/stitches/picot.svg',
    paragraphs: [
      'Forms a tiny pointed loop along borders, leaves, and lace trim.',
      'Chain the number of stitches called for (commonly 3), then slip stitch back into the first chain of that group—or into the top of the base stitch if your pattern instructs—to anchor the tiny loop.',
    ],
  },
  {
    id: 'bobble',
    name: 'Bobble Stitch',
    abbreviation: 'bobble',
    matchTokens: ['bobble'],
    category: 'stitches',
    image: '/stitches/bobble.svg',
    paragraphs: [
      'Creates a raised, rounded puff that pops out on the opposite side of your work.',
      'In a single stitch, work several incomplete double crochets (commonly 3 to 5): for each one, yarn over, insert into the same stitch, pull up a loop, yarn over, and pull through just the first two loops. Once all partial stitches are on the hook, yarn over and draw through every loop together to close the cluster.',
    ],
  },
  {
    id: 'camel',
    name: 'Camel Stitch',
    abbreviation: 'camel',
    matchTokens: ['camel', 'third loop'],
    category: 'stitches',
    image: '/stitches/camel.svg',
    paragraphs: [
      'Produces a knit-like horizontal braid by tilting the top V of half double crochet stitches forward.',
      'Work half double crochet stitches into the horizontal third bar located just behind/below the top two loops of each hdc from the previous row or round.',
    ],
  },
  {
    id: 'flo-blo',
    name: 'Front Loop Only & Back Loop Only',
    abbreviation: 'FLO / BLO',
    matchTokens: ['flo', 'blo', 'front loop', 'back loop'],
    category: 'techniques',
    image: '/stitches/flo-blo.svg',
    paragraphs: [
      'Each finished stitch is topped by a V shape made of two strands: the front loop sits closest to you and the back loop sits farther away.',
      'Insert your hook under only the front strand (FLO) or only the back strand (BLO), then complete the stitch normally. BLO creates ribbed texture or sharp 90-degree edges, while FLO leaves an exposed ridge on the outside.',
    ],
  },
  {
    id: 'bp-fp',
    name: 'Front Post & Back Post Stitches',
    abbreviation: 'FP / BP',
    matchTokens: ['bp', 'fp', 'bpdc', 'fpdc', 'bpsc', 'fpsc', 'back post', 'front post'],
    category: 'techniques',
    image: '/stitches/bp-fp.svg',
    paragraphs: [
      'Creates raised vertical ribbing, cables, and textured cuffs by wrapping around the body of a stitch rather than its top loops.',
      'For a front post (FP) stitch, bring your hook from the front to the back and back to the front around the vertical post, pushing the post toward you. For a back post (BP) stitch, go from back to front and back again, pushing the post away from you. Pull up a loop and complete the stitch as usual.',
    ],
  },
  {
    id: 'oval',
    name: 'Working Around a Foundation Chain',
    abbreviation: 'oval',
    matchTokens: ['foundation chain', 'other side of the foundation'],
    category: 'techniques',
    image: '/stitches/oval.svg',
    paragraphs: [
      'Used to form ovals such as shoe soles, ears, or bag bases instead of circular starts.',
      'Work your first side of stitches down the foundation chain, placing multiple stitches (an increase) in the final chain to round the corner. Rotate the chain 180 degrees and work back along the remaining unused loops on the opposite edge, adding increases at the far end as specified before continuing in rounds.',
    ],
  },
  {
    id: 'color-change',
    name: 'Clean Color Change',
    abbreviation: 'color change',
    matchTokens: ['change to', 'color change'],
    category: 'techniques',
    image: '/stitches/color-change.svg',
    paragraphs: [
      'Switches yarn colors cleanly right at the edge between stitches without a jagged color bleed.',
      'Begin the final stitch of the old color normally, stopping right before the last pull-through. Drop the old strand, drape the new color over your hook, and pull the new yarn through the remaining loops to complete the stitch. For smoother stripes in spirals, work the first stitch of the new round as a loose slip stitch if desired, and secure tails inside the piece.',
    ],
  },
  {
    id: 'fasten-off',
    name: 'Fastening Off',
    abbreviation: 'FO',
    matchTokens: ['fasten off', 'fo'],
    category: 'techniques',
    image: '/stitches/fasten-off.svg',
    paragraphs: [
      'Locks your final loop so your work cannot unravel.',
      'Trim the working yarn, leaving enough tail to weave in (or a longer tail if needed for sewing). Pull the cut end completely through the active loop on your hook and snug it gently. Thread the tail onto a yarn needle to tuck the end invisibly through nearby stitches.',
    ],
  },
  {
    id: 'mattress',
    name: 'Mattress Stitch',
    abbreviation: 'mattress',
    matchTokens: ['mattress'],
    category: 'techniques',
    image: '/stitches/mattress.svg',
    paragraphs: [
      'An invisible hand-sewn seam ideal for joining flat panels or attaching amigurumi parts.',
      'Hold both pieces edge-to-edge with right sides facing out. Using a tapestry needle, alternate picking up matching horizontal bars or edge loops from one side and then the other in a gentle zig-zag, pulling the yarn taut every few stitches so the seam disappears.',
    ],
  },
];

/**
 * Finds stitch guide entries referenced inside a round instruction string
 * so the round spotlight card can offer quick one-tap stitch lookups.
 */
export function findMatchingStitches(instruction: string): StitchGuideItem[] {
  if (!instruction) return [];
  const lower = instruction.toLowerCase();
  const matches: StitchGuideItem[] = [];

  for (const item of STITCH_GUIDE_ITEMS) {
    const matched = item.matchTokens.some((tok) => {
      const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      return re.test(lower);
    });
    if (matched) matches.push(item);
  }
  return matches;
}
