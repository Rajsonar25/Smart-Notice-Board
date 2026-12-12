# ESP32 Firmware (Arduino) - Viva Notes

## Purpose

The ESP32 firmware reads sensors, detects emergencies, and posts data to the backend. It also controls a buzzer and screen relay.

## File

arduino-esp32/SmartNoticeBoardESP32.ino

## Key configuration constants

- DEVICE_ID: unique device name
- BACKEND_URL: server base URL
- IOT_DEVICE_KEY: unique key from the superadmin Setup tab (or shared legacy environment key during migration)
- WIFI_SSID / WIFI_PASSWORD

### Sensor thresholds

- SMOKE_ANALOG_THRESHOLD = 1100
- FIRE_TEMP_THRESHOLD_C = 40.0
- ULTRASONIC_PRESENCE_DISTANCE_CM = 120.0
- SAFE_CLEAR_MS = 10000

### Timing

- POLL_INTERVAL_MS = 1000
- HEARTBEAT_INTERVAL_MS = 1000
- DHT_READ_INTERVAL_MS = 2000
- ULTRASONIC_READ_INTERVAL_MS = 300
- SCREEN_OFF_DELAY_MS = 30000

## Sensor usage

- MQ2: smoke detection
- DHT11: temperature and humidity
- HC-SR04: presence detection

## Emergency detection logic

1. Read smoke, temperature, ultrasonic distance.
2. Compute current emergency type:
   - fire if temperature >= 40C
   - smoke if smoke threshold exceeded
3. Debounce with DEBOUNCE_COUNT (2 readings).
4. If confirmed emergency changes:
   - turn buzzer on
   - send fire event to backend
5. If readings are safe for SAFE_CLEAR_MS, auto-clear.

## Screen control logic

- Screen turns on when presence is detected.
- Screen stays on for SCREEN_OFF_DELAY_MS after last presence.
- Screen also stays on during emergencies.

## Network behavior

- Wi-Fi reconnects if disconnected.
- Posts heartbeat every 1 second to /api/iot/heartbeat.
- Posts fire events to /api/iot/fire-event.

## Viva short answers

- Why debounce? Avoid false triggers due to noisy sensors.
- Why auto-clear? Avoid stuck emergency state after conditions are safe.
- Why send both heartbeat and fire events? Heartbeat is continuous telemetry; fire event is a single emergency trigger.

## Superadmin onboarding

The web dashboard's **Setup** tab can register an ESP32 and generate a unique device key. Enter the actual Wi-Fi settings in the form, then copy the complete firmware sketch with `DEVICE_ID`, `BACKEND_URL`, `IOT_DEVICE_KEY`, `WIFI_SSID`, and `WIFI_PASSWORD` filled in. Wi-Fi settings are used only in the browser to create the sketch; they are not sent to the backend or stored there. The completed sketch contains the device key and Wi-Fi password, so paste it only on a trusted computer and do not share or commit it. The key is shown only once; rotate it from the dashboard if it is lost. Changing Wi-Fi requires reflashing the sketch.

Apply database migration `009_managed_iot_devices.sql` before onboarding devices. Existing devices can continue using the shared `IOT_DEVICE_KEY` while their firmware is migrated.
