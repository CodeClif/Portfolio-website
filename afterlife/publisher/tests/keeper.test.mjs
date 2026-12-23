import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { keep } from '../../keeper/worker.mjs';

const text = (value) => new TextDecoder().decode(value);
const bytes = (value) => new TextEncoder().encode(value).buffer;
const realFetch = globalThis.fetch;
let github, router, accepts, sent, memory, env;

beforeEach(() => {
  github = 'fresh'; router = 'fresh'; accepts = (body) => body !== 'forged'; sent = []; memory = null;
  env = { KEEPER: { get: async () => memory, put: async (_key, value) => { memory = value; } } };
  globalThis.fetch = async (url, options = {}) => {
    const place = String(url).includes('githubusercontent') ? github : router;
    if (options.method === 'PUT') {
      const body = text(options.body);
      if (!accepts(body)) return new Response('no', { status: 400 });
      sent.push(body);
      return new Response('{}');
    }
    if (place === null) return String(url).includes('githubusercontent') ? new Response('gone', { status: 404 }) : new Response('routing: not found');
    return new Response(place, { headers: { 'Content-Type': 'application/vnd.ipfs.ipns-record' } });
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

test('passes on the saved copy and remembers it', async () => {
  assert.equal(await keep(env), 'saved copy');
  assert.deepEqual(sent, ['fresh']);
  assert.equal(text(memory), 'fresh');
});
test('GitHub gone: uses what the router still holds', async () => {
  github = null;
  assert.equal(await keep(env), 'router');
});
test('GitHub gone and router forgot: its own copy brings the address back', async () => {
  github = router = null; memory = bytes('remembered');
  assert.equal(await keep(env), 'own copy');
  assert.deepEqual(sent, ['remembered']);
});
test('a forged copy is never remembered', async () => {
  github = 'forged'; memory = bytes('good');
  assert.equal(await keep(env), 'router');
  assert.equal(text(memory), 'fresh');
});
test('fails loudly when nothing works', async () => {
  accepts = () => false;
  await assert.rejects(keep(env), /Could not keep the address alive/);
});
