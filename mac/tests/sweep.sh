#!/bin/bash
set -eu
cd "$(dirname "$0")/../.."
bash mac/build-sweep.sh
dir=$(mktemp -d)
swiftc -target arm64-apple-macos15 -D P2_PREVIEW -D SWEEP -module-cache-path "${TMPDIR:-/tmp}/p2-swift-cache" mac/{Protocol,Live,Dashboard,WiFire,GrillPanel,Screen,Remember,Sweep}.swift mac/tests/SweepChecks.swift -o "$dir/check"
"$dir/check"
