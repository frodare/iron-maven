# P2 Dashboard for Mac

Open **P2 Dashboard.app** in the project folder. This is an unofficial, read-only Wi-Fi client for Apple silicon and macOS 15 or later. It runs separately from the Bluetooth and browser diagnostics. It needs internet access but does not run a web server or require a local broker.

1. Check that your base is online over Wi-Fi and both probes are active. Keep the base alarms enabled.
2. Choose the region of your ThermoMaven account and sign in with email and password. A new sign-in may interrupt the phone app. A separate account with access to the shared thermometer can avoid session conflicts.
3. Wait for a P2 report. Compare the two numbers, their units and changes with the base. The pin button keeps the window above other windows.

The Mac app does not read browser storage. It keeps its session in memory while open and uses the same account session on reconnect. Sign out or quit with Command-Q to clear it. Neither action revokes the cloud session on the provider’s servers.

## Exploring the display

Choose **Preview dashboard with simulated data** for a running demo cook. Exit demo to sign in. The earlier P2 Monitor app remains separate.

## Offline development

Launch either macOS app with its in-process stub providers.

```sh
open -n "P2 Dashboard.app" --args --stub
open -n "Iron Maven.app" --args --stub
```

Choose **Start simulated P2**. To add grill readings, open the grill connection panel, choose **Find simulated grills**, then select either grill. The probes and selected grill publish changing readings every two seconds. Reconnect the P2 or switch grills to exercise the normal connection controls. Stub mode requires no network, credentials, Keychain access, hardware, or separate server.

Edit the fixtures in `StubP2Service` (Live.swift) and `StubGrillService` (WiFire.swift). Tests can inject either provider independently via `Monitor(service:)` and `WiFire(service:)`. The grill checks below also exercise both stub providers without any network setup.

## Dashboard readings

Select Food & target for the main reading with a dashed line at the current setpoint, Internal sensors for up to five color-coded readings per probe, or Food & ambient for the main temperature and air temperature. History starts when you connect, stays in memory through reconnects, and clears on sign-out or a detected new cook. The app retains up to 4,320 observations per probe (about 36 hours at a 30-second report interval). The base battery, Wi-Fi strength, probe batteries, target and elapsed time depend on what the P2 sends.

Finish · P2 uses the remaining seconds reported by the thermometer. Finish · Trend extrapolates recent temperature changes toward the target during an active cook. It needs at least three minutes of rising temperatures and six samples and suppresses estimates for gaps, stalls or erratic changes. The estimate can shift as heating slows. At target means only that the current reading has reached the setpoint.

## What the display means

- The app subscribes to the account topic returned by the cloud and selects the first WT02 device topic from the device list. It never sends a cooking command.
- The cards track probe1 and probe2 by their reported identifiers. Values use tenths of the device scale. A question mark means the login response did not identify the unit.
- Waiting means no usable current value has arrived. A disconnected or docked probe can cause this. Stale means at least 35 seconds elapsed without a fresh reading. Disconnection clears both cards.
- If the device list arrives without a WT02 topic, check the region, model and shared access. If a P2 is found but no report arrives, check that the base has Wi-Fi access and the probes are active. A network blocking outbound TCP 8883 can prevent MQTT from connecting.
- Reconnect requests a new certificate with the current token. If ThermoMaven declines the session, sign out and sign in again. If reporting a problem, share just the status text, never a password, session token, certificate, or private key.

## Verification and rebuild

Run from the project root on an Apple silicon Mac with the Swift command line tools.

```sh
bash mac/build.sh
swiftc mac/Protocol.swift mac/Checks.swift -o /tmp/p2checks && /tmp/p2checks
bash mac/tests/check.sh
```

The app is ad hoc signed for local use. The test script requires Python 3 and OpenSSL. It runs an isolated test build with simulated HTTPS responses, a temporary client identity, and a loopback-only test broker using mutual TLS. It removes the temporary files on exit. The app build excludes the simulated broker and test certificates. The optional demo uses generated in-memory readings only. The preview image is synthetic. Real P2 compatibility still requires a live account test.

