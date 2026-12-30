#!/bin/bash
# Runs the scripted tests given (or the usual ones) a few at a time and fails on any script error.
cd "$(dirname "$0")"; G=${GODOT:-godot}; D=$(mktemp -d)
T=${*:-"walk run jump climb climb3 swing drag40 punch swap beat mob chaos wreck pistol shotgun rocket edge idle pickup clean giga gigafight gigashot web webhang webpull webgiga reel"}
printf '%s\n' $T | xargs -P 3 -I{} sh -c "timeout 100 $G --headless --fixed-fps 60 --path . -- {} log=2 > $D/{} 2>&1 || echo 'did not finish' >> $D/{}"
bad=0
for t in $T; do
	if grep -qE "SCRIPT ERROR|Parse Error|did not finish|FAIL" "$D/$t" || ! grep -qE "^[0-9]" "$D/$t"; then echo "FAIL $t"; grep -E -A3 "SCRIPT ERROR|Parse Error|did not finish|FAIL" "$D/$t" | head -8; bad=1; else echo "ok   $t"; fi
done
exit $bad
