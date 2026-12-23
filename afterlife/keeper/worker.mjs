// A second, independent sender for clifcode.eth's address record. Not deployed yet.
//
// Runs on a timer away from GitHub, holds no secret and cannot change where the address points:
// it only passes on a record that was already signed. The IPFS router checks the signature, so a
// tampered copy is turned down. Anyone can run one of these.
const NAME = 'k51qzi5uqu5dimnnsv1csg1hc9ivjmsxpd47fu5l86lbrmpp90k4ua67o48wt9';
const ROUTER = `https://delegated-ipfs.dev/routing/v1/ipns/${NAME}`;
const SAVED = 'https://raw.githubusercontent.com/CodeClif/portfolio-website/ipns-record/clifcode.ipns-record';
const TYPE = 'application/vnd.ipfs.ipns-record';
const MAX_BYTES = 10 * 1024;

async function read(url) {
  const response = await fetch(url, { headers: { Accept: TYPE }, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`status ${response.status}`);
  // For a name it does not know, the router answers 200 with a line of plain text.
  if (url === ROUTER && !response.headers.get('content-type')?.startsWith(TYPE)) throw new Error('holds no record');
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_BYTES) throw new Error('not a record');
  return bytes;
}

async function pass(bytes) {
  const response = await fetch(ROUTER, { method: 'PUT', headers: { 'Content-Type': TYPE }, body: bytes, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`router answered ${response.status}`);
}

export async function keep(env) {
  // Newest source first. The keeper's own copy is what still works if GitHub is gone too.
  const sources = [
    ['saved copy', () => read(SAVED)],
    ['router', () => read(ROUTER)],
    ['own copy', async () => {
      const bytes = await env.KEEPER.get('record', 'arrayBuffer');
      if (!bytes) throw new Error('empty');
      return bytes;
    }]
  ];
  const problems = [];
  for (const [label, load] of sources) {
    try {
      const bytes = await load();
      await pass(bytes);
      // Remembered only after the router accepted it, so a bad copy never replaces a good one.
      if (label !== 'own copy') await env.KEEPER.put('record', bytes);
      return label;
    } catch (error) {
      problems.push(`${label}: ${error?.message || error}`);
    }
  }
  throw new Error(`Could not keep the address alive. ${problems.join('; ')}`);
}

export default {
  async scheduled(_event, env) {
    console.log(`Sent the record using the ${await keep(env)}`);
  }
};
