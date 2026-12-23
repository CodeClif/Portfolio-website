// Packs the built site into one portable .car file and prints its IPFS address.
//
//   node scripts/archive.mjs dist site.car [expected-cid]
//
// Uses the same settings Pinata documents (CIDv1, raw leaves, 256 KiB chunks, 174 links), so the
// file should carry exactly the address the site was published under. Whoever holds it can put the
// site back on IPFS at that same address, with no account, key or build tools of ours.
import fs from 'node:fs';
import path from 'node:path';
import { CarWriter } from '@ipld/car';
import { MemoryBlockstore } from 'blockstore-core';
import { importer } from 'ipfs-unixfs-importer';
import { fixedSize } from 'ipfs-unixfs-importer/chunker';
import { balanced } from 'ipfs-unixfs-importer/layout';

const [dir, output, expected] = process.argv.slice(2);
if (!dir || !output) {
  console.error('Usage: node scripts/archive.mjs <folder> <output.car> [expected-cid]');
  process.exit(1);
}

const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name))
  .sort();

const store = new MemoryBlockstore();
const blocks = new Map();
const recorder = {
  async put(cid, block, options) {
    const parts = block instanceof Uint8Array ? block : Buffer.concat(await Array.fromAsync(block));
    blocks.set(cid.toString(), { cid, bytes: parts });
    return store.put(cid, parts, options);
  },
  get: (...args) => store.get(...args),
  has: (...args) => store.has(...args)
};

const source = files.map((file) => ({
  path: path.relative(dir, file).split(path.sep).join('/'),
  content: fs.createReadStream(file)
}));

let root;
for await (const entry of importer(source, recorder, {
  cidVersion: 1,
  rawLeaves: true,
  wrapWithDirectory: true,
  chunker: fixedSize({ chunkSize: 262144 }),
  layout: balanced({ maxChildrenPerNode: 174 })
})) root = entry.cid;

const { writer, out } = CarWriter.create([root]);
const saved = new Promise((resolve, reject) => {
  const file = fs.createWriteStream(output);
  file.on('finish', resolve).on('error', reject);
  (async () => { for await (const chunk of out) file.write(chunk); file.end(); })().catch(reject);
});
// Fixed order, so the same site always gives the same file.
for (const [, block] of [...blocks].sort(([a], [b]) => (a < b ? -1 : 1))) await writer.put(block);
await writer.close();
await saved;

console.log(`ARCHIVE_CID=${root}`);
console.log(`ARCHIVE_FILES=${files.length}`);
console.log(`ARCHIVE_BYTES=${fs.statSync(output).size}`);
if (expected) {
  const same = root.toString() === expected;
  console.log(`ARCHIVE_MATCHES=${same}`);
  if (!same) console.log(`::warning::The archive holds the built files, but under address ${root}, not ${expected}`);
}
