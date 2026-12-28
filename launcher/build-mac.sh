#!/bin/bash
# Builds the Mac version on Linux: dist/NEO-Launcher-Mac.zip and dist/latest-mac.yml, one app for Apple chips and Intel.
# On Linux because GitHub's Macs can take hours to get. Needs llvm (for llvm-lipo), zip and, after `npm ci`, nothing else.
set -euo pipefail
cd "$(dirname "$0")"
tools=$(mktemp -d); trap 'rm -rf "$tools"' EXIT

# Signs without Apple's tools. No certificate, so it is an "ad-hoc" signature, which Apple chips insist on.
curl -fsSL --retry 3 -o "$tools/sign.tgz" 'https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign%2F0.29.0/apple-codesign-0.29.0-x86_64-unknown-linux-musl.tar.gz'
echo "dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002  $tools/sign.tgz" | sha256sum --check --quiet
tar xzf "$tools/sign.tgz" -C "$tools" --strip-components 1

# Joining the two builds only needs `lipo`, which llvm has too, but the module that does it refuses to run outside a Mac.
ln -s "$(command -v llvm-lipo || ls /usr/bin/llvm-lipo-* | tail -1)" "$tools/lipo"
sed -i "s/process.platform !== 'darwin'/false/" node_modules/@electron/universal/dist/{cjs,esm}/index.js

rm -rf dist/mac-universal*
PATH="$tools:$PATH" npx electron-builder --mac dir --universal --publish never -c.mac.identity=null

cd dist/mac-universal
app='NEO Launcher.app'; version=$(node -p "require('../../package.json').version")
[ "$(grep -A1 CFBundleShortVersionString "$app/Contents/Info.plist" | sed -n 's/.*<string>\(.*\)<.*/\1/p')" = "$version" ]
[ "$("$tools/lipo" -archs "$app/Contents/MacOS/NEO Launcher" | tr ' ' '\n' | sort | xargs)" = 'arm64 x86_64' ]
printf 'provider: generic\nurl: %s\nupdaterCacheDirName: neo-launcher-updater\n' "$(node -p "require('../../package.json').build.publish.url")" > "$app/Contents/Resources/app-update.yml"
"$tools/rcodesign" sign "$app"
[ "$("$tools/rcodesign" print-signature-info "$app/Contents/MacOS/NEO Launcher" | grep -c 'CodeSignatureFlags(ADHOC)')" = 2 ]

zip=../NEO-Launcher-Mac.zip; rm -f "$zip"; zip -qyr "$zip" "$app"
sum=$(openssl dgst -sha512 -binary "$zip" | base64 -w0)
cat > ../latest-mac.yml <<YML
version: $version
files:
  - url: NEO-Launcher-Mac.zip
    sha512: $sum
    size: $(stat -c %s "$zip")
path: NEO-Launcher-Mac.zip
sha512: $sum
releaseDate: '$(date -u +%Y-%m-%dT%H:%M:%S.000Z)'
YML
ls -la ..
