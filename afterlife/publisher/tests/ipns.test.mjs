// Mortality tests for the site's address: kill one service at a time and see whether
// the publisher can still keep, move or recover the name. Everything runs on local fakes.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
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

const script = fileURLToPath(new URL('../address.sh', import.meta.url));
const YEAR = 365 * 24 * 60 * 60 * 1000;
const OLD = 'bafybeie66vzqm2l4gunnra3uhpq24jgkx5mspqkpt6nrewtzabn2b4shai';
const NEW = 'bafkreiem4twkqzsq2aj4shbycd4yvoj2cx72vezicletlhi7dijjciqpui';

const history = [];
const readable = (bytes) => { try { return unmarshalIPNSRecord(bytes); } catch { return null; } };
let key, name, server, base, folder, world, repo;

const git = (...args) => execFileSync('git', args, { encoding: 'buffer', stdio: ['ignore', 'pipe', 'ignore'] });
// What the ipns-record branch holds right now.
const saved = () => {
  try {
    return git('-C', repo, 'show', 'ipns-record:clifcode.ipns-record');
  } catch {
    return null;
  }
};
const saves = () => Number(git('-C', repo, 'rev-list', '--count', 'ipns-record').toString());
function save(record) {
  const tree = path.join(folder, `seed-${Math.random()}`);
  git('init', '-q', tree);
  writeFileSync(path.join(tree, 'clifcode.ipns-record'), record);
  git('-C', tree, 'add', '.');
  git('-C', tree, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'seed');
  git('-C', tree, 'push', '-qf', repo, 'HEAD:refs/heads/ipns-record');
}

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
    if (spot.slow) await new Promise((done) => setTimeout(done, spot.slow));
    if (spot.dead) return response.writeHead(503).end('gone');
    if (request.method === 'GET') {
      const shown = spot.stale ?? spot.record;
      if (!shown && place === 'router') return response.writeHead(200, { 'Content-Type': 'text/plain' }).end('routing: not found'); // as the real one does
      if (!shown) return response.writeHead(404).end('{}');
      if (place === 'router') response.setHeader('Content-Type', 'application/vnd.ipfs.ipns-record');
      return response.end(place === 'w3name' ? JSON.stringify({ record: shown.toString('base64') }) : shown);
    }
    if (spot.refuses) return response.writeHead(400).end('no');
    spot.writes += 1;
    const incoming = place === 'w3name' ? Buffer.from(body.toString(), 'base64') : body;
    history.push([place, incoming]);
    // Like the real network, keep whichever record is newer.
    if (!spot.record || !readable(spot.record) || unmarshalIPNSRecord(incoming).sequence >= unmarshalIPNSRecord(spot.record).sequence) spot.record = incoming;
    if (spot.picky && spot.writes === 1) return response.writeHead(400).end('unchanged');
    return response.end('{}');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(async () => {
  const record = await make(5n);
  world = { router: { record, writes: 0 }, w3name: { record, writes: 0 } };
  history.length = 0;
  repo = path.join(folder, `${Math.random()}.git`);
  git('init', '-q', '--bare', repo);
  save(record);
});

async function run(args, { withKey = true, env = {} } = {}) {
  return new Promise((done) => execFile('bash', [script, ...args], {
    env: {
      PATH: process.env.PATH, HOME: folder, IPNS_NAME: name, IPNS_TIMEOUT_MS: '3000', RECORD_REMOTE: repo,
      ROUTING_API: `${base}/router`, W3NAME_API: `${base}/w3name`,
      ...(withKey ? { W3NAME_KEY: Buffer.from(key.raw).toString('base64') } : {}), ...env
    }
  }, (error, stdout, stderr) => done({ ok: !error, out: stdout + stderr })));
}

const held = (place) => unmarshalIPNSRecord(world[place].record);
const kill = () => { world.router.dead = world.w3name.dead = true; };

// Every record that ever left the building must be the only one with its number.
function assertNoRivals() {
  const seen = new Map();
  for (const [, bytes] of history) {
    const { sequence } = unmarshalIPNSRecord(bytes);
    assert.ok(!seen.has(sequence) || seen.get(sequence).equals(bytes), `two different records were sent as #${sequence}`);
    seen.set(sequence, bytes);
  }
}

test('a deploy moves the address, and saves exactly the record it sends', async () => {
  const { ok, out } = await run(['deploy', NEW]);
  assert.ok(ok, out);
  assert.equal(held('router').value, `/ipfs/${NEW}`);
  assert.equal(held('router').sequence, 6n);
  assert.ok(Date.parse(held('router').validity) - Date.now() > 4.9 * YEAR);
  await validate(key.publicKey, saved());
  assert.deepEqual(saved(), world.router.record);
});

test('a refresh passes on a healthy record unchanged and saves nothing new', async () => {
  const before = world.router.record;
  const { ok, out } = await run(['refresh'], { withKey: false });
  assert.ok(ok, out);
  assert.deepEqual(world.router.record, before);
  const count = saves();
  assert.ok((await run(['refresh'])).ok);
  assert.equal(saves(), count);
});

