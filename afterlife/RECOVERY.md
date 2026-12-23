# If Clifcode goes quiet

For anyone who wants the site to keep working when its maker, or a service it uses, is gone.
Tested on 23 December 2026 on the real IPFS network, using a throwaway name.

## The chain

`clifcode.eth.limo` works only while every link holds:

1. **ENS name** `clifcode.eth`, which has to be renewed. Anyone can pay to renew it.
2. **eth.limo**, the gateway ordinary browsers use.
3. **The address record** for `k51qzi5uqu5dimnnsv1csg1hc9ivjmsxpd47fu5l86lbrmpp90k4ua67o48wt9`. The network forgets it about 48 hours after it was last sent out.
4. **The site files** on IPFS, held by Pinata.

A separate copy is on GitHub Pages and does not use this chain.

## Without the secret key you can

**Keep the address alive.** This works until the date printed as `IPNS_VALID_UNTIL`:

```bash
cd afterlife/publisher && npm ci --ignore-scripts
IPNS_NAME=k51qzi5uqu5dimnnsv1csg1hc9ivjmsxpd47fu5l86lbrmpp90k4ua67o48wt9 node ipns.mjs announce
```

Do it at least every 48 hours.

**Put the files back.** Download the newest file in `recent/` on the
[site-archive branch](https://github.com/CodeClif/Portfolio-website/tree/site-archive), unpack it
with `gunzip`, and import it into any IPFS node (`ipfs dag import file.car`). The file name contains
the address it restores. `kept/` holds builds that are never removed. This was tested with the build that was live on 23 December 2026: the restored copy had
the same address and all 261 files.

## Only the key holder can

- point the address at a new version
- extend the date after which the record stops working

If the key is lost, the owner of `clifcode.eth` can still set a new content hash in ENS.

## How updates stay in order

Deploys and the daily refresh both go through `publisher/address.sh`: read the saved record, sign
the next one, save it on the `ipns-record` branch, then send it. If another run saved first, the save
is refused and the run starts again from the newer record. The two workflows also take turns.
This matters because the router keeps answering with the old record for a few minutes after an
update (241 seconds in our test). Never sign or send a new record any other way.

A deploy goes: build, save the built site, move the address, and only then delete old builds.

## The keeper (`keeper/`): written, not running

It would send the record out from outside GitHub, without the key. Its limits:

- It keeps the current version reachable. It cannot publish, repair or restore anything.
- It stops helping when the record expires (five years after the last signing).
- It uses the same router as everything else, so it does not help if that router closes.
- It does nothing for the site files. If Pinata drops them, the address leads nowhere.
- It needs a Cloudflare account that stays open.
- It has only been tested against stand-ins.

While it is off, the address depends on GitHub's daily job. GitHub switches that off after 60 days
without activity in the repo, and the address would fade about two days later.

## What this still depends on

| Dependency | If it goes |
| --- | --- |
| `delegated-ipfs.dev`, the only router we send through | New versions stop appearing, and the address fades within about 48 hours |
| Pinata, the only host we store files with | The site stops loading until someone imports an archive |
| eth.limo | Ordinary browsers cannot open the address |
| GitHub: source, saved record, archives, daily job | No updates or refreshes, and the public backups are lost |
| `clifcode.eth` renewal | Someone else can eventually register the name |
| The secret key, stored only as a GitHub secret unless Clif has a copy | No new versions without changing ENS |
| Clif | Nobody else can publish, and with no licence nobody clearly may continue the work |

On 23 December 2026 a search of the peer-to-peer network found no host offering the live files,
although eth.limo served them normally. That was one check. It suggests the files may be reachable
mainly through eth.limo's own route to Pinata, so it is worth looking into.
