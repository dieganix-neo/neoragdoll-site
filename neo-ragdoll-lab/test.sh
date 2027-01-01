#!/bin/bash
# Runs the scripted tests given (or the usual ones) a few at a time and fails on any script error.
cd "$(dirname "$0")"; G=${GODOT:-godot}; D=$(mktemp -d)
T=${*:-"walk run jump climb climb3 swing drag40 punch aimhead aimgrab swap beat mob chaos wreck pistol shotgun rocket edge idle pickup clean giga gigafight gigashot web webhang webpull webgiga reel kick headbutt dropkick backflip low overhead"}
printf '%s\n' $T | xargs -P 3 -I{} sh -c "timeout 100 $G --headless --fixed-fps 60 --path . -- {} log=2 > $D/{} 2>&1 || echo 'did not finish' >> $D/{}"
# the game around it: menu, wardrobe, the fall, and the Sky Garden played from start to end
A=; [ $# -eq 0 ] && A="auto midway menu play nav fightring fightroof fightboxing fightsubway ropes train landing fighttrucks two twofight twooak two:few fightring:few fightroof:few fightboxing:few fightsubway:few ropes:few train:few landing:few fighttrucks:few wear keys fingers fall leap oakall wind moon light snow gapsnow echo noecho oakslow moonglass fallwind falllight fallsnow fallecho trucks brawl falltrucks fall:few falloak:few leap:few ledge:few oakall:few wind:few moon:few light:few snow:few echo:few fallmoon:few trucks:few"
printf '%s\n' $A | xargs -r -P 3 -I{} sh -c "timeout 420 $G --headless --fixed-fps 60 --path . -- app \$(echo {} | tr : ' ') > $D/app_{} 2>&1 || echo 'did not finish' >> $D/app_{}"
bad=0
for t in $A; do
	if grep -qE "SCRIPT ERROR|Parse Error|did not finish|FAIL" "$D/app_$t" || ! grep -q "done, 0 bad" "$D/app_$t"; then echo "FAIL app $t"; grep -E -A3 "SCRIPT ERROR|Parse Error|did not finish|FAIL" "$D/app_$t" | head -8; bad=1; else echo "ok   app $t"; fi
done
for t in $T; do
	if grep -qE "SCRIPT ERROR|Parse Error|did not finish|FAIL" "$D/$t" || ! grep -qE "^[0-9]" "$D/$t"; then echo "FAIL $t"; grep -E -A3 "SCRIPT ERROR|Parse Error|did not finish|FAIL" "$D/$t" | head -8; bad=1; else echo "ok   $t"; fi
done
exit $bad
