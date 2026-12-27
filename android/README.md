# Iron Maven Android test build

Iron Maven.apk is a locally debug-signed Android 9+ test build for local.sweep.monitor. It uses Internet, foreground service, notification, alarm scheduling and wake lock permissions. The dashboard assets are bundled from the shared Iron Maven UI. The app connects directly to the vendor services and sends a device change when you tap Set.

## Using the app

Iron Maven opens in **Off** mode when there is no active cook. While Off, the app keeps device connections closed, stops its monitoring notification and releases its monitoring wake lock. The Off screen has direct buttons for **Cook history** and **Settings**. Use **Settings → Connections** to enter ThermoMaven or Traeger account details, or **Settings → Start demo cook** to try a local demo. The app connects only after you tap **Start cook**, confirm the prefilled date-based name or enter your own. You can add notes when starting or edit them later in **Cook history**. The first WT02 is used. For Traeger, the app prefers the first linked grill whose name contains 885. Another login can interrupt an existing session.

When you start a cook without any accounts, Settings opens automatically. Choosing ThermoMaven or Traeger opens a sign-in form over Settings. After **Cancel** or **Sign in**, you can set up the other account or tap **Done** to return to the dashboard.

**Remember on this phone** stores a successful login in Android Keystore-backed storage for future cooks. Account details entered while Off are held in memory until the cook starts and verifies them. An in-progress cook can resume with saved accounts if Android restarts its service or you reopen the app. **⋯ → End cook** in the dashboard or **End cook** in the monitoring notification saves the cook and returns to Off. **Settings → Connections → Sign out and forget accounts** asks for confirmation before ending the cook and clearing saved accounts.

The bottom bar shows the active cook’s name, start time and timer. Open **⋯** for **End cook**, **Cook history** and **Settings**. **Cook history** shows completed cooks with their date, duration, temperature chart and editable notes. **History settings** keeps the most recent 50 by default. Choose a limit from 1 to 500. Lowering the limit removes the oldest completed cooks. The active cook is excluded from the limit. The app stores the first temperature sample per minute per channel, alongside reported targets, in a private on-device database. An existing rolling log appears as **Earlier readings**. While cooking, the live dashboard still displays individual reports as they arrive. Network interruptions, Android deep sleep and force-stop can cause gaps.

## Home screen widget

Touch and hold an empty spot on your Android home screen, choose **Widgets**, then drag **Iron Maven Temperatures** onto the screen. The widget shows the chamber, wired probe, P1 and P2 in the app’s temperature unit. Tap it to open Iron Maven.

Start a cook in the app to update the widget from incoming readings, including while the dashboard is in the background. A dash indicates an unavailable or stale reading. Ending the cook or signing out clears the temperatures. Start Demo Cook to switch the widget to simulated readings.

The widget puts all four readings on one line above a graph of the last 30 minutes. Each reading shows its device-reported target below it when available. On launchers that support a one-row size, that size shows the temperatures, targets and latest report time.

## Cook notifications

Open **Settings → Monitoring → Cook notifications** to manage Android notification channels and **Alarms & reminders** access. Allow notifications for lock-screen and notification drawer delivery, subject to Android settings.

- **Timer.** Tap **＋ Timer** to start one countdown with an optional name. Tap the countdown to cancel it. If you end the cook first, the timer stays available on the Off screen. Android schedules the finish independently of live monitoring, including when the app is in the background. Without **Alarms & reminders** access, Android can delay delivery. The app restores the timer on reopening and after Android reports a completed reboot. Force-stopping the app can prevent delivery until it is reopened.
- **Food target.** P1, P2 and the wired probe alert when a fresh food reading crosses the device-confirmed target from below. A probe already at target when first seen stays quiet.
- **Battery.** A wireless probe alerts quietly at 20% or below and escalates at 10% or below. A reading of at least 25% resets both alerts.
- **Connection.** During live monitoring, Iron Maven alerts after 60 seconds without a previously reporting wireless probe, or 3 minutes without the grill or a previously reporting wired probe. An explicit provider disconnect has a 30-second grace period and produces one provider alert. Intentionally stopping monitoring and docking a probe suppress the associated loss alert. Fresh data clears the outage notification.

Live cook alerts depend on the foreground service receiving fresh data and getting CPU time to check for outages. Use the existing hardware alarms as well.

## Screen-off sampling

Open **Settings → Monitoring → Screen-off monitoring**. Balanced is the default. Continuous requests a partial CPU wake lock during screen-off sampling and releases it when the screen comes back on, when monitoring stops or after a period without reports. This costs extra battery. Both modes use MQTT push and show each accepted sample on the live dashboard. Saved charts use minute-resolution samples. On Pixel, follow App settings → App battery usage → Allow background usage → Unrestricted to reduce Android deep-sleep network gaps. Android and the cloud services can still interrupt delivery. A gap cannot be backfilled from a live-only subscription.

## Changing a device

