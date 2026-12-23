// Keeps clifcode.eth's address pointing at the newest IPFS build.
//
// The ENS content hash is fixed at ipns://<name>. What that name points to is a small signed
// record. Making a new record needs the secret key. Passing an existing record on does not:
// anyone holding a copy can keep the address alive until the record's own expiry date.
//
//   node scripts/ipns.mjs keygen          create a new name and print its key
//   node scripts/ipns.mjs publish <cid>   sign a record for a new build and send it out   (key)
//   node scripts/ipns.mjs announce        send the newest existing record out again        (no key)
//   node scripts/ipns.mjs refresh         announce, and re-sign only if that is not enough (key optional)
//   node scripts/ipns.mjs status          show what each place currently holds            (no key)
//
// Environment:
//   W3NAME_KEY    base64 secret key, only needed to sign
//   IPNS_NAME     public name, needed by announce/refresh/status when there is no key
//   RECORD_FILE   where to save the signed record after a successful run
//   ALLOW_FIRST   "true" to sign record 0 when nobody has any record for this name
import fs from 'node:fs/promises';
import { generateKeyPair, privateKeyFromProtobuf, privateKeyFromRaw, publicKeyFromMultihash } from '@libp2p/crypto/keys';
import { createIPNSRecord, marshalIPNSRecord, unmarshalIPNSRecord } from 'ipns';
import { ipnsSelector } from 'ipns/selector';
import { validate } from 'ipns/validator';
import { base36 } from 'multiformats/bases/base36';
import { CID } from 'multiformats/cid';

const env = (key, fallback) => process.env[key]?.trim() || fallback;

// The router is the place that matters: gateways like eth.limo find records through the IPFS
// network behind it. The others hold spare copies we can read back if the router forgets.
const ROUTING_API = env('ROUTING_API', 'https://delegated-ipfs.dev/routing/v1/ipns');
const W3NAME_API = env('W3NAME_API', 'https://name.web3.storage');
const RECORD_URL = env('RECORD_URL', 'https://raw.githubusercontent.com/CodeClif/portfolio-website/ipns-record/clifcode.ipns-record');

const DAY = 24 * 60 * 60 * 1000;
const VALID_FOR = 5 * 365 * DAY; // how long others can keep the address alive without the key
const RESIGN_WITHIN = 365 * DAY; // re-sign once less than this is left
const TTL_NS = 5n * 60n * 1_000_000_000n;
const TIMEOUT = Number(env('IPNS_TIMEOUT_MS', '20000'));
const RECORD_TYPE = 'application/vnd.ipfs.ipns-record';

const request = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT) });

const places = [
  {
    label: 'IPFS router',
    required: true,
    async read(name) {
      const response = await request(`${ROUTING_API}/${name}`, { headers: { Accept: RECORD_TYPE }, cache: 'no-store' });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`status ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    },
    async write(name, bytes) {
      const response = await request(`${ROUTING_API}/${name}`, { method: 'PUT', headers: { 'Content-Type': RECORD_TYPE }, body: bytes });
      if (!response.ok) throw new Error(`status ${response.status}`);
    }
  },
  {
    label: 'w3name',
    async read(name) {
      const response = await request(`${W3NAME_API}/name/${name}`);
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`status ${response.status}`);
      return Buffer.from((await response.json()).record, 'base64');
    },
    async write(name, bytes) {
      const response = await request(`${W3NAME_API}/name/${name}`, { method: 'POST', body: bytes.toString('base64') });
      if (!response.ok) throw new Error(`status ${response.status}`);
    }
  },
  {
    label: 'saved copy',
    async read() {
      const response = await request(RECORD_URL, { cache: 'no-store' });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`status ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    }
  }
];

const nameOf = (publicKey) => publicKey.toCID().toString(base36);

function loadKey() {
  const encoded = env('W3NAME_KEY');
  if (!encoded) return null;
  const bytes = Buffer.from(encoded, 'base64');
  try {
    return privateKeyFromRaw(bytes);
  } catch {
    return privateKeyFromProtobuf(bytes);
  }
}

function identity() {
  const key = loadKey();
  const stated = env('IPNS_NAME');
  if (!key && !stated) throw new Error('Set IPNS_NAME (public) or W3NAME_KEY (secret)');
  const publicKey = key ? key.publicKey : publicKeyFromMultihash(CID.parse(stated, base36).multihash);
  const name = nameOf(publicKey);
  if (stated && stated !== name) throw new Error(`W3NAME_KEY belongs to ${name}, not to IPNS_NAME ${stated}`);
  return { key, publicKey, name };
}

const daysLeft = (record) => Math.floor((Date.parse(record.validity) - Date.now()) / DAY);

// Read every place at once. A place that is down, empty or lying is reported, never fatal.
async function survey({ name, publicKey }) {
  return Promise.all(places.map(async (place) => {
    try {
      const bytes = await place.read(name);
      if (!bytes) return { place, note: 'holds no record' };
      await validate(publicKey, bytes);
      return { place, bytes, record: unmarshalIPNSRecord(bytes) };
    } catch (error) {
      return { place, failed: true, note: error?.message || String(error) };
    }
  }));
}

