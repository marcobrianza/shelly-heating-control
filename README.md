# Shelly Heating Control v1.4.1

Control two heating zones with one Shelly and two Bluetooth Low Energy (BLE) thermometers. Each zone has its own target temperature and timed overrides.

> [!WARNING]
> **Unresolved memory failure.** A Pro 3 running the field build of 1.4.0 on firmware 2.3.0-beta1 stopped with `out_of_memory`. Both automatic restart attempts were exhausted and both relay outputs were later found off. Version 1.4.1 removes one possible trigger and keeps retrying after a crash. The cause is not confirmed and 1.4.1 has not been tested on a device. Keep independent monitoring and heating protection in place. Do not rely on this build for unattended heating.

## Changes in 1.4.1

- The watchdog sends `HEAD` instead of `GET`, so a large reply or error page no longer enters script memory. The receiving service must accept `HEAD`.
- Heating Guard no longer stops after two restart attempts. It keeps retrying with increasing pauses.

## Changes in 1.4.0

- The Bluetooth scanner filters on configured MAC addresses. Identical packets from the same thermometer within three seconds are skipped.
- Both Auto and timed overrides sample relay state every five seconds. The controller reuses HTTP request settings and response headers.
- After startup, the external heartbeat waits 90 seconds. The console logs temperatures in hundredths of a degree, reading ages in seconds, the second zone’s demand and the last heartbeat result every 30 seconds.

## Optional Heating Guard

Use [HeatingControl.js](HeatingControl.js) in **script slot 1**. Confirm that slot 1 contains this controller and enable **Run on startup**. Then paste [HeatingGuard.js](HeatingGuard.js) into a separate slot, enable **Run on startup** there and start it. Skip Guard if slot 1 belongs to another script.

Guard checks slot 1 every 30 seconds. It requests a restart only after an out-of-memory error when startup is enabled. There is no limit on attempts. After each one it waits at least 10, 20, 40 and then 60 minutes before the next. If the controller ran longer than that pause before failing again, the restart comes at the next check. Six continuous hours of observed operation reset the pauses. To keep a crashed controller stopped, disable its **Run on startup**. Restarting Guard clears its in-memory history and counter. Guard never reboots the device. Restarting the controller clears timed overrides and can turn off both outputs while it waits for fresh temperatures.

Open `/script/2/health` if Guard is in slot 2. Replace 2 with its actual slot number. The JSON reports sampled memory in bytes and restart attempts. The optional `before` array records the last sampled usage, peak usage, shared free memory and minimum sampled free memory before the latest attempt. The `last` field uses seconds since device boot. A start request alone does not confirm recovery. Check both readings and relay states.

![Two zones showing temperature, humidity, battery level and timed controls](panel.jpg)

*Example readings. Living room is waiting for the temperature delay in Auto. Bedroom is running a timed Force ON.*

## Pump controls

In **Auto**, click **Pump OFF** to start a pump now or **Pump ON** to stop it. The zone stays in Auto. For example, you can start heating during the ten-minute countdown. The controller reads the new relay state within five seconds and applies the usual temperature thresholds and delays. Use **Force ON** or **Force OFF** to hold a state for a fixed time.

The button needs a valid local or backup reading and is disabled during an override. The browser sends a single native `Switch.Set` request for the selected relay and refreshes the panel after the controller has sampled the output. If a command is unconfirmed, check the actual output before trying again.


## Why heating control runs locally

**The heating should keep working if the router goes down.** The Shelly receives temperature broadcasts directly, stores settings locally and controls both relays. Once configured, it runs without Wi-Fi, Ethernet, Internet access, a cloud service or a home automation server.

