import path from 'node:path';
import sharp from 'sharp';

const width = 1200;
const height = 630;
const art = {
  world: 'public/world/ui/previews/home.webp',
  dumsor: 'world/overlay/images/dumsor.jpg',
};
const canyon = `
<path fill="#a75237" d="M0 385 96 240l100 42 100-103 92 22 85 140 85-12 82 115v186H0z"/>
<path fill="#74301f" d="M0 253l135 35 46 90 104-72 53 67 125 8 179 165v84H0z"/>
<path fill="#43211c" d="M0 324l128 40 55 119 183-73 186 103 87 117H0z"/>
<path fill="#211d21" d="M145 630c26-82 113-108 227-144 79-24 124-48 137-80 36-6 53-10 74-13-8 75-83 108-167 144-37 16-67 43-73 93z"/>
<path fill="none" stroke="#ffce87" stroke-width="4" stroke-dasharray="20 17" d="M243 630c21-80 112-110 188-139 66-25 94-48 111-89"/>`;
const planet = `
<circle cx="297" cy="410" r="225" fill="#25654f"/><circle cx="284" cy="384" r="208" fill="#79a45b"/>
<path d="M97 461c67 68 195 50 309-3 103-47 134-115 92-152-49-42-214-20-299 53-57 48-95 43-120 19" fill="none" stroke="#dba36c" stroke-width="39" stroke-linecap="round"/>
<path d="M178 315l50-114 39 63 46-78 73 123z" fill="#365d50"/>
<g transform="translate(257 467) rotate(-17)" fill="none" stroke="#fff5cd" stroke-width="7">
<circle cx="-37" cy="4" r="24"/><circle cx="44" cy="4" r="24"/><path d="M-37 4-10-30 17 4h-54M-10-30h43l11 34M17 4l16-34 8-12h15M-21-32h20"/></g>`;
const armies = ['#e67268', '#77adff'].map((color, team) => Array.from({ length: 24 }, (_, i) => {
  const x = 74 + team * 258 + i % 4 * 42 + Math.floor(i / 4) * 13;
  const y = 178 + Math.floor(i / 4) * 55 + i % 4 * 9;
  return `<g transform="translate(${x} ${y})" fill="${color}"><circle r="8" cy="-10"/><rect x="-10" width="20" height="22" rx="6"/></g>`;
}).join('')).join('');

const cards = [
  ['world', 'Clif’s World', 'Drive the island.', '#28213d', '#ffc1dd', ''],
  ['dumsor', 'Dumsor, 19:14', 'Accra. Then the lights go off.', '#232145', '#ffba77', ''],
  ['battle', 'Battle', 'Paint two armies.', '#212b39', '#96bcff', armies],
  ['tiny-planet', 'Tiny Planet', 'BMX on a looping world.', '#233d3b', '#c9ef9a', planet],
  ['race', 'Redline', 'A desert canyon drive.', '#492620', '#ffb17a', canyon],
  ['fun', 'Fun', 'Games and little experiments.', '#21283b', '#ffcf92',
    `<g transform="translate(35 82) scale(.61)">${planet}</g>
    <defs><clipPath id="mini-canyon"><circle cx="450" cy="398" r="126"/></clipPath></defs>
    <g clip-path="url(#mini-canyon)"><circle cx="450" cy="398" r="126" fill="#492620"/><g transform="translate(285 191) scale(.55)">${canyon}</g></g>`],
];

export async function renderGameCards(root, output) {
  for (const [slug, title, line, bg, accent, motif] of cards) {
    const bgSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="1200" height="630" fill="${bg}"/>
      <circle cx="902" cy="325" r="268" fill="#ffffff" opacity=".045"/>
      <circle cx="902" cy="325" r="239" fill="none" stroke="#ffffff" opacity=".12"/>
    </svg>`);
    const frames = [];
    if (art[slug]) {
      const image = await sharp(path.join(root, art[slug])).resize({ width: 670, height: 630, fit: 'cover' }).png().toBuffer();
      frames.push({ input: image, left: 530, top: 0 });
    }
    const labels = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <defs><linearGradient id="fade"><stop offset="0" stop-color="${bg}"/><stop offset=".79" stop-color="${bg}"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></linearGradient></defs>
      <g transform="translate(583 0)">${motif}</g>
      <rect width="710" height="630" fill="url(#fade)"/>
      <path d="M72 87h42" stroke="${accent}" stroke-width="4"/>
      <g font-family="DejaVu Sans, sans-serif">
        <text x="72" y="136" fill="${accent}" font-size="20" font-weight="700" letter-spacing="4">CLIF CODE / FUN</text>
        <text x="68" y="315" fill="#fff8ed" font-size="${title.length > 11 ? 71 : 83}" font-weight="700">${title}</text>
        <text x="73" y="374" fill="#fff8ed" opacity=".83" font-size="26">${line}</text>
        <text x="73" y="552" fill="${accent}" font-size="21">clifcode.eth.limo/${slug}/</text>
      </g>
    </svg>`);
    await sharp(bgSvg).composite([...frames, { input: labels }])
      .png({ palette: true, quality: 90, compressionLevel: 9 }).toFile(path.join(output, `game-${slug}.png`));
  }
}
