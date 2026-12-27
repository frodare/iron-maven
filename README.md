<p align="center">
  <img src="sweep/iron-maven.png" width="112" height="112" alt="Iron Maven app icon">
</p>

<h1 align="center">Iron Maven</h1>

<p align="center">
  Track ThermoMaven probes and a Traeger WiFIRE grill on one temperature chart.
</p>

<p align="center">
  <a href="android/README.md">Android</a> ·
  <a href="mac/README.md#iron-maven">macOS</a> ·
  <a href="linux/README.md">Linux</a> ·
  <a href="#desktop-dashboard">Desktop demo</a>
</p>

## Android

Choose **Settings → Start demo cook** to explore the screens below with simulated readings. No account or hardware is required.

| Home | Cook dashboard | Settings |
| :---: | :---: | :---: |
| [![Off screen with Start cook, Cook history and Settings](docs/screenshots/android-home.png)](docs/screenshots/android-home.png) | [![Chamber and three food temperatures with targets and a 30-minute chart](docs/screenshots/android-dashboard.png)](docs/screenshots/android-dashboard.png) | [![Connection, monitoring, notification and demo options](docs/screenshots/android-settings.png)](docs/screenshots/android-settings.png) |

### Probe sensors

Tap a probe to compare its five internal sensors and the surrounding air. The chart shows how the food warmed over the full cook.

![Wireless probe diagram with five sensor readings and their temperature curves](docs/screenshots/android-probe.png)

### Grill chamber

Tap **Chamber** to see the estimated heat distribution, pellet level and grill controls. The dashed line tracks changes to the target temperature.

![Ironwood 885 heat map, grill controls and chamber temperature history](docs/screenshots/android-grill.png)

## Desktop dashboard

Open [`sweep/index.html`](sweep/index.html) locally to try the browser demo. Switch between **All**, **Food** and **Grill** to focus on different readings.

![Desktop demo with the pit average, three food probes and a shared temperature chart](docs/screenshots/desktop.png)

## Build guides

- [Android](android/README.md) builds `android/Iron Maven.apk`.
- [Mac](mac/README.md#iron-maven) builds `Iron Maven.app`. [Linux](linux/README.md) packages `Iron-Maven-Omarchy.tar.gz`.
- [Browser demo](sweep/index.html) shares the [app icon](sweep/iron-maven.png) with the native packages. Android uses a matching monochrome drawable for status icons. The existing package IDs and credential keys are retained for upgrades.

## Earlier prototypes

- [Compare four dashboard concepts](concepts/index.html) locally. Use Phone for a 390 px portrait preview. Each view uses the same two-hour simulated cook. Select a reading to isolate its trace, select its target to edit it, and move over the graph to inspect earlier samples. The timer runs in the open page. No hardware commands or account access are involved.
- [Cook Canvas](Cook%20Canvas.html) is the original standalone preview. The editable fragment is in cook-canvas-local.html.
- [Mac dashboard](mac/README.md) covers the SwiftUI monitor, WiFIRE connection, build and local tests. The native app and browser designs are separate. The three-food combined layout is a design study. The existing native app still uses two P2 food channels.
- [Platform plan](concepts/platforms.md) describes a proposed shared desktop and mobile implementation.
- The root index.html and cloud.html are earlier Bluetooth and HTTPS experiments. They are not needed to run the dashboard.

The local tag `cook-canvas-baseline` marks the checkpoint before the design studies. Compiled applications, local credentials and the independent Sites repository are excluded. The earlier P2 Monitor binary is retained locally. The current Mac sources build P2 Dashboard.

## Local checks

See the [0.38 review and test results](REVIEW.md) and [Android verification commands](android/README.md#offline-verification). Run `python3 linux/test_feeds.py` for offline Linux provider checks.

Run `node test.cjs` and `node cloud-test.cjs` for browser protocol tests. See the Mac guide for Swift tests. The comparison runs directly from disk with its adjacent CSS and JavaScript files.
