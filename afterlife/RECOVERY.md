# If Clifcode goes quiet

For anyone who wants the site to keep working when its maker, or a service it uses, is gone.
Status: written on 23 December 2026 on a branch. The recovery steps have been tested against local
stand-ins, not against the live network.

## The chain

`clifcode.eth.limo` works only while every link holds:

1. **ENS name** `clifcode.eth`, which has to be renewed. Anyone can pay to renew it.
2. **eth.limo**, the gateway ordinary browsers use.
3. **The address record** for `k51qzi5uqu5dimnnsv1csg1hc9ivjmsxpd47fu5l86lbrmpp90k4ua67o48wt9`. The network forgets it about 48 hours after it was last sent out.
4. **The site files** on IPFS, held by Pinata.

A separate copy is on GitHub Pages and does not use this chain.

## Without the secret key you can

**Keep the address alive.** Until the date printed as `IPNS_VALID_UNTIL`:

```bash
npm install
IPNS_NAME=k51qzi5uqu5dimnnsv1csg1hc9ivjmsxpd47fu5l86lbrmpp90k4ua67o48wt9 node scripts/ipns.mjs announce
```

Do it at least every 48 hours, or run `afterlife/keeper` on a timer.

**Put the files back.** Download the newest `.car` file from the `site-archive` release and import it
into any IPFS node (`ipfs dag import file.car`). If the workflow log said `ARCHIVE_MATCHES=true`, the
site returns at the same address. If it said `false`, the files are all there but the address
record cannot point to them without the key.

## Only the key holder can

- point the address at a new version
- extend the date after which the record stops working

If the key is lost, the owner of `clifcode.eth` can still set a new content hash in ENS.

## Not solved

- Nobody other than Clif can change the ENS record or sign a new version.
- The router `delegated-ipfs.dev` is a single service. No second one is wired in yet.
- The saved record, the archive and the source are all on GitHub.
- The repo has no licence, so others have no clear permission to continue the work.
