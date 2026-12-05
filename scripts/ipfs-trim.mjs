// Pinata's free plan counts every file as a pin. The 3D world is hundreds of files, so the
// IPFS copy of the site carries a small signpost to the GitHub Pages copy instead.
import { rmSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';

if (process.env.DEPLOY_TARGET === 'ipfs' && existsSync('dist/world')) {
  const to = 'https://codeclif.github.io/Portfolio-website/world/';
  rmSync('dist/world', { recursive: true });
  mkdirSync('dist/world');
  writeFileSync('dist/world/index.html', `<!doctype html><meta charset="utf-8"><title>Clif Code</title><meta http-equiv="refresh" content="0;url=${to}"><p><a href="${to}">Open the world</a></p>`);
}
