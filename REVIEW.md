# Iron Maven 0.38 review

The review covered the Android app, the shared dashboard, the Mac and Linux integrations, the build scripts and the tests. I reviewed each area separately, checked suspected issues against the source and tested the fixes with simulated inputs. The earlier browser experiments received protocol checks. The concept artwork and historical prototypes are outside the shipping app.

## Findings and fixes

| Area | Finding | Change and verification |
| --- | --- | --- |
| Device control | A delayed report could change the online state or command preview while the chart still showed the newer sample. | Android checks report order separately for each provider before updating state. Equal-time disconnects take precedence. Tests cover stale, duplicate and future reports and recovery. |
| Device control | Target and mode guards interpreted controller flags differently. A boolean Keep Warm value or invalid temperature could leave controls available. | Both paths validate the controller and temperatures together. Runtime tests cover Keep Warm, invalid readings, units, bounds, cook identity and shutdown. |
| Security | Android and Linux accepted signed broker addresses across the entire AWS domain. Desktop dashboard message handlers accepted a wider set of pages than the app loads. | Restricted broker addresses to the expected secure IoT route. Restricted desktop navigation and bridge calls to the dashboard. Android, Python and Mac checks cover valid and rejected inputs. |
| Lifecycle | A renderer loss could terminate the dashboard. An alert opened during startup could be consumed before the service loaded the cook. | Recreate a failed dashboard and defer alert navigation until ready. Cold launches and restored history passed. The tests did not inject a renderer crash. |
| Alerts | An armed target could carry into a new cook. A provider outage could suppress a missing-channel alert after partial recovery. | Clear target state for new cooks and docked probes. Reevaluate channel loss after the provider returns. The emulator exercised target crossings, duplicate messages, battery alerts and provider loss. |
| Design | A fixed grill model could misidentify a linked grill. Forgetting both accounts was a single tap. Ending a cook hid its independent timer. | Show the selected name in controls, require confirmation to forget accounts, and keep the timer accessible while Off. Verified the confirmation dialog and tested timer placement. |
| Code quality | Malformed optional Linux report fields could interrupt UI updates. A failed archive operation could permit a second start attempt. | Normalize optional fields and guard new cook creation until the prior cook is archived. Python tests exercise malformed data. Archive storage failure was reviewed in code only. |
| Modularity | Four Android suites duplicated build and install steps. A source rewrite at build time changed the chart clock. | Centralized fixture packaging and cleanup. Moved the chart clock choice into the dashboard. All four suites and five viewport sizes passed. |
| QA | Three test scripts replaced the regular app, and one cleared its data. The runtime checks could use a previously installed APK. | Use separate fixture IDs without Internet access, verify the package before installation and run parser tests against the just-built APK. The existing emulator installation was preserved. |

## Verification and limits

- Android 0.38 uses the existing application ID and local debug signing key. APK verification passed. A clean API 36 emulator upgraded from 0.37, reopened from a stopped process and displayed the Off screen and Settings. The separate background fixture resumed sampling after restart.
- The Pixel 7 upgraded in place from 0.37 over wireless ADB. The launcher started the app twice with different process IDs and a ready service. Monitoring was off for the stop and relaunch. The phone was locked during the check.
- Browser decoder and session tests passed. Mac protocol, loopback TLS, provider simulation, Keychain and WebKit interaction tests passed. Linux parser tests, Python compilation and installation into a temporary home passed. The Linux graphical session and keyring were not run on Omarchy.
- Source and local Git history were checked for common credential patterns and private keys. Matches included synthetic fixtures and fixed vendor protocol values. Keep personal accounts, signing material, device logs and local build outputs out of Git.
- No commands were sent to a physical grill or thermometer. Live provider interoperability and physical controller behavior remain unverified. Demo state is in memory. Active live cooks can restore saved accounts on reopen.
