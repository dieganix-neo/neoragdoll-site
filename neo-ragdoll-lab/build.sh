#!/bin/bash
# Builds both downloads into build/. Needs godot 4.8 with its Windows and macOS export templates.
set -euo pipefail
cd "$(dirname "$0")"
G=${GODOT:-godot}; NAME="NEO Ragdoll Lab"
V=$(sed -n 's/^config\/version="\(.*\)"/\1/p' project.godot)
sed -i -E "s/^application\/(short_)?version=\".*\"/application\/\1version=\"$V\"/" export_presets.cfg
rm -rf build; mkdir -p "build/win/$NAME" "build/mac"; touch build/.gdignore
"$G" --headless --import --path .
"$G" --headless --path . --export-release Windows "build/win/$NAME/$NAME.exe"
"$G" --headless --path . --export-release Mac build/mac/NEO-Ragdoll-Lab-Mac.zip
sed 's/$/\r/' README.txt > "build/win/$NAME/README.txt"
(cd build/win && zip -qr ../NEO-Ragdoll-Lab-Windows.zip "$NAME")
cp README.txt build/mac/; (cd build/mac && zip -q NEO-Ragdoll-Lab-Mac.zip README.txt && mv NEO-Ragdoll-Lab-Mac.zip ..)
# a build without its game data or its Apple chip half must not go out
unzip -l build/NEO-Ragdoll-Lab-Mac.zip | grep -q "$NAME.pck"
test "$(stat -c %s "build/win/$NAME/$NAME.exe")" -gt 60000000
ls -la build/*.zip
