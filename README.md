# Clif Code

Personal portfolio, research, notes and diary site.

## Stack

- Astro
- MDX for long-form writing
- Static output for GitHub Pages and IPFS/ENS (clifcode.eth)

## Publishing

Long-form posts live in `src/pages/posts/` as MDX. The homepage discovers them automatically from frontmatter.

A post frontmatter block looks like:

```yaml
title: Example title
description: Short description
date: 2026-09-23
type: Diary
topics:
  - Philosophy
listenMinutes: 5
```

## Development

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
```

## Deploying

Every push to `main` deploys two copies of the site:

- **GitHub Pages** (`.github/workflows/pages.yml`), fully automatic.
- **IPFS/ENS** (`.github/workflows/ipfs.yml`): builds with `DEPLOY_TARGET=ipfs`, pins the output to Pinata, then signs a new address record locally and sends it to the IPFS network through `delegated-ipfs.dev`, where gateways like eth.limo look it up. w3name gets a spare copy, but nothing depends on it.

`clifcode.eth`'s ENS content hash is set once to `ipns://<name>`, so new deploys don't need an ENS transaction. `.github/workflows/ipns-refresh.yml` sends the record out again daily, because the network forgets it after about 48 hours. In `afterlife/publisher`, `npm run status` shows who holds what (set `IPNS_NAME`). See `afterlife/RECOVERY.md` for what happens if the maker or a service disappears.

One-time IPNS setup:

1. In `afterlife/publisher`, `npm ci --ignore-scripts && npm run keygen` prints the public IPNS name and a secret key.
2. Add the key as the `W3NAME_KEY` Actions secret in the GitHub repo settings. Never commit it.
3. Put the new public name in `IPNS_NAME` in both workflows, and in `afterlife/keeper/worker.mjs`. For the very first publish only, add `ALLOW_FIRST: 'true'` to the "Point clifcode.eth at the new build" step, then run "Build and pin IPFS site" from the Actions tab.
4. In the ENS app, set `clifcode.eth`'s content hash to the `ENS_CONTENT=ipns://…` value from that run's log.

Without `W3NAME_KEY` the IPNS steps are skipped and the log prints an `ipfs://` content hash for a manual ENS update instead.
