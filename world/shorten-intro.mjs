import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';

// The game already has the car and world ready before these two waits.
// Keep both the reveal and tap/Enter gate, without the extra four seconds.
const delays = [
  ['this.ticker.wait(3,()=>{this.reveal.updateStep(0)})',
    'this.ticker.wait(.25,()=>{this.reveal.updateStep(0)})'],
  ['this.game.ticker.wait(1,()=>{this.game.world.intro.showLabel()})',
    'this.game.ticker.wait(.25,()=>{this.game.world.intro.showLabel()})'],
];

export async function shortenIntro(dir) {
  const page = new URL('index.html', dir);
  const html = await fs.readFile(page, 'utf8');
  const [entry] = [...html.matchAll(/<script type="module"[^>]+src="(\.\/assets\/index-[^"]+\.js)"/g)].map(m => m[1]);
  if (!entry) throw new Error('World entry module not found');
  const runtime = new URL(entry, dir);
  const original = await fs.readFile(runtime, 'utf8');
  let script = original;
  for (const [before, after] of delays) {
    if (script.split(after).length === 2 && !script.includes(before)) continue;
    if (script.split(before).length !== 2) throw new Error('World intro changed upstream; review the startup waits');
    script = script.replace(before, after);
  }
  if (script === original) return;
  const digest = createHash('sha256').update(script).digest('hex').slice(0, 12);
  const fastEntry = `./assets/index-fast-${digest}.js`;
  const worker = new URL('sw.js', dir);
  const workerScript = await fs.readFile(worker, 'utf8');
  if (!/clif-world-[a-f0-9]+/.test(workerScript)) throw new Error('World cache version not found');
  await fs.writeFile(new URL(fastEntry, dir), script);
  await fs.writeFile(page, html.replace(entry, fastEntry));
  await fs.writeFile(worker, workerScript.replace(/clif-world-[a-f0-9]+/, version => `${version}-${digest}`));
  // Retain the old asset for HTML still cached by an IPFS gateway.
}

export function worldStartup() {
  return {
    name: 'clif-world-startup',
    hooks: { 'astro:build:done': ({ dir }) => shortenIntro(new URL('world/', dir)) },
  };
}
