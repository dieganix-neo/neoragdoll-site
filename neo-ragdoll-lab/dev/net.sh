#!/bin/bash
# An online test: starts the rooms server on this computer (with a delay, in ms each way) and two or more copies of the game.
# dev/net.sh TEST [PEOPLE] [DELAY]. Needs the package "ws" (npm i ws) in the folder WS, /tmp/rs by default. SHOT=1 takes pictures (needs xvfb).
cd "$(dirname "$0")/.."; H=$PWD; T=$1; P=${2:-2}; L=${3:-40}; PORT=$((8800 + RANDOM % 900)); D=$(mktemp -d); G=${GODOT:-godot}
(cd "${WS:-/tmp/rs}" && ROOMS="$H/../rooms-server/src/rooms.js" exec node "$H/dev/rooms_local.mjs" $PORT $L > "$D/server" 2>&1) & S=$!
export ROOMS_URL=ws://localhost:$PORT/ CODE=$D/code PEOPLE=$P; J=
for i in $(seq $P); do
	R=join; [ $i = 1 ] && R=host; U="$D/home$i"; mkdir -p "$U"
	if [ -n "$SHOT" ]; then C="xvfb-run -a -s '-screen 0 1280x720x24' $G --path . --rendering-method gl_compatibility --rendering-driver opengl3 --windowed --resolution 1120x630 -- app $T shot=/tmp/s_${T}_$i $X"; else C="$G --headless --path . -- app $T $X"; fi
	ROLE=$R XDG_DATA_HOME="$U" sh -c "timeout ${TIME:-260} $C" > "$D/$i" 2>&1 & J="$J $!"
done
wait $J; kill $S; for i in $(seq $P); do echo "== $i"; grep -E "^(PASS|FAIL|LOG|RESULT|done| +[0-9])|SCRIPT ERROR|  at: [a-z_]+ \(res" "$D/$i" | cut -c1-230 | head -${LINES_:-40}; done; grep messages "$D/server" | tail -3
[ -f "$D/code.host" ] && python3 dev/delay.py "$D/code"
! grep -qE "SCRIPT ERROR|^FAIL" "$D"/[0-9]* && ! grep -L "done, 0 bad" "$D"/[0-9]* | grep -q .