When the network is available, the built-in web panel and [HTTP API](#local-http-api) let you monitor temperatures, change settings and integrate the controller with other systems. For remote access, connect to the LAN through a VPN. If the network goes down, you lose remote access while local regulation continues.

## Which thermometers work?

**Bluetooth Low Energy (BLE) only. This controller does not support Zigbee.** The Shelly listens directly for BTHome temperature broadcasts. The letters “ZB” are part of some product names. The script uses only the Bluetooth radio on those models.

| Thermometer | Display | Test status |
|---|---|---|
| [Shelly BLU H&T Display ZB](https://www.shelly.com/products/shelly-blu-h-t-display-zb) | E-paper | **Tested over BLE** with two units, one per zone |
| [Shelly BLU H&T](https://www.shelly.com/products/shelly-blu-h-t-ivory) | None | Untested. May work over BLE |
| [Shelly BLU H&T ZB](https://www.shelly.com/products/shelly-blu-h-t-zb) | None | Untested. May work over BLE |

In **Settings**, enter each thermometer’s **Bluetooth MAC address**. The script expects a stable BLE address and unencrypted BTHome v2 service data (UUID `FCD2`) with a temperature object (`0x45` or `0x02`). Check for a fresh local reading in each zone before relying on an untested model.

[Official Shelly website](https://www.shelly.com/) · [Shelly technical documentation](https://shelly-api-docs.shelly.cloud/)

**Both thermometers must be within direct BLE range of the Shelly.** This works well when the sensors are nearby because there is no gateway to maintain. Extending the LAN or adding a Wi-Fi access point does not extend Bluetooth coverage. Before relying on the system, put both sensors in their intended locations, close the electrical cabinet and check that each zone repeatedly shows a fresh local reading. If reception is unreliable, reconsider placement or use a system that supports networked sensors.

## Why the reporting interval matters

The [Shelly BLU H&T Display ZB beacon specification](https://shelly-api-docs.shelly.cloud/docs-ble/Devices/BLU_ZB/ht_display/#beacon) lists a **60-second interval**. Each regular BTHome broadcast carries temperature in 0.1 °C steps, relative humidity and battery level, even when the room temperature stays constant. The 0.1 °C step describes encoding resolution. It does not establish measurement accuracy.

| Sensor and power | When the controller could receive a new reading |
|---|---|
| BLU H&T Display ZB on battery | Every minute under good BLE reception, even at a steady temperature. |
| H&T Gen3 on battery (Wi-Fi) | Normally measures every minute. A temperature change of at least 0.5 °C at the most sensitive setting, or a humidity trigger, can prompt a report. After sending, it sleeps for 5 minutes. With no trigger it reports every 2 hours. |
| H&T Gen3 on USB (Wi-Fi) | Measures and reports every 5 minutes regardless of change. |

The Wi-Fi rows are a comparison only. See Shelly’s [H&T Gen3 reporting schedule](https://www.shelly.com/products/shelly-h-t-gen3-matte-black) and [temperature threshold settings](https://www.shelly.com/blogs/documentation/shelly-h-t-gen3-web-interface-guide). On battery, a 0.2 °C change can refresh the display while the minimum temperature trigger for a network report is 0.5 °C.

For a Wi-Fi design that needs regular updates even for changes smaller than 0.5 °C, keep the Gen3 connected to USB power. A change from 20.0 °C to 19.8 °C can appear in the next scheduled report if it persists. USB requires a power cable at each sensor. Battery operation can also report small changes when another trigger fires or the two-hour report is due.

**Example.** With a 20.0 °C target and ±0.2 °C hysteresis, a fall from the last reported 20.0 °C to 19.8 °C reaches the heating threshold. That change alone would not trigger a battery-powered H&T Gen3 report. The next received BLE reading at 19.8 °C lets the controller start its 10-minute confirmation timer. About ten broadcasts are expected during that delay. The script measures elapsed time and does not count packets.

Regular broadcasts also help distinguish a stable room from a silent sensor. **Last local reading** shows time since reception. In one check on the installed Pro 3, consecutive recorded readings were 120 seconds apart in one zone and 121 seconds apart in the other. This single observation illustrates why a 60-second broadcast interval cannot guarantee a fresh reading every minute. Check reception with the cabinet closed and allow for missed packets when choosing the sensor timeout.

**Why a 15-minute timeout?** At one broadcast per minute, each thermometer has roughly 15 chances to be heard before its reading expires. A single missed packet usually just delays the next update. Each valid temperature refreshes that sensor’s timer. The script checks elapsed time since the last valid temperature, so it never needs to count lost packets. Interference or poor placement can affect several transmissions in a row or both sensors together.

In Auto, once both sensors have been confirmed, losing one for 15 minutes puts its zone in **Backup** using the other fresh thermometer and its own target. **Emergency** cycling starts only when neither thermometer has provided a valid temperature in the last 15 minutes. A valid reading restores temperature control. The timeout is configurable.

## What the fallback can and cannot do

In Auto, once both sensors have reported valid temperatures, the controller can handle missing readings in two ways.

- **One sensor times out.** Both zones use the remaining thermometer with their own targets. A colder room can keep a warmer room heating longer than necessary.
- **Both sensors time out.** The default emergency cycle requests heat for 60 minutes, then pauses for 60 minutes. This repeats without temperature feedback until a reading returns. The timings are configurable.

Each zone resumes using its own sensor when fresh readings return. This provides limited sensor redundancy. Both zones still depend on the same Shelly, BLE receiver, running script and power supply. See [Automatic operation](#automatic-operation) for startup behavior and override priority.

> [!WARNING]
> This custom software is provided as is, without warranty. It does not guarantee uninterrupted heating, a safe room temperature or any limit on energy use or cost. A failed sensor, a stuck relay or an unsuitable fallback schedule can leave heating on for extended periods or allow a room to freeze. Keep independent equipment protections in place, test failure scenarios and monitor actual energy use before leaving the installation unattended.

**Hardware tested** · [Shelly Pro 3](https://www.shelly.com/it/products/shelly-pro-3) running firmware 2.3.0-beta1. The installed version used two Shelly BLU H&T Display ZB thermometers over BLE. This distribution starts with blank sensor addresses. Other models, including Pro 2, are unverified. They need two switch outputs, BLE scanning, native BTHome decoding, Script.storage and HTTPServer.

## Quick start

1. Read [Installation and maintenance](#installation-and-maintenance) first. **Starting the script can switch O1 and O2 off immediately.** Test with loads isolated.
2. Open [HeatingControl.js](HeatingControl.js), copy the complete file into one Shelly script slot, save and run it. The panel is embedded.
3. For an example device at `192.168.1.50` and script slot `1`, open `http://192.168.1.50/script/1/heat`. Substitute your own LAN address and slot ID.
4. In Settings, save each sensor MAC separately. Wait for a fresh local temperature on both cards. Set the two targets, verify relay behavior and enable Run on startup.

[Daily controls](#everyday-use) · [Manual operation](#stopping-the-script-and-using-manual-control) · [Fallback behavior](#automatic-operation) · [External relays](#how-the-circulators-and-heat-demand-work) · [HTTP API](#local-http-api) · [Tests](#tests)

## Everyday use

| Mode | What happens when you select it |
|---|---|
| Auto | Cancels any override and resumes temperature control. |
| Force ON | Requests an immediate ON until the selected duration expires. |
| Force OFF | Requests an immediate OFF for the selected duration. |

Choose **Override duration** before clicking a force button. Mode changes need no **Save**. Both overrides return to Auto without changing the target. Saving a target leaves the current mode in place.

**Humidity** and **Battery** show percentages from the thermometer assigned to that zone. Each value expires independently after the sensor timeout. A dash means missing or expired data. A battery below 15% appears in red. Even when the other zone supplies a backup temperature, these two readings stay local. Neither affects heating.

The blue button with a check mark shows the mode confirmed by the controller. **Pump ON** and **Pump OFF** show the current relay state. Auto can have either relay state. Relay 0 is software switch:0 on physical output O1. Relay 1 is switch:1 on O2. The O stands for output. A blue Save button indicates a pending edit only.

Open **http://DEVICE-IP/script/ID/heat** without a trailing slash. ID is the numeric script slot. Reload any page left open during an update.

| Panel | HTTP zone | Relay | Source | Default target |
|---|---|---|---|---|
| Zone 1 | 0 | O1 / switch:0 | BLE MAC 1 | 18.0 °C |
| Zone 2 | 1 | O2 / switch:1 | BLE MAC 2 | 20.0 °C |

1. To change a target, edit its value and press **Save** just to its right. Each button is grey and disabled when the value matches the device. It turns blue when the value changes. Restoring the original value turns it grey again.
2. To replace a thermometer, expand **Settings**, edit **BLE MAC 1** or **BLE MAC 2** and press the adjacent **Save**. Use two different addresses. Check the Local sensor indicator and recent reading for that zone. Each delay, timeout and hysteresis value also has its own button.
3. Only the selected field is saved. Other blue buttons indicate pending drafts. Pressing Enter in an input, moving focus or closing Settings does not save. Reload to discard drafts. The panel sends a complete configuration based on the latest snapshot with only the selected field changed. In a conflict check the latest values before retrying.
4. In Settings each name is beside its BLE address. Defaults are Zone 1 and Zone 2. Type up to 24 characters and press the Save next to the name. The name is stored on the device for every browser. Clear the name and save to restore the default. Changing a label never changes relay or sensor assignments.
5. To override one zone, select **Override duration** below the two Force buttons first. Press **Force ON** or **Force OFF**. The command applies immediately, even during setup or sensor loss. Changing the duration alone does not change an active override. Press the command again to restart it. **Auto** cancels the override. Neither command changes the target. Manual commands from the API have the same effect as panel commands. The latest accepted command wins for that zone.
6. The visible panel polls every ten seconds and refreshes on return. Automatic mode samples physical outputs every five seconds and refreshes after commands. Pump on/off reports the relay output. Neither motor rotation nor water flow is measured. An OFFLINE warning means displayed values are stale. A browser disconnect does not cancel an override.

## Stopping the script and using manual control

- Closing the panel has no effect on heating. The Shelly runs the program locally.
- In the native Shelly web interface, Scripts → Stop ends thermostat decisions, sensor updates, emergency cycling and override countdowns. The custom panel and its HTTP commands become unavailable. Stop does not send an OFF command. An output that is ON can remain ON indefinitely, even past the original override deadline.
- For manual operation open the device IP without the script path, go to Home, check both output indicators and set each output explicitly. Relay 0 is O1 and Relay 1 is O2. Other inputs, timers, schedules or automations may still change the outputs. Stopping a script is not electrical isolation.
- Run on startup is independent of the current running state. If enabled, the script can start again after a device reboot. For extended manual operation stop the script and disable Run on startup. Re-enable that option and press Run to restore automatic control. At power-up the device also applies each output's own startup settings.
- Starting the script clears overrides, starts both zones in Auto and resets the delay timers. Without fresh readings this controller can command both outputs OFF before sensor data returns. If one sensor responds first the other confirmed zone can initially use backup. Check the panel after startup.

## Automatic operation

With the default ±0.2 °C band and 10 minute delay, Zone 1 turns on at or below 17.8 °C and off at or above 18.2 °C. Zone 2 uses 19.8 °C and 20.2 °C. The condition must hold for the entire delay. The last valid reading is held until updated or stale. Re-entering the band resets the timer. Inside the band the relay keeps its current state, including after an override. A source change or return to Auto restarts the threshold check. This delay is not a separate minimum runtime.

| State | Behavior in Auto |
|---|---|
| Setup / unconfirmed | Output off until the configured MAC has provided its first valid temperature. A typo cannot by itself start the emergency cycle for a new address. |
| Local sensor | The zone uses its own sensor. Last local reading is the elapsed time since the last valid temperature in this script session. |
| Backup | A previously confirmed zone uses the other fresh sensor with its own target. This may happen immediately after a restart. |
| Waiting | If neither sensor is fresh after a restart, confirmed zones wait with outputs off during the initial timeout. |
| Emergency | After both sensors go stale, confirmed zones cycle ON for 60 minutes and OFF for 60 minutes, starting ON. Overrides take priority. The emergency clock continues during an override. |

A fresh local reading restores local control. The BLE timeout defaults to 15 minutes. Choose a value longer than typical packet gaps. Adjust run and off times for the installation. These choices do not provide frost, overtemperature or flow protection.

## How the circulators and heat demand work

### Existing installation

The Shelly was added to an existing relay panel. The original wiring already handled the heat pump's heating request, so the controller uses only two outputs.

| Shelly output | What it controls |
|---|---|
| O1 (Relay 0) | External relay coil for the Zone 1 circulator |
| O2 (Relay 1) | External relay coil for the Zone 2 circulator |
| O3 (Relay 2) | Unused by this script |

When a zone calls for heat, its Shelly output energizes an external relay coil. The external relay contacts switch power to the circulator. A second coil wired in parallel with the zone relay coil operates the heat-demand circuit. The existing wiring keeps the request active while either zone calls for heat. If both zones are active and one stops, the other keeps the request active.

**Pump on** and the API field `output: true` indicate that the Shelly output is on. The controller has no feedback from the external contacts, circulator motor, water flow or heat pump compressor. The heat pump decides when to run in response to the request.

### Two possible uses for O3

This installation leaves heat demand to the external relays. To add a third independent zone, extend the script with a third thermometer, target, timers and controls for O3. Alternatively, keep two zones and dedicate O3 to heat demand as shown below. Both designs require code and wiring changes. The current script never commands O3.

### Alternative design with a third output

In a different installation, O1 and O2 could control the two circulators and O3 could close a compatible heat-demand input on the heat pump. A modified controller would combine the two zone output states using logical OR.

| O1 | O2 | Heat demand | Proposed O3 contact |
|---|---|---|---|
| Off | Off | No | Open |
| On | Off | Yes | Closed |
| Off | On | Yes | Closed |
| On | On | Yes | Closed |

**This alternative is not implemented.** The current script never commands O3. It has no setting to enable this feature. A three-output version would need to account for manual changes, overrides, startup and script shutdown. The table describes control logic only. The installer must verify the heat pump's input requirements and any flow or timing interlocks.

## Installation and maintenance

Install only one script. An existing valid settings record in the same slot takes precedence over source defaults.

1. Isolate loads during commissioning. Starting the controller can switch O1 and O2 off immediately. It never commands O3. Check wiring, load ratings, hardware protections, input bindings, schedules and auto timers with the installer. Remove conflicting control logic. This design assumes ON requests circulation and external relays handle heat demand.
2. In Scripts, paste the complete JS into a single slot, save and run. The web page is embedded. The device serves it in small parts. No separate web hosting, BLE pairing, MQTT broker or Internet connection is required. Use unencrypted BTHome v2 temperature advertisements with service FCD2 and object 0x02 or 0x45. Wi-Fi-only thermometers are unsupported.
3. Open the panel, configure the addresses if needed and verify both readings. With loads isolated, test the corresponding relay indicator for each override and return to Auto. Verify loss and recovery, restore intended settings, then enable Run on startup. A script stop or crash does not guarantee that energized relays turn off.
4. Save a copy of the configuration before maintenance. Update code in the same slot. Stopping resets timers and overrides. Script.storage holds heating1 (settings JSON), seen0 and seen1 (confirmed MACs). Removing the slot or factory resetting the device clears these records. Fresh temperatures are required after restart.

## Local HTTP API

Use a trusted LAN or an authorized VPN with routing to the device. Do not expose the HTTP control endpoint directly to the Internet. Device authentication applies when enabled. The custom header is not a password. The panel provides control as well as status. A QR code for the panel does not grant network access or provide read-only permissions.

| Method | Path | Result |
|---|---|---|
| GET | /script/ID/heat | English control panel. The p query parameter is reserved for internal page loading. |
| GET | /script/ID/status | Current JSON snapshot with settings, both zones and BLE state. |
| POST | /script/ID/control | Change an override or full configuration. Returns a JSON snapshot on success. |

### Terminal examples

Use macOS Terminal or a POSIX shell. Replace the example IP and script ID, then set BASE once. If authentication is enabled add `--digest -u admin` to curl commands and enter the password when prompted. Read-only example first.

```sh
BASE='http://192.168.1.50/script/1'
curl -fsS "$BASE/status" | python3 -m json.tool
```

Define the helper below. It does not send anything until called.

```sh
heating_command() {
  curl -sS --fail-with-body -H 'Content-Type: application/json' \
    -H 'X-Heating: 1' --data "$1" "$BASE/control"
}
```

Run only the command you intend. These commands operate real outputs.

**Zone 1 on for two hours**

```sh
heating_command '{"zone":0,"mode":"on","duration":7200}'
```

**Zone 1 off for 30 minutes**

```sh
heating_command '{"zone":0,"mode":"off","duration":1800}'
```

**Return Zone 1 to Auto**

```sh
heating_command '{"zone":0,"mode":"auto"}'
```

**Zone 2 off for one hour**

```sh
heating_command '{"zone":1,"mode":"off","duration":3600}'
```

**Return Zone 2 to Auto**

```sh
heating_command '{"zone":1,"mode":"auto"}'
```

Duration is an integer from 1 to 86400 seconds, required for on/off. A successful response means the command was accepted. Relay switching is asynchronous. Check GET status again after two seconds before assuming success. Avoid blind retries, which restart the override.

### Reading JSON

| Field | Meaning |
|---|---|
| ready, fault, ble | Valid configuration loaded, storage warning, scanner running. Scanner activity alone does not confirm a temperature. |
| rev | Revision for this script run. Fetch a fresh revision after restart. |
| cfg.names | Two local display names. Keep these when editing a full configuration. |
| cfg.mac, cfg.target | Two MAC addresses and targets in tenths of °C, e.g. [180,200]. |
| cfg.band, cfg.delay | Symmetric offset in tenths of °C and delay in minutes. |
| cfg.timeout, cfg.run, cfg.rest | Sensor timeout, emergency ON and OFF times in minutes. |
| zones[i].temp, age | Last local reading in hundredths of °C and age in seconds. Null means no reading yet. A stale local reading can remain in the snapshot. |
| zones[i].humidity, zones[i].battery | Relative humidity and remaining battery in percent (0–100), or null when unavailable. Zero is a valid reading. |
| source | 0 or 1 identifies the thermometer used. Read zones[source].temp / 100 only when source is 0 or 1. Negative values mean unconfirmed (-4), setup (-3), waiting (-2) or emergency (-1). |
| mode, action, left, total | auto/on/off, current action and remaining/total countdown seconds. For a manual command left is the override time remaining. |
| output, want, busy, error | Last reported relay state, requested state, command pending and relay error. |
| rx, since, phase, until, next | Internal uptime counters in seconds, not calendar timestamps. Prefer age and left. Old duration and until may remain in Auto. |

For example, if Zone 2 reports source 0, Zone 2 is using Zone 1. A temp of 1670 in zones[0] means 16.70 °C. A null temp in zones[1] is consistent with that backup state.

### Updating persistent settings

Prefer the panel for routine changes. For external configuration, GET status, copy its complete cfg and rev, change only intended values and POST the object containing those two fields. Never send a partial cfg. The example below requires jq and prepares a Zone 1 target of 18.5 °C while preserving all other values. Review the payload before sending.

```sh
payload=$(curl -fsS "$BASE/status" | jq -ce '{rev,cfg} | .cfg.target[0]=185')
printf '%s\n' "$payload"
```

To apply the reviewed change, run `heating_command "$payload"`. Targets accept 50–300, band 1–20, delay 0–60, timeout 1–120 and run/rest 1–240, all integers. Use lowercase colon-separated MACs in API requests.

| HTTP status | What to check |
|---|---|
| 400 | Invalid JSON, unsupported values, missing fields or storage exception. |
| 401 / 403 | Device credentials, POST method and X-Heating header. |
| 404 | Check slot ID, script running state and path. |
| 409 | Another client saved settings. Fetch again before editing. |
| 500 | Storage verification failed. Check device status and saved values. |

## Tests

Run `node test.cjs` with Node.js 22 or later. No npm dependencies are required. The tests execute the controller against simulated BLE data, a clock, stored settings and relay outputs. They also check the panel bindings, independent edits and all six zone/mode combinations. They do not verify physical wiring, BLE range or firmware memory limits.

## Sharing and troubleshooting

When reporting an issue, include the Shelly model, firmware, the action you took and what appeared on the panel. Remove MAC addresses, local addresses and room names from status snapshots before posting. No credentials or external services are required by the script.

## Watchdog

Open Settings and scroll to Watchdog. Enter a complete HTTP or HTTPS URL. After a restart the first heartbeat is delayed by 90 seconds. Saving the watchdog settings sends a HEAD request when configured and ready, then every 5 minutes by default. Request timeout is in seconds (default 5). Configure missed-ping alerts separately on the receiving service, for example after 15 minutes. The service must accept HEAD requests. If it replies 405, Last failure shows HTTP 405 and the ping may not be counted. Prefer a 204 response and avoid redirects. Plain HTTP exposes the URL in transit. Use a dedicated heartbeat URL without account credentials. Opening Settings shows the saved URL. Anyone with panel access can read it. The regular status response omits it. Last success (HTTP 2xx) and last failure are tracked separately in RAM, with the browser’s local date and time or device uptime if the clock is unavailable. Restarting the script or changing the URL clears both entries. Clear it and save to disable. The watchdog reports loop activity, not pump rotation or sensor health.

The dashboard is gzip-compressed at build time and decoded in the browser using DecompressionStream. Edit controller.txt and panel.html, then run node build.cjs, node test.cjs, node soak.cjs, node watchdog.cjs, node pump.cjs, node filter.cjs and node guard.cjs.
