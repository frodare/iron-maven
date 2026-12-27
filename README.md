# ThermoMaven Control

## Iron Maven

- [Android](android/README.md) builds `android/Iron Maven.apk`. [Preview the Off screen](concepts/iron-maven-off.png).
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
