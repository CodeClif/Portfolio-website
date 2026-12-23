import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const games = {
  world: {
    title: "Clif’s World",
    description: 'Hop in and drive around a 3D island to discover what Clif builds in Ghana.',
    alt: 'A red car on a tiny island with a glowing pink tree.',
  },
  race: {
    title: 'Redline: Dust Run',
    description: 'Combat racing in armed desert buggies. Three tracks, five cars, solo or with up to three friends by invite code. Free, in the browser.',
    alt: 'A red war buggy with an exposed engine drifts across a desert road behind three rivals, under the word Redline.',
  },
};

const escapeHtml = (value) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// World and Redline ship as standalone HTML, so they bypass BaseLayout.
// Add head tags to the generated copies without touching either game bundle.
export function gameSocial() {
  let config;
  return {
    name: 'clif-game-social',
    hooks: {
      'astro:config:done': ({ config: resolved }) => { config = resolved; },
      'astro:build:done': async ({ dir }) => {
        const base = config.base.replace(/\/?$/, '/');
        for (const [slug, { title, description, alt }] of Object.entries(games)) {
          const file = fileURLToPath(new URL(`${slug}/index.html`, dir));
          const html = await fs.readFile(file, 'utf8');
          const url = new URL(`${base}${slug}/`, config.site).href;
          const image = new URL(`${base}og/game-${slug}.png`, config.site).href;
          const fields = {
            'og:type': 'website', 'og:site_name': 'Clif Code', 'og:title': title,
            'og:description': description, 'og:url': url, 'og:image': image,
            'og:image:type': 'image/png', 'og:image:width': '1200', 'og:image:height': '630',
            'og:image:alt': alt, 'twitter:card': 'summary_large_image',
            'twitter:title': title, 'twitter:description': description, 'twitter:image': image,
            'twitter:image:alt': alt,
          };
          const tags = [
            `<meta name="description" content="${escapeHtml(description)}">`,
            `<link rel="canonical" href="${escapeHtml(url)}">`,
            ...Object.entries(fields).map(([key, value]) =>
              `<meta ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${escapeHtml(value)}">`),
          ].join('\n');
          if (!html.includes('</head>') || !/<title>.*?<\/title>/s.test(html)) {
            throw new Error(`Game HTML is missing a head or title: ${file}`);
          }
          await fs.writeFile(file, html.replace(/<meta\s+name="description"[^>]*>\s*/i, '')
            .replace(/<title>.*?<\/title>/s, `<title>${escapeHtml(title)} · Clif Code</title>`)
            .replace('</head>', `${tags}\n</head>`));
        }
      },
    },
  };
}
