// Keeps clifcode.eth's address pointing at the newest IPFS build.
//
// The ENS content hash is fixed at ipns://<name>. What that name points to is a small signed
// record. Making a new record needs the secret key. Passing an existing record on does not:
// anyone holding a copy can keep the address alive until the record's own expiry date.
//
// Signing and sending are separate steps. address.sh saves every new record between the two, which is
// what stops two runs from signing competing records.
//
//   node ipns.mjs keygen           create a new name and print its key
//   node ipns.mjs status           show what each place currently holds             (no key)
//   node ipns.mjs sign <cid>       write a record for a new build to RECORD_FILE    (key)
//   node ipns.mjs renew [--force]  bring RECORD_FILE up to date, re-signing it if it is getting
//                                  old or --force is given                          (key to re-sign)
//   node ipns.mjs announce         send the newest existing record out              (no key)
//   node ipns.mjs confirm          wait until the router serves RECORD_FILE's record (no key)
//
// Environment:
//   W3NAME_KEY    base64 secret key, only needed to sign
//   IPNS_NAME     public name, needed when there is no key
//   RECORD_FILE   local copy of the saved record: read as the "saved copy" and written by sign/renew.
//                 Without it the saved copy is read from the ipns-record branch over the web.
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

const RECORD_FILE = env('RECORD_FILE');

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
      // For a name it does not know, the router answers 200 with a line of plain text.
      if (!response.headers.get('content-type')?.startsWith(RECORD_TYPE)) return null;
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
      if (RECORD_FILE) return fs.readFile(RECORD_FILE).catch((error) => { if (error.code === 'ENOENT') return null; throw error; });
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

async function send(name, bytes, found) {
  const results = await Promise.all(places.filter((place) => place.write).map(async (place) => {
    // Spare copies only store what is new (w3name answers 400 to a record it already has). The router
    // must get it every time, because that is what keeps the network from forgetting it.
    const holds = found.find((entry) => entry.place === place)?.bytes;
    if (!place.required && holds && Buffer.compare(holds, bytes) === 0) return { place, ok: true };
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

function describe(name, bytes) {
  const record = unmarshalIPNSRecord(bytes);
  console.log(`IPNS_NAME=${name}`);
  console.log(`IPNS_VALUE=${record.value}`);
  console.log(`IPNS_SEQUENCE=${record.sequence}`);
  console.log(`IPNS_VALID_UNTIL=${record.validity}`);
  console.log(`ENS_CONTENT=ipns://${name}`);
}

async function look() {
  const who = identity();
  const found = await survey(who);
  report(found);
  return { who, found, best: newest(found) };
}

async function sign({ who, found, best }, value) {
  if (!RECORD_FILE) throw new Error('Set RECORD_FILE, so the new record can be saved before it is sent');
  if (!who.key) throw new Error('W3NAME_KEY is not set, so a new record cannot be signed');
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
  await fs.writeFile(RECORD_FILE, bytes);
  describe(who.name, bytes);
}

async function renew(force) {
  if (!RECORD_FILE) throw new Error('Set RECORD_FILE');
  const state = await look();
  const { who, best } = state;
  if (!best) throw new Error('No valid record could be read anywhere');
  const ageing = Date.parse(best.record.validity) - Date.now() < RESIGN_WITHIN;
  if (force || (ageing && who.key)) return sign(state);
  if (ageing) console.log(`::warning::This record expires in ${daysLeft(best.record)} days. After that only the key holder can revive the address.`);
  await fs.writeFile(RECORD_FILE, best.bytes);
  describe(who.name, best.bytes);
}

async function announce() {
  const { who, found, best } = await look();
  if (!best) throw new Error('No valid record could be read anywhere');
  await send(who.name, best.bytes, found);
  describe(who.name, best.bytes);
}

async function confirm() {
  const who = identity();
  const wanted = unmarshalIPNSRecord(await fs.readFile(RECORD_FILE));
  const started = Date.now();
  const limit = Number(env('CONFIRM_MS', '600000'));
  let held;
  do {
    try {
      const bytes = await places[0].read(who.name);
      if (bytes) {
        await validate(who.publicKey, bytes);
        held = unmarshalIPNSRecord(bytes);
        if (held.sequence >= wanted.sequence) {
          console.log(`Router serves #${held.sequence} -> ${held.value} after ${Math.round((Date.now() - started) / 1000)} s`);
          return;
        }
      }
    } catch (error) {
      console.log(`Router read failed: ${error?.message || error}`);
    }
    await new Promise((done) => setTimeout(done, Math.min(15000, limit / 4)));
  } while (Date.now() - started < limit);
  throw new Error(`The router still serves ${held ? `#${held.sequence}` : 'nothing'}, not #${wanted.sequence}`);
}

async function keygen() {
  const key = await generateKeyPair('Ed25519');
  console.log(`IPNS name (public, goes in ENS as ipns://<name>):\n  ${nameOf(key.publicKey)}\n`);
  console.log(`W3NAME_KEY (secret, add as a GitHub Actions secret, never commit it):\n  ${Buffer.from(key.raw).toString('base64')}`);
}

const [command, argument] = process.argv.slice(2);
const commands = {
  keygen,
  status: look,
  sign: async () => {
    if (!argument) throw new Error('Usage: node ipns.mjs sign <cid>');
    CID.parse(argument);
    await sign(await look(), `/ipfs/${argument}`);
  },
  renew: () => renew(argument === '--force'),
  announce,
  confirm
};

if (!commands[command]) {
  console.error('Usage: node ipns.mjs <keygen|status|sign <cid>|renew [--force]|announce|confirm>');
  process.exit(1);
}

commands[command]().catch((error) => {
  console.error(error?.message || error);
  process.exit(1);
});
