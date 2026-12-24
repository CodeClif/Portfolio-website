#!/bin/bash
# Builds a stand-alone copy of the game for testing: scripts/redline-preview.sh <folder> [solo]
# Preview hosts serve .mjs as text, so the physics file is renamed there. `solo` hides online play.
set -e; cd "$(dirname "$0")/.."; node scripts/redline-stamp.mjs --check; rm -rf "$1"; mkdir -p "$1"; cp -r public/race/. "$1/"; mv "$1/physics.mjs" "$1/physics.js"
sed -i 's#physics\.mjs#physics.js#g' "$1"/*.js "$1/index.html"
sed -i 's#<title>[^<]*</title>#<title>Redline test build</title><meta name="robots" content="noindex">#;s#</head>#<style>[data-screen=home] \#exit{visibility:hidden}</style></head>#' "$1/index.html"
if [ "$2" = solo ]; then sed -i 's#^import {connect,valid} from .*#const connect=null,valid=()=>false#' "$1/drive.js"; sed -i 's#<button id="friends">#<button id="friends" style="display:none">#' "$1/index.html"; fi
