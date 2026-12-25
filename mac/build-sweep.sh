#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
app="Sweep.app"
res="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$res/concepts" "$res/sweep"
swiftc -target arm64-apple-macos15 -D SWEEP -module-cache-path "${TMPDIR:-/tmp}/p2-swift-cache" mac/{Protocol,Live,Dashboard,WiFire,GrillPanel,Screen,Remember,Sweep}.swift -o "$app/Contents/MacOS/Sweep"
cp concepts/{style,precision}.css "$res/concepts/"
cp sweep/{index.html,sweep.css,sweep.js} "$res/sweep/"
sed -n '/^<?xml/,/^<\/dict>/p' mac/build.sh | sed 's/P2 Dashboard/Sweep/g;s/P2Monitor/Sweep/g;s/local.p2dashboard.mac/local.p2dashboard.sweep/g' > "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
