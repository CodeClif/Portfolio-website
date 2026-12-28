import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const hash = data => createHash('sha256').update(data).digest('hex');
export const MAX_READING_BYTES = 5 * 1024 * 1024;
export const readingRoute = p => /^(?:|projects\/(?:[^/]+\/)?|posts\/[^/]+\/|(?:experiments|research|diary|ai|systems|markets|philosophy|notes|fun|about|cv)\/)$/u.test(p);
export function offlineReading() {
  let config;
  return { name: 'clif-offline-reading', hooks: {
    'astro:config:done': ({config: resolved}) => { config = resolved; },
    'astro:build:done': async ({dir}) => {
      const root = fileURLToPath(dir);
      const base = config.base.replace(/\/?$/, '/');
      const entries = new Map();
      const add = async (key, file) => {
        if (entries.has(key)) return;
        const bytes = await readFile(join(root, file));
        entries.set(key, {path:key, bytes:bytes.length, sha256:hash(bytes)});
        if (/\.(?:html|js|css)$/.test(file)) {
          const source = bytes.toString('utf8');
          // Generated HTML uses base-qualified assets; emitted JS chunks use relative imports.
          const references = [...source.matchAll(/(?:["'`(])((?:[^"'`\s()<>]*\/_astro\/|\.\.?\/)[\w.-]+\.(?:js|css|woff2?|png|webp|jpe?g|svg|avif))(?:["'`)])/g)];
          for (const match of references) {
            const parsed = new URL(match[1], `https://reading.invalid${base}${key}`);
            if (parsed.origin !== 'https://reading.invalid' || !parsed.pathname.startsWith(base + '_astro/')) continue;
            const name = parsed.pathname.slice(base.length);
            await add(name, name);
          }
        }
      };
      const paths = [''];
      for (const folder of await readdir(root, {withFileTypes:true})) {
        if (!folder.isDirectory()) continue;
        const path = folder.name + '/';
        if (readingRoute(path)) paths.push(path);
        if (folder.name === 'posts' || folder.name === 'projects') {
          for (const sub of await readdir(join(root, path), {withFileTypes:true})) if (sub.isDirectory()) paths.push(path + sub.name + '/');
        }
      }
      for (const path of paths.sort()) await add(path, path + 'index.html');
      await add('notes-index.json','notes-index.json');
      await add('downloads/clifford-james-cv.pdf','downloads/clifford-james-cv.pdf');
      const files = [...entries.values()].sort((a,b) => a.path.localeCompare(b.path));
      const bytes = files.reduce((total, item) => total + item.bytes, 0);
      if (bytes > MAX_READING_BYTES) throw new Error(`Offline reading exceeds 5 MiB: ${bytes}`);
      const manifest = {base, version:hash(JSON.stringify(files)), bytes, pages:paths.length, files};
      await writeFile(join(root,'offline-reading.json'), JSON.stringify(manifest));
      console.log(`[offline] ${manifest.pages} pages, ${files.length} files, ${(bytes/1024/1024).toFixed(2)} MiB (uncompressed)`);
    },
  }};
}
