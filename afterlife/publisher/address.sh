#!/usr/bin/env bash
# The only way clifcode.eth's address record is changed or sent out.
#
#   bash address.sh deploy <cid>   point the address at a new build
#   bash address.sh refresh        send the current record out again, renewing it only if needed
#
# Two runs could otherwise sign different records with the same number, and an old build might win.
# So the order is always: read the saved record, sign the next one, SAVE it, and only then send it.
# Saving is a git push to the ipns-record branch that is refused if anyone else saved in between;
# this run then starts again from the newer record. The workflows also take turns, but this holds
# even when they do not.
#
# Environment: IPNS_NAME, W3NAME_KEY (to sign), PUSH_TOKEN (GitHub token used only for the push).
set -euo pipefail

mode="${1:?deploy or refresh}"
cid="${2:-}"
[ "$mode" = refresh ] || { [ "$mode" = deploy ] && [ -n "$cid" ]; } || { echo "Usage: address.sh deploy <cid> | refresh" >&2; exit 1; }

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
remote="${RECORD_REMOTE:-$(git -C "$here" config --get remote.origin.url)}"
branch=ipns-record
key="${W3NAME_KEY:-}"
token="${PUSH_TOKEN:-}"
unset W3NAME_KEY PUSH_TOKEN
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export RECORD_FILE="$work/tree/clifcode.ipns-record"

as_owner() { W3NAME_KEY="$key" node "$here/ipns.mjs" "$@"; }
as_anyone() { node "$here/ipns.mjs" "$@"; }

open_saved() {
  rm -rf "$work/tree"
  git init --quiet "$work/tree"
  git -C "$work/tree" remote add origin "$remote"
  # An empty answer means there is no saved record yet. A failed lookup must stop the run instead.
  base="$(git -C "$work/tree" ls-remote origin "refs/heads/$branch" | cut -f1)"
  if [ -n "$base" ]; then
    git -C "$work/tree" fetch --quiet --depth=1 origin "refs/heads/$branch"
    base="$(git -C "$work/tree" rev-parse FETCH_HEAD)"
    git -C "$work/tree" checkout --quiet --detach "$base"
  fi
}

# 0: saved, or nothing to save. 3: somebody else saved first.
save() {
  echo 'The signed address record for clifcode.eth. See afterlife/RECOVERY.md on the main branch.' > "$work/tree/README.md"
  git -C "$work/tree" add clifcode.ipns-record README.md
  if git -C "$work/tree" diff --cached --quiet 2>/dev/null && [ -n "$base" ]; then
    echo "The saved record is already up to date"
    return 0
  fi
  git -C "$work/tree" -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit --quiet -m "Save signed address record" || exit 1
  local auth=()
  [ -z "$token" ] || auth=(-c "http.extraheader=AUTHORIZATION: basic $(printf 'x-access-token:%s' "$token" | base64 -w0)")
  # The lease is the guard: refuse unless the branch is exactly where this run read it.
  if git -C "$work/tree" "${auth[@]}" push --quiet --force-with-lease="refs/heads/$branch:$base" origin "HEAD:refs/heads/$branch"; then
    base="$(git -C "$work/tree" rev-parse HEAD)"
    echo "Saved the record to the $branch branch"
    return 0
  fi
  local now
  now="$(git -C "$work/tree" ls-remote origin "refs/heads/$branch" | cut -f1)"
  if [ "$now" != "$base" ]; then return 3; fi
  echo "Could not save the record, so it was not sent" >&2
  exit 1
}

# Change the record and save it, starting over if another run got there first.
change() {
  local attempt status
  for attempt in 1 2 3 4 5; do
    open_saved
    as_owner "$@"
    [ -z "${PAUSE_BEFORE_SAVE:-}" ] || sleep "$PAUSE_BEFORE_SAVE" # tests only
    status=0; save || status=$?
    if [ "$status" = 0 ]; then return 0; fi
    echo "Another run saved a newer record first; starting again from it"
    sleep "$((RANDOM % 3 + attempt))"
  done
  echo "Gave up after five attempts" >&2
  return 1
}

if [ "$mode" = deploy ]; then
  change sign "$cid"
  as_anyone announce
else
  change renew
  if ! as_anyone announce; then
    [ -n "$key" ] || exit 1
    echo "::warning::The router did not take the current record; signing a fresh one"
    change renew --force
    as_anyone announce
  fi
fi
