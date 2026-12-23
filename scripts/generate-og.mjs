import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { renderGameCards } from './render-game-cards.mjs';
import { renderPoster } from '../src/scripts/colour-press/poster.mjs';
import { renderIsland, createWorld } from '../src/scripts/inkfall/city.mjs';

const root = process.cwd();
const postsDir = path.join(root, 'src/pages/posts');
const outputDir = path.join(root, 'public/og');

const escapeXml = (value = '') =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

function frontmatterValue(source, key) {
  const frontmatter = source.match(/^---\s*\n([\s\S]*?)\n---/)?.[1] ?? '';
  const match = frontmatter.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
  if (!match) return '';
  return match[1].trim().replace(/^["']|["']$/g, '');
}

// As on the site, a very short last word ("II", "me") is tied to the word before it.
const GLUE = '\u0001';
const glueShortTail = (title) => {
  const words = title.trim().split(' ');
  if (words.length <= 2 || words.at(-1).length > 3) return title;
  return [...words.slice(0, -2), `${words.at(-2)}${GLUE}${words.at(-1)}`].join(' ');
};

function greedyLines(words, maxChars) {
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars || !line) line = candidate;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Wrap into as few lines as fit and, when balance is on, even them out.
// Text beyond maxLines ends with an ellipsis.
function wrapWords(text, maxChars, maxLines = 3, balance = true) {
  const words = text.trim().split(/ +/);
  let lines = greedyLines(words, maxChars);
  for (let width = Math.ceil(text.length / lines.length); balance && width < maxChars; width++) {
    const balanced = greedyLines(words, width);
    if (balanced.length === lines.length) {
      lines = balanced;
      break;
    }
  }
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > maxChars - 1 || /[,.;:]$/.test(last)) last = last.replace(/\s*\S+$/, '');
  kept[maxLines - 1] = `${last.replace(/[,.;:]$/, '')}…`;
  return kept;
}

const brandMark = path.join(root, 'src/assets/brand/clif-code-wordmark-vertical.png');
const MARK_HEIGHT = 486;
// [max title length, font size, max characters per line] keeps titles clear of the brush mark.
const TEXT_WIDTH_CHARS = { title: [[24, 76, 19], [48, 64, 23], [Infinity, 56, 26]], description: 48 };

function cardSvg({ title, description = '', meta = '' }) {
  const [, fontSize, maxChars] = TEXT_WIDTH_CHARS.title.find(([limit]) => title.length <= limit);
  const titleLines = wrapWords(title, maxChars, 3, false);
  const titleLineHeight = Math.round(fontSize * 1.12);
  const titleTop = meta ? 196 : 150;
  // A three-line title leaves room for only two lines of description above the footer rule.
  const descriptionLines = description ? wrapWords(description, TEXT_WIDTH_CHARS.description, titleLines.length >= 3 ? 2 : 3) : [];
  const descriptionTop = titleTop + (titleLines.length - 1) * titleLineHeight + 70;

  const text = (x, y, size, weight, fill, value, extra = '') =>
    `<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${escapeXml(value)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#ffffff"/>
    ${meta ? text(72, 104, 24, 700, '#2563a6', meta, 'letter-spacing="1"') : ''}
    ${titleLines.map((line, i) => text(72, titleTop + i * titleLineHeight, fontSize, 700, '#111111', line.replaceAll(GLUE, ' '))).join('')}
    ${descriptionLines.map((line, i) => text(72, descriptionTop + i * 40, 28, 400, '#555555', line)).join('')}
    <line x1="72" y1="522" x2="840" y2="522" stroke="#e2e5e9" stroke-width="2"/>
    ${text(72, 568, 26, 700, '#111111', 'clifcode.eth')}
    ${text(250, 568, 26, 400, '#666666', 'Building things, learning out loud.')}
  </svg>`;
}

function formatDate(raw) {
  if (!raw) return '';
  const date = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date).toUpperCase();
}

