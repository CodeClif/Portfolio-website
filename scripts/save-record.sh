#!/usr/bin/env bash
# Saves the signed address record on its own branch, ipns-record, so anyone can find it and pass it
# on without the key. Commits only when the record really changed. Safe to publish: the record is
# public already and holds no secret.
set -euo pipefail

record="$(realpath "$1")"
remote="$(git config --get remote.origin.url)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

git worktree prune
if git fetch --quiet --depth=1 origin ipns-record 2>/dev/null; then
  git worktree add --quiet --detach "$work/tree" FETCH_HEAD
else
  git worktree add --quiet --detach "$work/tree"
  git -C "$work/tree" checkout --quiet --orphan ipns-record-new
  git -C "$work/tree" rm -rfq . 
fi

cp "$record" "$work/tree/clifcode.ipns-record"
printf '%s\n' 'The signed address record for clifcode.eth. See afterlife/RECOVERY.md on the main branch.' > "$work/tree/README.md"
git -C "$work/tree" add clifcode.ipns-record README.md
if git -C "$work/tree" diff --cached --quiet; then
  echo "Saved record is already up to date"
else
  git -C "$work/tree" -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit --quiet -m 'Save signed address record'
  git -C "$work/tree" push --quiet "$remote" HEAD:refs/heads/ipns-record
  echo "Saved the signed record to the ipns-record branch"
fi
git worktree remove --force "$work/tree"
