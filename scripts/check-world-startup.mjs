import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';

const world = new URL('../dist/world/', import.meta.url);
const html = await fs.readFile(new URL('index.html', world), 'utf8');
const entry = html.match(/<script type="module" fetchpriority="high" crossorigin src="(\.\/assets\/index-fast-([a-f0-9]{12})\.js)"/);
assert.ok(entry, 'World must discover the versioned entry at high priority');
assert.ok(entry.index < html.indexOf('respawnsReferences-compressed.glb'), 'Entry must precede model preloads');
for (const pattern of [/href="(\.\/assets\/rapier-[^"]+\.js)"/, /href="(\.\/assets\/rapier_wasm3d_bg-[^"]+\.wasm)"/]) {
  const hint = html.match(pattern);
  assert.ok(hint && hint.index < html.indexOf('respawnsReferences-compressed.glb'));
  await fs.access(new URL(hint[1], world));
}
const script = await fs.readFile(new URL(entry[1], world), 'utf8');
assert.match(script, /ticker\.wait\(\.25,\(\)=>\{this\.reveal\.updateStep\(0\)\}\)/);
assert.match(script, /ticker\.wait\(\.25,\(\)=>\{this\.game\.world\.intro\.showLabel\(\)\}\)/);
assert.equal(createHash('sha256').update(script).digest('hex').slice(0, 12), entry[2]);
assert.ok((await fs.readFile(new URL('sw.js', world), 'utf8')).includes(`-${entry[2]}'`));
const fun = await fs.readFile(new URL('../dist/fun/index.html',import.meta.url),'utf8');
const link = process.env.DEPLOY_TARGET === 'ipfs' ? '/race/' : '/Portfolio-website/race/';
assert.ok(fun.includes(`href="${link}"`) && fun.includes('Redline: Dust Run'));
assert.ok((await fs.readFile(new URL('../dist/race/index.html',import.meta.url),'utf8')).includes('src="./drive.js"') || (await fs.readFile(new URL('../dist/race/index.html',import.meta.url),'utf8')).includes('src=./drive.js'));
console.log('World startup and Fun → Redline passed');
