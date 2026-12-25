# Sweep for Omarchy x86_64

Experimental GTK 3 / WebKitGTK desktop build. On Omarchy with up-to-date Arch packages, run these commands from the directory holding Sweep-Omarchy.tar.gz.

```sh
sudo pacman -S --needed gtk3 webkit2gtk-4.1 python-gobject python-paho-mqtt python-cryptography libsecret
mkdir -p sweep-install
tar -xzf Sweep-Omarchy.tar.gz -C sweep-install
bash sweep-install/linux/install.sh
```

Launch Sweep from your application menu. Sign in to ThermoMaven and use Connections → Connect or manage Traeger for the grill. The app selects the first WT02 and the first grill named with 885, falling back to the first linked grill. It subscribes directly to the two cloud services. Signing in can interrupt other sessions. Your Mac Keychain stays on your Mac. Remember requires an unlocked desktop Secret Service keyring. Leave it unchecked for session-only use.

If the menu has not refreshed, launch directly with `/usr/bin/python3 ~/.local/share/sweep/linux/sweep.py`. This build has not been run on Omarchy yet. To remove saved logins use Sign out & forget both before deleting the launcher and the dedicated ~/.local/share/sweep directory.
