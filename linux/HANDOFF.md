# Continue Iron Maven on Omarchy

The owner wants to install and test this read-only thermometer dashboard on x86_64 Omarchy. This folder contains the Linux source, shared UI and installer from the Mac project at commit 7e6dcfd. The full repo remains on the Mac. No Mac credentials, session history or signing material were transferred.

## Current state

- On the Mac, both ThermoMaven WT02 probes reported fresh readings together after the second was removed from the dock. The Traeger Ironwood 885 account authenticated and selected the grill. The owner is leaving the grill off. Skip live Traeger troubleshooting until a future cook.
- The Linux version has passed fixture parsing and a temporary install on the Mac. GTK, WebKitGTK, MQTT and the Linux keyring still need real Linux testing. Opening sweep/index.html in a browser shows demo data only.
- Preserve the Iron Maven layout, graph expansion, Home, focused gauges, local targets and read-only direct cloud connections. No separate server.

## Install and test

1. Work from the extracted folder. Read linux/README.md and linux/install.sh. Check architecture, installed dependencies, a graphical session and package availability. Install missing dependencies using the user's normal Omarchy package workflow. Have the user handle any sudo password locally.
2. Run bash linux/install.sh from the extracted project. Launch /usr/bin/python3 ~/.local/share/sweep/linux/sweep.py in the user's graphical session. Check the app launcher and fix Linux-specific issues in the source folder, then reinstall to test fixes.
3. Let the user enter account credentials only in the app. Login may interrupt other devices. Remember requires an unlocked Secret Service keyring. Never print passwords, tokens, certificate data or signed URLs.
4. Verify fresh P1 and P2 reports when both probes are active. Test gauge details, local target edits, full-screen history, Home, and reopening with the user's chosen remember setting. Confirm account selection separately from live grill readings. Keep the grill off.
5. Report tested versus unverified behavior. Keep source fixes available to bring back to the Mac repo.
