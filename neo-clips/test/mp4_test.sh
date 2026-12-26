#!/bin/bash
# Packs, cuts off and trims test videos, then lets ffmpeg judge every file.
set -e
cd "$(dirname "$0")"; t=$(mktemp -d); trap 'rm -rf $t' EXIT
g++ -std=c++17 -Wall -Wextra -O2 -fsanitize=address,undefined mp4_test.cpp -o $t/mp4
# The clock in the picture's brightness, and a tick in the sound every second
ffmpeg -v error -y -f lavfi -i "color=black:s=320x240:r=30:d=12,geq=lum='N/2+16':cb=128:cr=128" -c:v libx264 -bf 0 -g 30 -x264-params aud=1:keyint=30:scenecut=0 -f h264 $t/v.h264
ffmpeg -v error -y -f lavfi -i "sine=1000:r=48000:d=12,volume='if(lt(mod(t,1),.05),1,0)':eval=frame" -ac 2 -c:a aac $t/a.aac
ok() { if [ "$2" = "$3" ]; then echo "PASS  $1 ($2)"; else echo "FAIL  $1: got $2, wanted $3"; exit 1; fi; }
near() { awk -v a="$2" -v b="$3" -v d="${4:-0.03}" 'BEGIN{exit !(a-b<d&&b-a<d)}' && echo "PASS  $1 ($2)" || { echo "FAIL  $1: got $2, wanted $3"; exit 1; }; }
seconds() { ffprobe -v error -show_entries format=duration -of csv=p=0 $1; }
clean() { ok "$1 decodes without errors" "$(ffmpeg -v warning -i $2 -f null - 2>&1 | head -c 400)" ""; }
light() { ffmpeg -v error -i $1 -vf "select=eq(n\,${2:-0}),scale=1:1" -frames:v 1 -f rawvideo -pix_fmt gray - | od -An -tu1 | tr -d ' '; }
frames() { ffprobe -v error -count_frames -select_streams v -show_entries stream=nb_read_frames -of csv=p=0 $1; }
$t/mp4 pack $t/v.h264 $t/a.aac $t/full.mp4 30 0
clean full $t/full.mp4; near "full length" "$(seconds $t/full.mp4)" 12; ok "all pictures" "$(frames $t/full.mp4)" 360
near "own reader agrees" "$($t/mp4 info $t/full.mp4 | cut -d' ' -f2)" 12
$t/mp4 pack $t/v.h264 $t/a.aac $t/late.mp4 30 4.5
clean "started at 4.5 s" $t/late.mp4; near "started length" "$(seconds $t/late.mp4)" 7.5; ok "first picture is number 135" "$(light $t/late.mp4)" "$(light $t/full.mp4 135)"
$t/mp4 trim $t/full.mp4 $t/trim.mp4 3.5 8
clean trimmed $t/trim.mp4; near "trimmed length" "$(seconds $t/trim.mp4)" 4.5; ok "trimmed pictures" "$(frames $t/trim.mp4)" 135; ok "trim starts at picture 105" "$(light $t/trim.mp4)" "$(light $t/full.mp4 105)"
$t/mp4 trim $t/trim.mp4 $t/again.mp4 1 2
clean "trimmed twice" $t/again.mp4; near "trimmed twice length" "$(seconds $t/again.mp4)" 1; ok "trimmed twice starts at picture 135" "$(light $t/again.mp4)" "$(light $t/late.mp4)"
# Sound: the tick at 4.0 s must be at 0.5 s in the trimmed file
near "sound moved with the picture" "$(ffmpeg -v info -i $t/trim.mp4 -af silencedetect=n=-30dB:d=0.3 -f null - 2>&1 | grep -m1 silence_end | sed 's/.*silence_end: \([0-9.]*\).*/\1/')" 0.5 0.05   # AAC itself starts 21 ms late
$t/mp4 pack $t/v.h264 $t/a.aac $t/crash.mp4 30 0 crash
near "crashed recording still plays" "$(seconds $t/crash.mp4)" 11 1.1; near "crashed recording is listed" "$($t/mp4 info $t/crash.mp4 | cut -d' ' -f2)" 11 0.1
$t/mp4 trim $t/crash.mp4 $t/fixed.mp4 2.5 5; clean "crashed recording trimmed" $t/fixed.mp4; near "crashed trim length" "$(seconds $t/fixed.mp4)" 2.5; ok "crashed trim starts at picture 75" "$(light $t/fixed.mp4)" "$(light $t/full.mp4 75)"
# Files from elsewhere, and damaged ones, must not crash the app
ffmpeg -v error -y -i $t/full.mp4 -c copy $t/other.mp4; $t/mp4 trim $t/other.mp4 $t/other-trim.mp4 1.5 4; near "a file from ffmpeg" "$(seconds $t/other-trim.mp4)" 2.5
for i in $(seq 40); do python3 - $t/full.mp4 $t/bad.mp4 $i <<'PY'
import random,sys; random.seed(int(sys.argv[3])); b=bytearray(open(sys.argv[1],'rb').read()); m=b.rfind(b'moov')
for _ in range(20): b[random.randrange(m,len(b))]=random.randrange(256)
open(sys.argv[2],'wb').write(b)
PY
$t/mp4 trim $t/bad.mp4 $t/bad-out.mp4 1 3 >/dev/null 2>$t/err || true; if grep -q "Sanitizer\|runtime error" $t/err; then head -5 $t/err; echo "FAIL  damaged file $i"; exit 1; fi; done; echo "PASS  40 damaged files"
