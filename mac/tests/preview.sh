#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
swiftc -target arm64-apple-macos15 -module-cache-path "${TMPDIR:-/tmp}/p2-swift-cache" -D P2_PREVIEW mac/{Live,Protocol,Dashboard,WiFire,GrillPanel,Screen}.swift mac/tests/Preview.swift -o /tmp/p2preview
/tmp/p2preview
