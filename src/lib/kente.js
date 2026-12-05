// Weaves a cloth from a post. The title picks the colours and warp stripes;
// every paragraph becomes one woven block, taller for a longer paragraph, with
// a motif chosen by its words. Same text, same cloth. These are original
// patterns in the manner of kente strip weaving, not named traditional designs.
export const STRIP = 24; // threads across one strip

const GOLD = '#e8a815', GREEN = '#11734b', RED = '#b3261e', BLACK = '#17130f', BLUE = '#1f4e99', CREAM = '#f3e8cc';
const PALETTES = [
  [GOLD, GREEN, RED, BLACK], [BLUE, GOLD, CREAM, BLACK], [RED, GOLD, BLACK, CREAM],
  [GREEN, GOLD, BLACK, RED], [BLACK, GOLD, RED, CREAM], [GOLD, BLUE, BLACK, GREEN],
  [BLUE, CREAM, RED, GOLD], [GREEN, CREAM, GOLD, BLACK]
];

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// small enough to hand to the browser as an attribute
export const clothSpec = (title, sections) => ({
  seed: hash(title),
  blocks: sections.flatMap((s) => s.paragraphs).map((p) => [Math.max(6, Math.min(14, Math.round(p.length / 55))), hash(p)])
});

// x runs 0..11 (mirrored to the other half), y counts rows inside the block
const MOTIFS = [
  (x, y) => (x + Math.abs((y % 12) - 6)) % 6 < 3,                 // zigzag
  (x, y) => Math.abs(11 - x - 5) + Math.abs((y % 11) - 5) < 5,    // diamond
  (x, y) => ((x >> 2) + (y >> 2)) % 2 === 0,                      // checker
  (x, y) => x % 4 < 2 && y % 6 < 4,                               // comb
  (x, y) => x >= 11 - (y % 8) && x % 8 !== 0,                     // steps
  (x, y) => y % 5 < 2 || (x > 8 && y % 5 === 3),                  // bars
  (x, y) => 11 - x <= Math.abs((y % 12) - 6)                      // hourglass
];

// an array of rows, each an array of STRIP colours
export function weave({ seed, blocks }) {
  const colours = PALETTES[seed % PALETTES.length];
  const [ground, a, b, c] = colours;
  let bits = seed;
  const next = (n) => { bits = Math.imul(bits ^ (bits >>> 13), 1540483477) >>> 0; return (bits >>> 8) % n; };
  const half = [];
  while (half.length < STRIP / 2) {
    const colour = colours[next(4)];
    for (let i = 1 + next(3); i > 0 && half.length < STRIP / 2; i--) half.push(colour);
  }
  const warp = [...half, ...[...half].reverse()];
  const rows = [];
  const plain = (n) => { for (let i = 0; i < n; i++) rows.push(warp); };
  const bar = (colour) => rows.push(Array(STRIP).fill(colour));
  for (const [height, h] of blocks) {
    plain(3 + (h % 4));
    const motif = MOTIFS[h % MOTIFS.length];
    const ink = [a, b, c][(h >>> 4) % 3];
    const back = (h >>> 7) % 3 === 0 && ink !== b ? b : ground;
    bar(c); bar(a);
    for (let y = 0; y < height; y++) {
      rows.push(Array.from({ length: STRIP }, (_, x) => motif(x < 12 ? x : STRIP - 1 - x, y) ? ink : back));
    }
    bar(a); bar(c);
  }
  plain(4);
  return rows;
}

// A strip as SVG. flat: lay it on its side. take: use only the first rows.
export function stripSvg(spec, { flat = false, take, attrs = '' } = {}) {
  const rows = weave(spec).slice(0, take);
  const paths = {};
  rows.forEach((row, y) => {
    for (let x = 0, end; x < STRIP; x = end) {
      for (end = x + 1; end < STRIP && row[end] === row[x]; end++);
      paths[row[x]] = (paths[row[x]] || '') + (flat ? `M${y} ${x}h1v${end - x}h-1z` : `M${x} ${y}h${end - x}v1h${x - end}z`);
    }
  });
  const box = flat ? `0 0 ${rows.length} ${STRIP}` : `0 0 ${STRIP} ${rows.length}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true" ${attrs}>`
    + Object.entries(paths).map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join('') + '</svg>';
}
