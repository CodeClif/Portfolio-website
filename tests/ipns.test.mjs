// Mortality tests for the site's address: kill one service at a time and see whether
// scripts/ipns.mjs can still keep, move or recover the name. Everything runs on local fakes.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { createIPNSRecord, marshalIPNSRecord, unmarshalIPNSRecord } from 'ipns';
import { validate } from 'ipns/validator';
import { base36 } from 'multiformats/bases/base36';

const script = fileURLToPath(new URL('../scripts/ipns.mjs', import.meta.url));
const YEAR = 365 * 24 * 60 * 60 * 1000;
const OLD = 'bafybeie66vzqm2l4gunnra3uhpq24jgkx5mspqkpt6nrewtzabn2b4shai';
const NEW = 'bafkreiem4twkqzsq2aj4shbycd4yvoj2cx72vezicletlhi7dijjciqpui';

let key, name, server, base, folder, world;

const make = async (sequence, { cid = OLD, life = 5 * YEAR, signer = key } = {}) =>
  Buffer.from(marshalIPNSRecord(await createIPNSRecord(signer, `/ipfs/${cid}`, sequence, life, { v1Compatible: false })));

before(async () => {
  key = await generateKeyPair('Ed25519');
  name = key.publicKey.toCID().toString(base36);
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'ipns-'));
  server = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const place = request.url.split('/')[1];
    const spot = world[place];
    if (spot.dead) return response.writeHead(503).end('gone');
    if (request.method === 'GET') {
      if (!spot.record) return response.writeHead(404).end('{}');
      return response.end(place === 'w3name' ? JSON.stringify({ record: spot.record.toString('base64') }) : spot.record);
    }
    if (spot.refuses) return response.writeHead(400).end('no');
    spot.writes += 1;
    spot.record = place === 'w3name' ? Buffer.from(body.toString(), 'base64') : body;
    if (spot.picky && spot.writes === 1) return response.writeHead(400).end('unchanged');
    return response.end('{}');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(async () => {
  const record = await make(5n);
  world = { router: { record, writes: 0 }, w3name: { record, writes: 0 }, saved: { record, writes: 0 } };
});

async function run(args, { withKey = true, env = {} } = {}) {
  const file = path.join(folder, `${Math.random()}.record`);
  const result = await new Promise((done) => execFile(process.execPath, [script, ...args], {
    env: {
      PATH: process.env.PATH, IPNS_NAME: name, RECORD_FILE: file, IPNS_TIMEOUT_MS: '3000',
      ROUTING_API: `${base}/router`, W3NAME_API: `${base}/w3name`, RECORD_URL: `${base}/saved`,
      ...(withKey ? { W3NAME_KEY: Buffer.from(key.raw).toString('base64') } : {}), ...env
    }
  }, (error, stdout, stderr) => done({ ok: !error, out: stdout + stderr })));
  const saved = await fs.readFile(file).catch(() => null);
  return { ...result, saved };
}

const held = (place) => unmarshalIPNSRecord(world[place].record);

test('a new build moves the address and is signed for about five years', async () => {
  const { ok, saved } = await run(['publish', NEW]);
  assert.ok(ok);
  assert.equal(held('router').value, `/ipfs/${NEW}`);
  assert.equal(held('router').sequence, 6n);
  assert.ok(Date.parse(held('router').validity) - Date.now() > 4.9 * YEAR);
  await validate(key.publicKey, saved);
  assert.deepEqual(saved, world.router.record);
});

test('w3name is dead: publishing and refreshing still work', async () => {
  world.w3name.dead = true;
  assert.ok((await run(['publish', NEW])).ok);
  assert.equal(held('router').value, `/ipfs/${NEW}`);
  assert.ok((await run(['refresh'])).ok);
});

test('the secret key is gone: the address can still be kept alive, but not moved', async () => {
  const before = world.router.record;
  assert.ok((await run(['announce'], { withKey: false })).ok);
  assert.deepEqual(world.router.record, before);
  assert.equal(world.router.writes, 1);
  const { ok, out } = await run(['publish', NEW], { withKey: false });
  assert.ok(!ok);
  assert.match(out, /cannot be signed/);
});

test('the router forgot the record: the saved copy alone brings it back without the key', async () => {
  world.router.record = null;
  world.w3name.dead = true;
  assert.ok((await run(['announce'], { withKey: false })).ok);
  assert.equal(held('router').sequence, 5n);
});

test('the router is dead: the run fails loudly but the signed record is saved', async () => {
  world.router.dead = true;
  const { ok, out, saved } = await run(['publish', NEW]);
  assert.ok(!ok);
  assert.match(out, /router did not accept/);
  assert.equal(unmarshalIPNSRecord(saved).sequence, 6n);
});

test('a stale copy never wins over a newer one', async () => {
  world.router.record = await make(3n);
  world.saved.record = await make(9n, { cid: NEW });
  assert.ok((await run(['announce'], { withKey: false })).ok);
  assert.equal(held('router').sequence, 9n);
});

test('forged, damaged and expired records are ignored', async () => {
  world.router.record = await make(99n, { cid: NEW, signer: await generateKeyPair('Ed25519') });
  world.w3name.record = Buffer.from('not a record');
  assert.ok((await run(['announce'], { withKey: false })).ok);
  assert.equal(held('router').sequence, 5n);
  world.router.record = world.w3name.record = world.saved.record = await make(5n, { life: -1000 });
  assert.ok(!(await run(['announce'], { withKey: false })).ok);
});

test('nothing can be read: refuse to restart the sequence', async () => {
  world.router.dead = world.w3name.dead = world.saved.dead = true;
  assert.match((await run(['publish', NEW])).out, /refusing to restart/);
  assert.match((await run(['publish', NEW], { env: { ALLOW_FIRST: 'true' } })).out, /could not be read/);
});

test('a brand-new name starts at zero only when asked', async () => {
  world.router.record = world.w3name.record = world.saved.record = null;
  assert.ok(!(await run(['publish', NEW])).ok);
  assert.ok((await run(['publish', NEW], { env: { ALLOW_FIRST: 'true' } })).ok);
  assert.equal(held('router').sequence, 0n);
});

test('refresh leaves a healthy record alone and re-signs an ageing one', async () => {
  assert.ok((await run(['refresh'])).ok);
  assert.equal(held('router').sequence, 5n);
  world.router.record = world.w3name.record = world.saved.record = await make(5n, { life: 0.5 * YEAR });
  assert.ok((await run(['refresh'])).ok);
  assert.equal(held('router').sequence, 6n);
  assert.equal(held('router').value, `/ipfs/${OLD}`);
});

test('refresh signs a new record if the router rejects an unchanged one', async () => {
  world.router.picky = true;
  assert.ok((await run(['refresh'])).ok);
  assert.equal(held('router').sequence, 6n);
});

test('a key for a different name is refused', async () => {
  const other = await generateKeyPair('Ed25519');
  const { ok, out } = await run(['publish', NEW], { env: { W3NAME_KEY: Buffer.from(other.raw).toString('base64') } });
  assert.ok(!ok);
  assert.match(out, /not to IPNS_NAME/);
});
