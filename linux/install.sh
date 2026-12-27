#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
app="$HOME/.local/share/sweep"
launcher="$HOME/.local/share/applications"
mkdir -p "$app"/{sweep,concepts,linux} "$launcher"
install -m644 sweep/{index.html,sweep.css,sweep.js,cook-simulator.js,iron-maven.png} "$app/sweep/"
install -m644 concepts/{style,precision}.css "$app/concepts/"
install -m644 linux/{feeds,sweep}.py "$app/linux/"
cat > "$launcher/sweep.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Iron Maven
Comment=ThermoMaven and Ironwood monitor
Exec=/usr/bin/python3 "$app/linux/sweep.py"
Icon=$app/sweep/iron-maven.png
Terminal=false
Categories=Utility;
DESKTOP
echo "Installed Iron Maven for this user. Launch Iron Maven from the application menu."