function newest(found) {
  const good = found.filter((entry) => entry.bytes);
  if (!good.length) return null;
  return good[ipnsSelector(new Uint8Array(), good.map((entry) => entry.bytes))];
}

function report(found) {
  for (const { place, record, note } of found) {
    console.log(`${place.label}: ${record ? `#${record.sequence} -> ${record.value}, ${daysLeft(record)} days left` : note}`);
  }
}

async function send(name, bytes) {
  const results = await Promise.all(places.filter((place) => place.write).map(async (place) => {
    try {
      await place.write(name, bytes);
      console.log(`Sent to ${place.label}`);
      return { place, ok: true };
    } catch (error) {
      console.log(`::warning::Could not send to ${place.label}: ${error?.message || error}`);
      return { place, ok: false };
    }
  }));
  if (results.some(({ place, ok }) => place.required && !ok)) {
    throw new Error('The IPFS router did not accept the record, so gateways may stop finding the site within 48 hours');
  }
}

async function finish(name, bytes) {
  const record = unmarshalIPNSRecord(bytes);
  if (env('RECORD_FILE')) await fs.writeFile(env('RECORD_FILE'), bytes);
  console.log(`IPNS_NAME=${name}`);
  console.log(`IPNS_VALUE=${record.value}`);
  console.log(`IPNS_SEQUENCE=${record.sequence}`);
  console.log(`IPNS_VALID_UNTIL=${record.validity}`);
  console.log(`ENS_CONTENT=ipns://${name}`);
}

async function sign(who, found, value) {
  if (!who.key) throw new Error('W3NAME_KEY is not set, so a new record cannot be signed');
  const best = newest(found);
  if (!best) {
    // Starting again from 0 would lose to any newer record still out there, so never guess.
    if (env('ALLOW_FIRST') !== 'true') throw new Error('No existing record could be read anywhere; refusing to restart the sequence');
    if (found.some((entry) => entry.failed)) throw new Error('A place could not be read, so this may not be a new name');
    if (!value) throw new Error(`${who.name} has never been published`);
  }
  const sequence = best ? best.record.sequence + 1n : 0n;
  const record = await createIPNSRecord(who.key, value ?? best.record.value, sequence, VALID_FOR, { ttlNs: TTL_NS, v1Compatible: false });
  const bytes = Buffer.from(marshalIPNSRecord(record));
  await validate(who.publicKey, bytes);
  // Save before sending: a signed record is useful to a keeper even if every service is down now.
  if (env('RECORD_FILE')) await fs.writeFile(env('RECORD_FILE'), bytes);
  await send(who.name, bytes);
  await finish(who.name, bytes);
}

async function publish(cid) {
  if (!cid) throw new Error('Usage: node scripts/ipns.mjs publish <cid>');
  CID.parse(cid);
  const who = identity();
  const found = await survey(who);
  report(found);
  await sign(who, found, `/ipfs/${cid}`);
}

async function announce(who, found) {
  const best = newest(found);
  if (!best) throw new Error('No valid record could be read anywhere');
  await send(who.name, best.bytes);
  await finish(who.name, best.bytes);
  if (Date.parse(best.record.validity) - Date.now() < RESIGN_WITHIN) {
    console.log(`::warning::This record expires in ${daysLeft(best.record)} days. After that only the key holder can revive the address.`);
  }
}

async function refresh() {
  const who = identity();
  const found = await survey(who);
  report(found);
  const best = newest(found);
  const ageing = best && Date.parse(best.record.validity) - Date.now() < RESIGN_WITHIN;
  if (who.key && ageing) return sign(who, found);
  try {
    await announce(who, found);
  } catch (error) {
    if (!who.key || !best) throw error;
    console.log(`::warning::Passing on the old record failed (${error.message}); signing a new one`);
    await sign(who, found);
  }
}

async function keygen() {
  const key = await generateKeyPair('Ed25519');
  console.log(`IPNS name (public, goes in ENS as ipns://<name>):\n  ${nameOf(key.publicKey)}\n`);
  console.log(`W3NAME_KEY (secret, add as a GitHub Actions secret, never commit it):\n  ${Buffer.from(key.raw).toString('base64')}`);
}

const [command, cid] = process.argv.slice(2);
const commands = {
  keygen,
  publish: () => publish(cid),
  refresh,
  announce: async () => {
    const who = identity();
    const found = await survey(who);
    report(found);
    await announce(who, found);
  },
  status: async () => report(await survey(identity()))
};

if (!commands[command]) {
  console.error('Usage: node scripts/ipns.mjs <keygen|publish <cid>|announce|refresh|status>');
  process.exit(1);
}

commands[command]().catch((error) => {
  console.error(error?.message || error);
  process.exit(1);
});
