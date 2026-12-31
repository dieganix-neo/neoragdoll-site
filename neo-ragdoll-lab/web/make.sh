#!/bin/sh
# Builds the website version into ../ragdoll-lab. Needs godot and its web template (web_nothreads_release.zip).
set -e
cd "$(dirname "$0")/.."; T=$(mktemp -d); O=../ragdoll-lab; mkdir -p "$O"
godot --headless --path . --export-release Web "$T/index.html" 2>&1 | grep -iE "script error|export failed" && exit 1
cp "$T/index.js" "$T"/index.audio*.js "$T/index.pck" "$O/"; gzip -9 -n -c "$T/index.wasm" > "$O/index.wasm.gz"
V=$(cat "$T/index.pck" "$T/index.js" web/index.html | md5sum | cut -c1-10); W=$(md5sum < "$O/index.wasm.gz" | cut -c1-10)
sed -e "s/@V@/$V/g" -e "s/@W@/$W/g" -e "s/@PCK@/$(stat -c %s "$T/index.pck")/g" -e "s/@WASM@/$(stat -c %s "$T/index.wasm")/g" web/index.html > "$O/index.html"
rm -r "$T"; ls -la "$O"
