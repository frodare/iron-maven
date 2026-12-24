# One dashboard across Mac, Omarchy and phones

## Proposed direction

Use Tauri 2 for a small proof of concept on Apple silicon, x86-64 Omarchy and Android. Add an iOS build on macOS once the first three work. Keep the current SwiftUI app running as the reference until the replacement matches it. Neither framework is currently part of this repository.

### What can be shared

- A responsive web UI for graphing, readouts, timers and sensor details. Extract the chosen design into typed components and keep the same model for wide and narrow layouts. Phone preview approximates width only.
- A Rust library for the two independent account sessions, HTTPS calls, direct certificate-authenticated MQTT for the P2, MQTT over secure WebSockets for WiFIRE, device selection, unit normalization, stale readings and reconnects. Verify TLS and certificate import on every target before selecting dependencies. Use the existing Swift protocol code and test fixtures as references. Expose only the operations and sanitized data needed by the local UI.
- A local event history keyed by cook, probe and timestamp. Preserve the reported main temperature separately from sensor arrays. Store absent sensors as missing. If an ambient sensor drops out, show the number contributing to the mean and mark the gap. Do not silently average stale readings. Keep cook timers as absolute deadlines and recompute on resume.
- Each installation connects independently to vendor clouds. No server of our own is needed for foreground monitoring. History and timer syncing between installations are separate features. Test concurrent phone and Mac sessions before assuming both accounts allow them.

### Platform work

- Mac and iOS use Xcode for the mobile build and signing. Use Android Studio, SDK and NDK for Android. Build the Linux package on Linux and test WebKitGTK under Hyprland, including scaling and pinning.
- Handle credential storage, lifecycle, notifications and window features per OS. Start with memory-only logins. Never commit tokens, keys or certificates. Keep hardware writes out of the preview. Distinguish a local food goal from a device target.
- Verify foreground readings on devices, then test screen lock, network changes, reconnects and process termination. Mobile operating systems can suspend the connection. A scheduled timer notification can be local. A temperature alert requires fresh measurements. Keep vendor and base alarms available until background behavior is proven.

### First milestone

Replay saved synthetic readings on desktop and Android from the same UI bundle. Compare against the Mac app. Then prove a read-only P2 and WiFIRE stream on both. Validate a third food reading only when a Traeger wired probe is connected. Test unit conversion, missing batteries, pellets and sensor changes. Add iPhone device tests before promising parity.

### Alternative

Flutter is viable if the preference is for Dart and Flutter widgets. It requires a new rendering implementation for this HTML/CSS/SVG interface. Flutter lists Ubuntu and Debian for Linux deployment, so Omarchy would need specific compatibility testing. Avoid maintaining both a Tauri and Flutter UI for these four targets.

## References

- [Tauri 2 platform and frontend support](https://v2.tauri.app/blog/tauri-20/)
- [Tauri build prerequisites](https://v2.tauri.app/start/prerequisites/)
- [Flutter overview](https://docs.flutter.dev/resources/faq) and [supported deployment platforms](https://docs.flutter.dev/reference/supported-platforms)
- [Apple background execution](https://developer.apple.com/documentation/xcode/configuring-background-execution-modes)
- [Android foreground service limitations](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start)
