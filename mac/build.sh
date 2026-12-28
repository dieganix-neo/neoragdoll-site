#!/bin/bash
# Builds one app for the Mac: <app>/build/<name>.dmg, for Apple chips and Intel in one. Needs Xcode's command line tools.
#   mac/build.sh neo-timer
# The app's mac/app.conf says NAME (as shown), FILE (the download's name) and FRAMEWORKS, and can add a WHY_... line per permission.
set -euo pipefail
cd "$(dirname "$0")/.."
app=$1; out=$app/build
source "$app/mac/app.conf"
version=$(sed -n 's/#define APP_VERSION "\(.*\)"/\1/p' "$app/src/resource.h")
bundle="$out/$NAME.app"
rm -rf "$bundle" "$out/dmg" "$out/$FILE.dmg"; mkdir -p "$bundle/Contents/MacOS" "$bundle/Contents/Resources"

frameworks=(); for f in Cocoa WebKit Carbon ApplicationServices ${FRAMEWORKS:-}; do frameworks+=(-framework "$f"); done
clang++ -std=c++20 -fobjc-arc -O2 -ferror-limit=0 -Wall -Wextra -Werror -Wno-unused-parameter -Wno-deprecated-declarations -arch arm64 -arch x86_64 -mmacosx-version-min="${MACOS:-13.0}" \
  mac/shell.mm "$app"/mac/*.mm "${frameworks[@]}" -o "$bundle/Contents/MacOS/$FILE"
clang++ -std=c++20 -fobjc-arc -O2 -Wno-deprecated-declarations -mmacosx-version-min=13.0 mac/test/helper.mm -framework Cocoa -framework Carbon -o "$out/mac-helper"

python3 mac/page.py "$app" "$bundle/Contents/Resources"
cp mac/bridge.js "$bundle/Contents/Resources/"; cp "$app/src/neo-pixel-8.ttf" "$bundle/Contents/Resources/"
if [ -f "$app/ui/pin.txt" ]; then cp "$app/ui/pin.txt" "$bundle/Contents/Resources/"; fi
icons=$out/AppIcon.iconset; rm -rf "$icons"; mkdir "$icons"
for s in 16 32 128 256 512; do
  sips -z $s $s "$app/mac/icon.png" --out "$icons/icon_${s}x$s.png" >/dev/null; sips -z $((s * 2)) $((s * 2)) "$app/mac/icon.png" --out "$icons/icon_${s}x$s@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$bundle/Contents/Resources/AppIcon.icns"

plist="$bundle/Contents/Info.plist"
put() { plutil -insert "$1" "-${3:-string}" "$2" "$plist"; }
plutil -create xml1 "$plist"
put CFBundleName "$NAME"; put CFBundleDisplayName "$NAME"; put CFBundleExecutable "$FILE"; put CFBundleIdentifier "uk.co.neoragdoll.${app#neo-}"
put CFBundlePackageType APPL; put CFBundleIconFile AppIcon; put CFBundleShortVersionString "$version"; put CFBundleVersion "$version"
put LSMinimumSystemVersion "${MACOS:-13.0}"; put NSHighResolutionCapable YES bool; put ATSApplicationFontsPath .
plutil -insert NSAppTransportSecurity -json '{"NSAllowsLocalNetworking":true}' "$plist"
if [ -n "${WHY_MICROPHONE:-}" ]; then put NSMicrophoneUsageDescription "$WHY_MICROPHONE"; fi

codesign --force --sign - "$bundle"
codesign --verify --strict "$bundle"
mkdir "$out/dmg"; cp -R "$bundle" "$out/dmg/"; ln -s /Applications "$out/dmg/Applications"
for try in 1 2 3; do hdiutil create -quiet -volname "$NAME" -srcfolder "$out/dmg" -format UDZO -ov "$out/$FILE.dmg" && break; [ $try = 3 ] && exit 1; sleep 3; done   # sometimes "resource busy"
rm -rf "$out/dmg" "$icons"
ls -la "$out/$FILE.dmg"
