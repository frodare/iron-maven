#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
app="Iron Maven.app"
res="$app/Contents/Resources"
cache="${TMPDIR:-/tmp}/p2-swift-cache"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$app/Contents/MacOS" "$res/concepts" "$res/sweep" "$work/AppIcon.iconset"
swift -module-cache-path "$cache" mac/AppIcon.swift sweep/iron-maven.png "$work/AppIcon.iconset"
iconutil --convert icns "$work/AppIcon.iconset" --output "$res/AppIcon.icns"
swiftc -target arm64-apple-macos15 -D SWEEP -module-cache-path "$cache" mac/{Protocol,Live,Dashboard,WiFire,GrillPanel,Screen,Remember,Sweep}.swift -o "$app/Contents/MacOS/Iron Maven"
cp concepts/{style,precision}.css "$res/concepts/"
cp sweep/{index.html,sweep.css,sweep.js,cook-simulator.js,iron-maven.png} "$res/sweep/"
sed -n '/^<?xml/,/^<\/dict>/p' mac/build.sh | sed 's/P2 Dashboard/Iron Maven/g;s/P2Monitor/Iron Maven/g;s/local.p2dashboard.mac/local.p2dashboard.sweep/g' > "$app/Contents/Info.plist"
plutil -insert CFBundleIconFile -string AppIcon.icns "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
