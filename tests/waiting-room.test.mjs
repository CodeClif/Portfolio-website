import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextState } from '../src/scripts/waiting-room.mjs';

const initial = { phase: 'idle', mode: 'fast', attempt: 0 };
test('fast attempts send once and only their own result can settle', () => {
  const sending = nextState(initial, 'send');
  assert.equal(nextState(sending, 'send'), sending);
  assert.equal(nextState(sending, 'settle', 0), sending);
  const success = nextState(sending, 'settle', 1);
  assert.equal(success.phase, 'success');
  assert.equal(nextState(success, 'send'), success);
});
test('a mid-send drop cancels; retry cannot be settled by the first attempt', () => {
  const slow = nextState(initial, 'connection', 'slow');
  const first = nextState(slow, 'send');
  const failed = nextState(first, 'connection', 'offline');
  assert.equal(failed.phase, 'offline');
  assert.equal(nextState(failed, 'settle', 1), failed);
  const retry = nextState(nextState(failed, 'connection', 'fast'), 'send');
  assert.equal(retry.attempt, 2);
  assert.equal(nextState(retry, 'settle', 1), retry);
  const receipt = nextState(retry, 'settle', 2);
  assert.equal(receipt.phase, 'success');
  assert.deepEqual(nextState(receipt, 'reset'), { phase: 'idle', mode: 'fast', attempt: 2 });
});
test('an offline attempt never succeeds even when the next profile is changed', () => {
  const sending = nextState(nextState(initial, 'connection', 'offline'), 'send');
  assert.equal(nextState(nextState(sending, 'connection', 'slow'), 'settle', 1).phase, 'offline');
  assert.equal(nextState(initial, 'connection', 'invalid'), initial);
});
test('built page is linked, has its social image and a small static first view', async () => {
  const read = path => readFile(new URL(`../dist/${path}`, import.meta.url), 'utf8');
  const [index, page] = await Promise.all([read('experiments/index.html'), read('experiments/waiting-room/index.html')]);
  const base = process.env.DEPLOY_TARGET === 'ipfs' ? '/' : '/Portfolio-website/';
  assert.ok(index.includes(`href="${base}experiments/waiting-room/"`));
  assert.match(page, /og\/waiting-room\.png/);
  assert.match(page, /id="wr-fields" disabled/);
  assert.match(page, /id="wr-profiles" disabled/);
  assert.match(page, /ggds-button/);
  assert.ok(gzipSync(page).length < 24 * 1024, 'HTML and inline CSS exceeded 24 KiB gzip');
  const files = [...page.matchAll(/<script type="module" src="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(files.some(file=>file.includes('waiting-room')));
  const totalJs = await Promise.all(files.map(path => read(path.slice(base.length)))).then(scripts => scripts.reduce((n,s)=>n+gzipSync(s).length,0));
  assert.ok(totalJs < 10 * 1024, 'initial JavaScript exceeded 10 KiB gzip');
});
