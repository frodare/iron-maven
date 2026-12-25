#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
app="$HOME/.local/share/sweep"
launcher="$HOME/.local/share/applications"
mkdir -p "$app"/{sweep,concepts,linux} "$launcher"
install -m644 sweep/{index.html,sweep.css,sweep.js} "$app/sweep/"
install -m644 concepts/{style,precision}.css "$app/concepts/"
install -m644 linux/{feeds,sweep}.py "$app/linux/"
install -m644 icon.svg "$app/"
cat > "$launcher/sweep.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Sweep
Comment=ThermoMaven and Ironwood monitor
Exec=/usr/bin/python3 "$app/linux/sweep.py"
Icon=$app/icon.svg
Terminal=false
Categories=Utility;
DESKTOP
echo "Installed Sweep for this user. Launch Sweep from the application menu."
