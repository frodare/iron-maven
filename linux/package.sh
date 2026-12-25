#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export COPYFILE_DISABLE=1
tar -czf Sweep-Omarchy.tar.gz linux/{install.sh,feeds.py,sweep.py,README.md,HANDOFF.md} concepts/{style,precision}.css sweep/{index.html,sweep.js,sweep.css} icon.svg