test('deploy and refresh at the same moment: the new build wins and numbers never clash', async () => {
  // Both read #5. The refresh must re-sign (old record), and is held until the deploy has saved.
  world.router.record = world.w3name.record = await make(5n, { life: 0.5 * YEAR });
  save(world.router.record);
  const slow = run(['refresh'], { env: { PAUSE_BEFORE_SAVE: '3' } });
  await new Promise((done) => setTimeout(done, 1200));
  const deploy = await run(['deploy', NEW]);
  const refresh = await slow;
  assert.ok(deploy.ok, deploy.out);
  assert.ok(refresh.ok, refresh.out);
  assert.match(refresh.out, /Another run saved a newer record first/);
  assert.equal(held('router').value, `/ipfs/${NEW}`);
  assertNoRivals();
});

test('the deploy is the one overtaken: it still ends up on top', async () => {
  world.router.record = world.w3name.record = await make(5n, { life: 0.5 * YEAR });
  save(world.router.record);
  const slow = run(['deploy', NEW], { env: { PAUSE_BEFORE_SAVE: '3' } });
  await new Promise((done) => setTimeout(done, 1200));
  assert.ok((await run(['refresh'])).ok);
  const deploy = await slow;
  assert.ok(deploy.ok, deploy.out);
  assert.equal(held('router').value, `/ipfs/${NEW}`);
  assert.equal(held('router').sequence, 7n);
  assertNoRivals();
});

test('services answering with an old record cannot drag the address back', async () => {
  const old = world.router.record;
  assert.ok((await run(['deploy', NEW])).ok);
  world.router.stale = world.w3name.stale = old; // caches lag behind for minutes
  assert.ok((await run(['refresh'])).ok);
  assert.equal(held('router').value, `/ipfs/${NEW}`);
  assertNoRivals();
});

test('a record that cannot be saved is never sent', async () => {
  await fs.writeFile(path.join(repo, 'hooks', 'pre-receive'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const { ok, out } = await run(['deploy', NEW]);
  assert.ok(!ok);
  assert.match(out, /was not sent/);
  assert.equal(history.length, 0);
});

test('stopped after saving but before sending: the next refresh finishes the job', async () => {
  world.router.refuses = true;
  assert.ok(!(await run(['deploy', NEW])).ok);
  world.router.refuses = false;
  assert.ok((await run(['refresh'], { withKey: false })).ok);
  assert.equal(held('router').value, `/ipfs/${NEW}`);
});

test('w3name is dead: deploying and refreshing still work', async () => {
  world.w3name.dead = true;
  assert.ok((await run(['deploy', NEW])).ok);
  assert.ok((await run(['refresh'])).ok);
  assert.equal(held('router').value, `/ipfs/${NEW}`);
});

test('without the key the address can be kept alive but not moved', async () => {
  world.router.record = null;
  world.w3name.dead = true;
  assert.ok((await run(['refresh'], { withKey: false })).ok);
  assert.equal(held('router').sequence, 5n);
  const { ok, out } = await run(['deploy', NEW], { withKey: false });
  assert.ok(!ok);
  assert.match(out, /cannot be signed/);
});

test('forged, damaged and expired records are ignored', async () => {
  world.router.record = await make(99n, { cid: NEW, signer: await generateKeyPair('Ed25519') });
  world.w3name.record = Buffer.from('not a record');
  await run(['refresh'], { withKey: false });
  assert.equal(unmarshalIPNSRecord(saved()).sequence, 5n);
  assert.ok(history.every(([, bytes]) => unmarshalIPNSRecord(bytes).sequence === 5n));
  world.router.record = world.w3name.record = await make(5n, { life: -1000 });
  save(world.router.record);
  assert.ok(!(await run(['refresh'], { withKey: false })).ok);
});

test('nothing can be read: refuse to restart the numbering', async () => {
  kill();
  git('-C', repo, 'update-ref', '-d', 'refs/heads/ipns-record');
  assert.match((await run(['deploy', NEW])).out, /refusing to restart/);
  assert.match((await run(['deploy', NEW], { env: { ALLOW_FIRST: 'true' } })).out, /could not be read/);
});

test('first run ever: nothing saved yet, so the live record is adopted', async () => {
  git('-C', repo, 'update-ref', '-d', 'refs/heads/ipns-record');
  const { ok, out } = await run(['deploy', NEW]);
  assert.ok(ok, out);
  assert.equal(held('router').sequence, 6n);
  assert.deepEqual(saved(), world.router.record);
});

test('a brand-new name starts at zero only when asked', async () => {
  git('-C', repo, 'update-ref', '-d', 'refs/heads/ipns-record');
  world.router.record = world.w3name.record = null;
  assert.ok(!(await run(['deploy', NEW])).ok);
  const { ok, out } = await run(['deploy', NEW], { env: { ALLOW_FIRST: 'true' } });
  assert.ok(ok, out);
  assert.equal(held('router').sequence, 0n);
});

test('the saved record cannot be looked up: stop rather than guess', async () => {
  assert.ok(!(await run(['deploy', NEW], { env: { RECORD_REMOTE: path.join(folder, 'missing.git') } })).ok);
  assert.equal(history.length, 0);
});

test('the router turns down an unchanged record: a fresh one is signed', async () => {
  world.router.picky = true;
  const { ok, out } = await run(['refresh']);
  assert.ok(ok, out);
  assert.equal(held('router').sequence, 6n);
  assertNoRivals();
});

test('a key for a different name is refused', async () => {
  const other = await generateKeyPair('Ed25519');
  const { ok, out } = await run(['deploy', NEW], { env: { W3NAME_KEY: Buffer.from(other.raw).toString('base64') } });
  assert.ok(!ok);
  assert.match(out, /not to IPNS_NAME/);
});