// The vertical brush wordmark sits down the right edge of every card.
const mark = await sharp(brandMark).resize({ height: MARK_HEIGHT }).toBuffer({ resolveWithObject: true });

async function renderPng(filename, svg) {
  await sharp(Buffer.from(svg))
    .composite([{ input: mark.data, left: 1128 - mark.info.width, top: Math.round((630 - MARK_HEIGHT) / 2) }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(outputDir, filename));
}

await fs.rm(outputDir, { recursive: true, force: true });
await fs.mkdir(outputDir, { recursive: true });

await renderPng(
  'clif-code.png',
  cardSvg({
    title: 'Building things, learning out loud.',
    description: 'Notes, research and diary entries from Clif, a builder in Ghana.'
  })
);

const files = (await fs.readdir(postsDir)).filter((file) => file.endsWith('.mdx'));

for (const file of files) {
  const source = await fs.readFile(path.join(postsDir, file), 'utf8');
  const title = frontmatterValue(source, 'title');
  const date = frontmatterValue(source, 'date');
  const type = frontmatterValue(source, 'type');
  const description = frontmatterValue(source, 'description').replaceAll('\\"', '"');

  if (!title) continue;

  const slug = file.replace(/\.mdx$/, '');
  const meta = [formatDate(date), type?.toUpperCase()].filter(Boolean).join(' · ');

  await renderPng(
    `${slug}.png`,
    cardSvg({ title: glueShortTail(title), description, meta })
  );
}

await renderPng('waiting-room.png', cardSvg({
  title: 'The Waiting Room',
  description: 'What should a form do when the signal drops?',
  meta: 'EXPERIMENT 06 · INTERACTION DESIGN'
}));
await renderGameCards(root, outputDir);
const pressArt = await sharp(Buffer.from(renderPoster(0,'gold'))).resize({height:590}).png().toBuffer();
const pressCard = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <path fill="#f6eddb" d="M0 0h1200v630H0z"/>
  <path stroke="#246644" stroke-width="3" d="M66 80h490M66 535h490"/>
  <g fill="#20261e" font-family="Georgia,serif" font-weight="700" font-size="109" letter-spacing="-5">
    <text x="60" y="274">The Colour</text><text x="60" y="385">Press<tspan fill="#c52628">.</tspan></text>
  </g>
  <g fill="#246644" font-family="monospace" font-weight="700" font-size="21" letter-spacing="2">
    <text x="66" y="124">CLIF CODE / EXPERIMENT 07</text>
    <text x="66" y="490">THREE INKS. THREE CITY SCENES.</text>
  </g>
</svg>`);
await sharp(pressCard).composite([{input:pressArt, left:690, top:20}])
  .png({palette:true,quality:91,compressionLevel:9}).toFile(path.join(outputDir,'colour-press.png'));
const inkArt = await sharp(Buffer.from(renderIsland(createWorld()))).resize(735,630,{fit:'fill'}).png().toBuffer();
const inkCard = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="#14231e"/><path d="M54 108h86" stroke="#faaf3b" stroke-width="3"/>
<g fill="#f6e2b6" font-family="Arial,sans-serif" font-weight="700">
<text x="54" y="159" font-size="18" letter-spacing="3">CLIF CODE / 08</text>
<text x="48" y="335" font-size="104" letter-spacing="-6">Inkfall.</text>
<text x="54" y="425" font-size="24">A city in three inks</text></g></svg>`);
await sharp(inkCard).composite([{input:inkArt,left:465,top:0}]).png({palette:true,quality:90,compressionLevel:9}).toFile(path.join(outputDir,'inkfall.png'));
// Redline's card is a picture taken in the game itself.
await sharp('scripts/art/redline-card.jpg').png({palette:true,quality:90,compressionLevel:9}).toFile(path.join(outputDir,'game-race.png'));
console.log('Generated post, site and game previews in public/og');
