# Iron Maven notification plan

Start with phone and desktop OS alerts on Android, macOS and Linux (Omarchy). Add iPhone in stages. Keep Windows as a future delivery adapter.

## Alerts and proposed defaults

| Alert | When it fires | Example |
| --- | --- | --- |
| Timer finished | A named timer reaches its saved deadline. Alert once per run, with sound. | **Rest timer finished.** |
| Food reached target | A fresh primary food reading reaches an armed goal. Support P1, P2 and the Traeger wired probe when connected. Sound on. | **Brisket reached 203°F.** |
| Food nearing target | A stable estimate enters the lead window. Offer Off, 5, 10 or 15 minutes per probe, with 10 minutes selected when enabled. Send one quiet heads-up per goal. | **Brisket is about 10 minutes from 203°F.** |
| Grill up to temp | During preheat, two consecutive fresh chamber readings spanning at least 30 seconds reach or exceed the confirmed setpoint minus 5°F (about 3°C). Sound on. | **Ironwood is up to temp.** Setpoint 250°F. |
| Low probe battery | A wireless probe reports 20% or less. Alert quietly once, then escalate with sound at 10% or less. If the first report is already critical, send just the critical alert. Rearm after a fresh report of at least 25%. | **P2 battery low · 18%.** |
| Connection lost | An expected device stops reporting during monitoring. Start with 60 seconds since the last P1/P2 report and 3 minutes for the grill. Give an explicit provider disconnect 30 seconds to recover. Sound on for devices in use. | **P2 stopped reporting.** Last update 1 minute ago. |
| Connection restored | Fresh telemetry resumes after a reported outage. Clear the outage indicator and log recovery. Offer an optional quiet OS notification, off by default. | **P2 is reporting again.** |

## During a cook

- **Timers.** Persist the deadline and timer run ID outside the dashboard session. Pause, reset or cancel the OS request when a timer changes. Keep timers running through telemetry outages and when the user stops monitoring. Reconcile missed deadlines on resume, deliver at most once and label late alerts with the original finish time.
- **Food targets.** Use an explicit local goal if set, otherwise use the last device-confirmed target. A new cook or changed goal starts a new cycle. If the food is already above a goal when it is set, show “Already at target” in the app. After a gap, a fresh reading above a previously armed goal can say “Brisket is now at 203°F” and show the report time. The crossing time is unknown.
- **Estimated finish.** Require fresh, rising readings and two successive estimates inside the window. Validate a reported device ETA where available, or fit a recent trend with at least six samples spanning three minutes. Suppress the heads-up for gaps, stalls, erratic readings or a reached goal. If the first stable estimate is inside the window, show the actual estimate. The shared dashboard’s current 15-minute extrapolation needs these checks before driving alerts.
- **Grill readiness.** Use the grill’s own chamber sensor. Pit avg combines several air sensors and changes when contributors drop out. Carry preheat and operating state through the native feeds. Rearm for a new preheat or when a confirmed upward setpoint change puts the grill below the new readiness threshold. Routine temperature swings during a cook leave the original alert closed.
- **Battery and connection.** Treat missing battery values as unknown. Offer an independent base battery toggle when the base reports a level. The wired probe has no independent battery. Distinguish a missing probe, a wired probe unplugged mid-cook, and a provider outage. Group related failures into one notice, such as “ThermoMaven connection lost · P1 and P2 unavailable.” Intentional stop, sign-out, device switch or confirmed docking clears the expectation of reports. A feed that has never reported shows “Waiting for first reading.” Run a watchdog while monitoring so a period of silence can trigger an alert.
- **Controls.** Add **Settings → Notifications** with category toggles, sound preferences and **Send test notification**. Put per-probe controls on the probe screen. Tapping an alert opens its timer, probe, grill or connection settings. Show permission and monitoring status independently and keep a short in-app activity history. Demo cooks preview events in-app using the simulated clock and label them **Demo**.

## Delivery by platform

| Platform | Timers | Alerts from live readings |
| --- | --- | --- |
| **Android** | Schedule through AlarmManager with a receiver independent of the dashboard. Check exact-alarm access where required. Label an inexact fallback as potentially delayed. Verify reboot and force-stop behavior. | Evaluate in the existing Monitor foreground service while it receives telemetry, including with the screen locked. Give alerts their own Android notification channels alongside the quiet Live cook status. Check notification permission. [Alarm scheduling](https://developer.android.com/develop/background-work/services/alarms) · [Notification permission](https://developer.android.com/develop/ui/compose/notifications/notification-permission) |
| **macOS** | Schedule with UserNotifications and verify delivery after quit and across sleep/wake in the packaged app. | Evaluate in the Swift host while running and awake, including with the window hidden. Surface monitoring status when the window closes. [Apple local notifications](https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app) |
| **Linux / Omarchy** | Use saved deadlines in the running app and reconcile on resume. Consider a persistent user-session scheduler if quit-time delivery is needed. | Evaluate in the Python host while running and awake. Use the desktop D-Bus notification service, with an in-app fallback if it’s unavailable. Verify sound and click actions on Omarchy. [Desktop Notifications Specification](https://specifications.freedesktop.org/notification/latest-single/) |
| **iPhone** | Schedule local notifications with UserNotifications once an iOS build exists. | Start with alerts while the app is active. For dependable locked-screen live alerts, plan for an always-on source of readings and a push sender, such as an authorized service or home companion. Confirm concurrent vendor sessions before committing to either. [Apple local notifications](https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app) · [iOS background execution limits](https://developer.apple.com/forums/thread/685525) |
| **Windows** | Deferred. A future adapter can use the same timer and alert definitions. | Deferred. |

## Build order and release checks

1. **Android and macOS.** Move timers out of the dashboard session. Add timer, target reached, battery and connection alerts. Include settings, test delivery and links into the app. Use shared event fixtures across native hosts and persist alert state by cook or monitoring session, device, channel and alert type, with the appropriate timer run, goal revision or outage. Verify that a restart or duplicate report doesn’t replay an alert.
2. **Grill readiness, ETA and Omarchy.** Replay cold starts, overshoot and setpoint changes. Tune ETA against rising, stalled and erratic cook traces before enabling it by default. Bring the same rules to Omarchy and verify the desktop notification service and app fallback in a real session.
3. **iPhone.** Ship local timers and foreground alerts once the iOS app exists. Verify locked-screen live alerts separately. Initial alerts are local to each installation, so two devices monitoring the same cook can both alert. Test concurrent vendor sessions before adding a preferred alert device or cross-device deduplication.

Before release, verify timer edits and cancellation, app backgrounding, lock and sleep, notification denial, reconnect and restart, delayed or duplicate reports, confirmed target edits in °F and °C, missing and critical battery readings, intentional disconnects and provider-wide outages. Verify that tapping opens the correct screen. Keep existing hardware alarms enabled during live testing, especially when the app’s telemetry drops.
