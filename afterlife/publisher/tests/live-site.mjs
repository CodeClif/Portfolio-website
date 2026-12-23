import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire('/tmp/browser/')('playwright');
const site = process.env.SITE;
const dir = process.argv[2];
const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
  .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name))).sort();
const address = (file) => `${site}/${file.split('/').map(encodeURIComponent).join('/')}`.replace(/(^|\/)index\.html$/, '$1');

const wrong = [];
const queue = [...files];
await Promise.all(Array.from({ length: 2 }, async () => {
  for (let file; (file = queue.shift());) {
    let problem;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const response = await fetch(address(file), { signal: AbortSignal.timeout(60000) });
        const body = Buffer.from(await response.arrayBuffer());
        problem = !response.ok ? `status ${response.status}` : body.equals(fs.readFileSync(path.join(dir, file))) ? null : 'different content';
      } catch (error) { problem = error.message; }
      if (!problem) break;
      await new Promise((done) => setTimeout(done, 10000 * (attempt + 1)));
    }
    if (problem) wrong.push(`${file}: ${problem}`);
  }
}));
console.log(`${wrong.length ? 'FAIL' : 'PASS'} ${files.length - wrong.length} of ${files.length} files served and identical`);
wrong.forEach((line) => console.log(`  ${line}`));

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const pages = files.filter((file) => file.endsWith('.html'));
let bad = 0;
for (const file of pages) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message.split('\n')[0]));
  try {
    let response;
    // The gateway limits how fast one visitor may load pages; wait and try again rather than blame the page.
    for (let attempt = 0; attempt < 6; attempt += 1) {
      response = await page.goto(address(file), { waitUntil: 'load', timeout: 90000 });
      if (response.status() !== 429) break;
      await page.waitForTimeout(20000 * (attempt + 1));
      errors.length = 0;
    }
    await page.waitForTimeout(2500);
    const words = (await page.evaluate(() => document.body.innerText.length + document.querySelectorAll('canvas,img,svg').length));
    if (!response.ok() && response.status() !== 304) errors.push(`status ${response.status()}`);
    if (!words) errors.push('blank page');
  } catch (error) { errors.push(error.message.split('\n')[0]); }
  if (errors.length) { bad += 1; console.log(`  ${file}: ${[...new Set(errors)].join(' | ').slice(0, 300)}`); }
  await page.close();
}
await browser.close();
console.log(`${bad ? 'FAIL' : 'PASS'} ${pages.length - bad} of ${pages.length} pages opened without an error`);
process.exit(wrong.length || bad ? 1 : 0);
