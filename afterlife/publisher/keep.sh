#!/usr/bin/env bash
# Saves a packed site on the site-archive branch, then reads it back to be sure.
#
#   bash keep.sh recent <file.car> <cid>          keep it among the newest three
#   bash keep.sh always <file.car> <cid> <name>   keep it for good, under kept/
#
# The branch holds only the current set of files, with no history, so it does not grow forever.
# Environment: PUSH_TOKEN (GitHub token used only for the push).
set -euo pipefail
kind="$1"; car="$(realpath "$2")"; cid="$3"; name="${4:-}"
remote="${ARCHIVE_REMOTE:-$(git -C "$(dirname "${BASH_SOURCE[0]}")" config --get remote.origin.url)}"
branch=site-archive
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
auth=()
[ -z "${PUSH_TOKEN:-}" ] || auth=(-c "http.extraheader=AUTHORIZATION: basic $(printf 'x-access-token:%s' "$PUSH_TOKEN" | base64 -w0)")
unset PUSH_TOKEN

git init --quiet "$work/tree"; cd "$work/tree"
git remote add origin "$remote"
base="$(git ls-remote origin "refs/heads/$branch" | cut -f1)"
if [ -n "$base" ]; then
  git fetch --quiet --depth=1 origin "refs/heads/$branch"
  base="$(git rev-parse FETCH_HEAD)"
  git checkout --quiet --detach "$base"
fi

mkdir -p recent kept
if [ "$kind" = always ]; then
  file="kept/$name-$cid.car.gz"
else
  rm -f recent/*-"$cid".car.gz # the same build again: only its date moves
  file="recent/$(date -u +%Y%m%d-%H%M%S)-$cid.car.gz"
fi
gzip -nc "$car" > "$file"
find recent -name '*.car.gz' | sort -r | tail -n +4 | xargs -r rm -f
echo 'Published builds of clifcode.eth, each as one portable file. See afterlife/RECOVERY.md on the main branch.' > README.md

git add -A
commit="$(git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
  commit-tree "$(git write-tree)" -m 'Save published builds')"
git "${auth[@]}" push --quiet --force-with-lease="refs/heads/$branch:$base" origin "$commit:refs/heads/$branch"

git clone --quiet --depth=1 --branch "$branch" "$remote" "$work/check"
gunzip -c "$work/check/$file" | cmp - "$car"
echo "Saved and read back: $file"
(cd "$work/check" && find . -name "*.car.gz" -printf "%P %s bytes\n" | sort)