Protocol references: [community API client](https://github.com/djiesr/ThermoMaven-ha), [regional MQTT settings](https://github.com/awgneo/thermomaven-control) and [reported MQTT message format](https://github.com/kingchddg901/ha-thermomaven/blob/main/docs/PROTOCOL.md). These are unofficial interfaces and can change.

## Ironwood 885

After signing in to the P2, select **Connect Traeger** and enter your WiFIRE account in the separate sheet. Select the grill if your account has several. **Grill & probes** puts both food temperatures, pit temperature and the stepped grill setpoint on one time axis. The two clouds connect independently. **Manage** lets you switch grills or sign out of WiFIRE. Signing out of the P2 closes both sessions.

The display converts WiFIRE temperatures to the P2 account scale. The pellet gauge requires data from an enabled, connected hopper sensor. Missing information is shown as a dash. The grill header hides readings over two minutes old. History begins when the dashboard receives messages. The account session is kept in memory and may require signing in again when it expires.

The integration follows the [unofficial WiFIRE documentation](https://github.com/bemeek-io/go-traeger/blob/main/docs/api.md). It subscribes passively without sending a status command, so the first report may take time. The demo and programmatic tests use synthetic readings. The connection has not been verified on a physical Ironwood 885.

Run the grill checks from the project root using the same Swift tools as the app.

```sh
swiftc -target arm64-apple-macos15 -D P2_PREVIEW mac/{Live,Protocol,Dashboard,WiFire,GrillPanel,Screen}.swift mac/tests/GrillChecks.swift -o /tmp/p2grillchecks
/tmp/p2grillchecks
bash mac/tests/preview.sh
```

## Iron Maven

Run `bash mac/build-sweep.sh` from the repository root to build the separate Iron Maven.app on Apple Silicon with macOS 15 or newer. Launch with `open "Iron Maven.app" --args --demo` for a running demo cook. For a browser-only preview, open `sweep/index.html`. The browser preview always uses sample data.

Select Exit demo to sign into ThermoMaven. Connect Traeger when prompted or use Connections. Both Remember options start checked. After a successful sign-in, Iron Maven saves that account’s email and password in macOS Keychain, along with the ThermoMaven region. Uncheck Remember before signing in to keep an account session-only. Quit normally to keep saved logins. At the next normal launch Iron Maven signs in to ThermoMaven, then Traeger. If multiple grills are available, choose one in Connections. Demo mode skips automatic sign-in. A local rebuild can cause a new Keychain access prompt.

Use Connections → Sign out & forget both to clear the two saved logins. To clear only the grill login, use Connect or manage Traeger → Sign out and forget Traeger. The initial ThermoMaven sign-in screen also provides Forget both saved logins if automatic sign-in fails.

Gauge names, local targets, trace visibility and timers are session-only. Clearing the local target and applying restores the device value. The app never sends a temperature or cook command. A timer is a visual countdown while the app is open.

Choose a gauge for its history and settings. Click the graph to expand. Home returns to all four gauges. Back to gauge restores the focused settings. Pit average uses the available fresh ambient readings, with span showing the difference between the hottest and coolest. The white dot represents the prior reading approximately 15 minutes ago. ETA extrapolates that change and is only an estimate. Use the device alarms for cooking.

Run `bash mac/tests/sweep.sh` to rebuild and exercise the packaged WebKit UI with local fixtures. Live account access is unnecessary.

## Demo cook

Choose **Connections → Start demo cook**. Live monitoring pauses and the dashboard switches to a local grill and two simulated wireless probes. The existing history is kept separate. Use **Demo controls** to pause, change speed (1×, 10×, 30× or 60×), restart from a cold grill or exit. The simulation opens two hours into a cook at 30× speed. Changes to demo targets stay local and demo history is discarded on exit. Switching modes reloads the dashboard, resetting local timers and view preferences.
