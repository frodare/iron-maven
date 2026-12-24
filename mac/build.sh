#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
app="P2 Dashboard.app"
mkdir -p "$app/Contents/MacOS"
swiftc -target arm64-apple-macos15 -module-cache-path "${TMPDIR:-/tmp}/p2-swift-cache" mac/{Protocol,Live,Dashboard,WiFire,GrillPanel,Screen}.swift -o "$app/Contents/MacOS/P2Monitor"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>P2 Dashboard</string>
<key>CFBundleExecutable</key><string>P2Monitor</string>
<key>CFBundleIdentifier</key><string>local.p2dashboard.mac</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>0.1</string>
<key>LSMinimumSystemVersion</key><string>15.0</string>
</dict></plist>
PLIST
codesign --force --sign - "$app"
codesign --verify --strict "$app"
