# Iron Maven for Omarchy x86_64

Experimental GTK 3 / WebKitGTK desktop build. On Omarchy with up-to-date Arch packages, run these commands from the directory holding Iron-Maven-Omarchy.tar.gz.

```sh
sudo pacman -S --needed gtk3 webkit2gtk-4.1 python-gobject python-paho-mqtt python-cryptography libsecret
mkdir -p sweep-install
tar -xzf Iron-Maven-Omarchy.tar.gz -C sweep-install
bash sweep-install/linux/install.sh
```

Launch Iron Maven from your application menu. Sign in to ThermoMaven and use Connections → Connect or manage Traeger for the grill. The app selects the first WT02 and the first grill named with 885, falling back to the first linked grill. It subscribes directly to the two cloud services. Signing in can interrupt other sessions. Your Mac Keychain stays on your Mac. Remember requires an unlocked desktop Secret Service keyring. Leave it unchecked for session-only use.

If the menu has not refreshed, launch directly with `/usr/bin/python3 ~/.local/share/sweep/linux/sweep.py`. This build has not been run on Omarchy yet. To remove saved logins use Sign out & forget both before deleting the launcher and the dedicated ~/.local/share/sweep directory.

## Demo cook

Choose **Connections → Start demo cook**. Live monitoring pauses and the dashboard switches to a local grill and two simulated wireless probes. The existing history is kept separate. Use **Demo controls** to pause, change speed (1×, 10×, 30× or 60×), restart from a cold grill or exit. The simulation opens two hours into a cook at 30× speed. Changes to demo targets stay local and demo history is discarded on exit. Switching modes reloads the dashboard, resetting local timers and view preferences.
On exit, the app reconnects previous feeds. Session-only accounts need to sign in again.
