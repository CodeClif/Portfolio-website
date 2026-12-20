import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.argv[2] ?? 'dist';
const ipfs = process.env.DEPLOY_TARGET === 'ipfs';
const base = ipfs ? '/' : '/Portfolio-website/';
const origin = process.env.SITE_URL || 'https://codeclif.github.io';
const images = new Set();
for (const slug of ['fun', 'world', 'race', 'tiny-planet', 'dumsor', 'battle', 'touch-grass']) {
  const html = await fs.readFile(path.join(root, slug, 'index.html'), 'utf8');
  const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  assert.ok(head, `${slug}: missing head`);
  const prop = (key) => {
    const matches = [...head.matchAll(new RegExp(`<meta (?:name|property)="${key}" content="([^"]+)"`, 'g'))];
    assert.equal(matches.length, 1, `${slug}: expected exactly one ${key}`);
    return matches[0][1];
  };
  for (const k of ['og:title', 'og:description', 'og:image:alt']) prop(k);
  assert.equal(prop('twitter:card'), 'summary_large_image');
  const url = new URL(`${base}${slug}/`, origin).href;
  assert.equal(prop('og:url'), url);
  assert.ok(head.includes(`rel="canonical" href="${url}"`));
  const imagePath = slug === 'touch-grass' ? 'share/touch-grass.png' : `og/game-${slug}.png`;
  const image = new URL(`${base}${imagePath}`, origin).href;
  assert.equal(prop('og:image'), image);
  assert.equal(prop('twitter:image'), image);
  assert.ok(!images.has(image), `${slug}: duplicate card`);
  images.add(image);
  const file = path.join(root, imagePath);
  const { format, width, height } = await sharp(file).metadata();
  assert.deepEqual([format, width, height], ['png', 1200, 630]);
  console.log(`${slug}: unique card, ${Math.round((await fs.stat(file)).size / 1024)} KiB`);
}