Tap a gold dashboard target to edit it. Tap elsewhere on the row for details. P1 and P2 require active manual Fahrenheit cooks. The grill must be preheating or cooking normally. The wired probe alarm additionally requires a connected probe reporting an existing alarm setting. Check the linked grill name and the displayed unit before tapping Set. The wired alarm uses the unofficial [WiFIRE command reference](https://github.com/bemeek-io/go-traeger/blob/main/docs/api.md), command 14. Hardware compatibility is unverified.

The dashboard shows the requested value while the device confirms it. History uses reported values only. A spinner marks pending requests. A green pulse confirms a matching device report. If the request fails or times out, Iron Maven returns to the reported target and shows an error. A delayed command may still reach the device, so check the official app before retrying. Iron Maven does not ignite the grill.

Open **Chamber** for Super Smoke, Keep Warm and Shut down. Super Smoke toggles in one tap when the controller reports support, cooking state and an eligible setpoint ([Traeger guidance](https://support.traeger.com/hc/en-us/articles/4407213220507-Super-Smoke)). Keep Warm, resume and shutdown require confirmation. A shutdown request starts a cycle and cannot be undone. Check the controller if confirmation fails. Mode changes use unofficial WiFIRE commands 17–21 and require a fresh matching device report within 90 seconds. Tests use simulated reports. Live firmware compatibility is unverified.

These are unofficial integrations. The [ThermoMaven protocol notes](https://github.com/awgneo/thermomaven-control/blob/main/PROTOCOL.md) describe updating an existing cook by reusing its identifiers. The [WiFIRE reference](https://github.com/bemeek-io/go-traeger/blob/main/docs/api.md) describes grill setpoints in the unit configured on the grill. No real device changes were made during build verification.

## Local build

Run `bash android/build.sh` from the project root. The script uses this Mac's Android Studio Java runtime, Android SDK platform 36, build tools 36.0.0, and the existing Android debug keystore. It uses local Apache-2.0 OkHttp 4.12.0, Okio 3.9.1 and Kotlin stdlib 1.9.0 jars. JAVA_HOME, ANDROID_HOME and OKHTTP_JAR can override the default locations. The build only reads the shared dashboard sources.

Install or upgrade with `adb -s SERIAL install --no-incremental -r "android/Iron Maven.apk"`. Use the same signing key for upgrades. Open **Iron Maven** from the launcher. Neither the debugger nor this Mac is needed to reopen it.

### Offline verification

Run these from the project root after building. Replace `emulator-5554` with a test emulator serial. The instrumentation scripts create separate offline app IDs and remove them on exit. They can put the emulator to sleep, wake it, and change its foreground app. Never run them against a phone.

| Command | Coverage |
| --- | --- |
| `bash android/tests/check.sh emulator-5554` | Loads the built APK in the Android runtime to check parsing, MQTT, timestamps and command guards without replacing the installed app. |
| `bash android/tests/cooks.sh emulator-5554` | Checks Off mode, both login dialogs, retention, history after a restart, timer access and demo mode. |
| `bash android/tests/background.sh emulator-5554` | Checks background sampling, screen-off wake lock behavior and recovery after a process restart. |
| `bash android/tests/notifications.sh emulator-5554` | Exercises food, battery, connection and locked-screen timer alerts on API 36. |
| `bash android/tests/targets.sh emulator-5554` | Checks pending changes, confirmation, network failure and timeout rollback. |
| `bash android/tests/views.sh` | Exercises the packaged dashboard at five portrait, landscape and compact sizes in headless Chrome. |

For a connected device, `adb -s SERIAL shell dumpsys activity service local.sweep.monitor/.Monitor` includes sample counts and freshness, without credentials or temperature values.

## Sensor views and chart controls

Tap a temperature row for details. P1 and P2 show five food sensors in report order and external air. The schematic shows approximate positions. The gradient uses the range of available internal readings. Tap a sensor to isolate it or switch between All, Internal and External. Missing values show a dash.

The grill and wired food views share the Ironwood 885 drawing. Drag the three probe markers to approximate their positions during this session. The chamber reference stays fixed. The estimated air map needs at least two fresh air readings and excludes the wired food temperature. The hopper uses the reported pellet percentage.

Pinch the chart to zoom at the midpoint of your fingers. Drag right for earlier readings or left toward the present. The time button resets to the full cook. Tap the chart to expand it. The dashboard starts at 30 minutes and offers All, Ambient and Probes filters. Dashed lines show reported targets. Run `bash android/tests/views.sh` after building to exercise these interactions on the packaged assets.

## Demo cook

Choose **Settings → Start demo cook**. Live monitoring pauses and the dashboard switches to a local grill and two simulated wireless probes. The existing history is kept separate. Use **Demo controls** to pause, change speed (1×, 10×, 30× or 60×), restart from a cold grill or exit. The simulation opens two hours into a cook at 30× speed. Changes to demo targets stay local and demo history is discarded on exit. Switching modes reloads the dashboard and resets view preferences and the demo countdown. A previously scheduled live timer keeps its deadline.
The dashboard and home screen widget share the demo cook. The widget keeps updating when you go Home and labels the readings as a demo. Pause freezes the readings and graph in both views. Tap **⋯ → End demo** on the dashboard or **End demo** in the demo notification to resume previous subscriptions when their sessions are still valid. The demo is kept in memory for the session. Exiting a demo started while Off returns to Off.
