# Ironwood 885 control research

[Open the offline prototype](ironwood.html)

## What the app offers

Traeger's [temperature screenshot](https://support.traeger.com/hc/article_attachments/6503182179611), [timer screenshot](https://support.traeger.com/hc/article_attachments/6503228828443) and [probe screenshots](https://support.traeger.com/hc/article_attachments/40779189497243) show current and target temperatures, timer, probe goals, cooking modes, pellet level and shutdown. The prototype puts these on the same page. Tap the temperature to type a new target. Enter or leaving the field applies it. Keep Warm, resume and shutdown require confirmation. Super Smoke toggles immediately.

The [app guide](https://support.traeger.com/hc/en-us/articles/4407219936795-How-to-Use-the-Traeger-App) also covers account features such as notifications, multiple grills and multiple probe goals. The [controller guide](https://support.traeger.com/hc/en-us/articles/4407213234843-WiFIRE-Controller-Functions) describes local settings and calibration. I found no verified command for remote ignition, calibration, or arbitrary multi-probe cook programs in the command reference below. The prototype assumes an already lit, preheated grill.

## WiFIRE implementation evidence

The [community WiFIRE reference](https://github.com/bemeek-io/go-traeger/blob/main/docs/api.md) describes an authenticated POST to `/things/{thingName}/commands` and device status updates over MQTT. The [Home Assistant integration](https://github.com/sebirdman/hass_traeger) also exposes temperatures, timer and mode switches. These are unofficial interfaces. No request was sent to a grill and compatibility with the specific firmware is unverified.

| Control | Documented command | What to verify in the next fresh device report |
|---|---|---|
| Grill temperature | `11,{temp}` | `set` in device units. The preview uses the Android implementation's 165–500°F range and 5°F steps. |
| Start or replace timer | `12,{seconds}` | Five-digit zero-padded seconds. Check `cook_timer_start`, `cook_timer_end` and completion. |
| Clear timer | `13` | Check that the active interval has cleared. |
| Wired probe alarm | `14,{temp}` | Require a connected probe. Verify `probe_set` and check alarm bounds on hardware. |
| Shutdown | `17` | Check `system_status` for cool-down, then shutdown. Never infer a cold grill from a request. |
| Keep Warm | `18` on, `19` off | Check `keepwarm` and reconcile the reported setpoint when resuming. |
| Super Smoke | `20` on, `21` off | Check feature availability and `smoke`. |
| Refresh | `90` | Request a fresh device report. This is an integration action. |
| Pellet level | Read only | Display the reported level. |

[Super Smoke](https://support.traeger.com/hc/en-us/articles/4407213220507-Super-Smoke) requires preheat and a 165–225°F setpoint. [Keep Warm](https://support.traeger.com/hc/en-us/articles/4407213234843-WiFIRE-Controller-Functions) holds at 165°F on this controller and resumes cooking when turned off. The preview clears Smoke when entering Keep Warm or exceeding 225°F. Verify those transitions against actual reports before live use.

Traeger's [D2 shutdown flow](https://support.traeger.com/hc/en-us/articles/4407213153563-How-to-Shut-Down-Your-Traeger-Pellet-Grill) uses a drag confirmation. This preview uses a confirmation dialog before simulating shutdown. A failed request can revert the display. A shutdown already accepted by the grill cannot be undone by restoring the display.

## Confirmation and rollback

The preview simulates acknowledgments and replays later pending edits over the last confirmed values. Select **Fail next action** and tap a control to see the error path. Normal success is silent. **Restart demo** after a simulated shutdown resets the sample.

Android 0.19 implements grill temperature, wired alarm, Super Smoke, Keep Warm, resume and shutdown. The app checks fresh reports and reconciles pending mode changes against controller updates. The timer remains local. An HTTP success alone does not establish that the grill changed. On timeout, show the last known reading as unconfirmed and refresh. A late report may still supersede it. Avoid automatic retries for shutdown and timers.

## Chamber heat estimate

The map interpolates the two ThermoMaven air readings and the fixed chamber reading with inverse squared distance. The upper-right chamber location comes from the owner's description. Its top-down position is approximate. The wired probe measures food and never affects the air colors. The 242–254°F scale spans the sample readings. Red means warmer within this sample. Three points cannot establish actual hot spots between sensors. Dragging a marker reassigns its existing sample to a location. It does not simulate a new temperature measurement.
