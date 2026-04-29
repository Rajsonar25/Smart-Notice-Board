# ESP32 Agent

This folder contains the ESP32 firmware for the Smart Notice Board.
It keeps the same backend pipeline as the original device agent:
- heartbeat posts to `/api/iot/heartbeat`
- emergency posts to `/api/iot/fire-event`
- optional buzzer output
- optional display relay control

## Hardware you need

Minimum parts:
- 1 ESP32 development board with Wi-Fi
- 1 MQ2 smoke/gas sensor module
- 1 DHT11 or DHT22 temperature and humidity sensor
- 1 ultrasonic sensor, such as HC-SR04 or a 3.3V-safe equivalent
- 1 buzzer
- jumper wires and a breadboard
- a 5V power supply with enough current for the sensors
- a USB cable for flashing the ESP32

Optional parts:
- 1 relay module or MOSFET switch if you want the ESP32 to control the display power
- level shifting or a voltage divider for any 5V sensor output that reaches the ESP32

## Simple pin map

A simple starting point is:
- DHT11: GPIO 4
- MQ2 analog output: GPIO 34
- HC-SR04 trigger: GPIO 5
- HC-SR04 echo: GPIO 18
- Buzzer: GPIO 23
- Display relay: GPIO 26

Notes:
- ESP32 pins are 3.3V logic only.
- Do not connect a 5V echo pin directly to the ESP32.
- If your smoke sensor or ultrasonic module outputs 5V, add level shifting or a voltage divider.
- If your MQ2 or ultrasonic module outputs 5V, add level shifting or a voltage divider.

## Setup steps

1. Install MicroPython on the ESP32.
2. Plug the ESP32 into your laptop with the data cable.
3. Open Thonny or another MicroPython editor and select the ESP32 serial port.
4. Open `main.py`.
5. Edit these values near the top of the file:
	- `WIFI_SSID` to your Wi-Fi name
	- `WIFI_PASSWORD` to your Wi-Fi password
	- `DEVICE_ID` to something like `esp32-node-01`
	- `BACKEND_URL` to your laptop IP, for example `http://192.168.1.50:3000`
	- `SMOKE_INPUT_TYPE` to `analog` for MQ2 AO
	- `SMOKE_PIN`, `DHT_PIN`, `ULTRASONIC_TRIGGER_PIN`, `ULTRASONIC_ECHO_PIN`, `BUZZER_PIN`
6. Keep `SCREEN_ENABLED = False` for the first test if you are not using a relay yet.
7. Make sure the wiring matches the pin map above.
8. Save the file as `main.py` on the ESP32 board.
9. Open the serial monitor and reset the board.
10. Check that the board prints Wi-Fi connected and starts sending heartbeat data.
11. Open the admin web app on your laptop and confirm the ESP32 appears in the dashboard.
12. After the first test works, add the relay and fine-tune the sensor thresholds.

Important:
- Do not use `localhost` in `BACKEND_URL` on the ESP32.
- Use your laptop's LAN IP address or a deployed backend URL.
- If your laptop IP changes, update `BACKEND_URL` again.

## What to edit first

At the top of `main.py`, change these values first:
- `WIFI_SSID`
- `WIFI_PASSWORD`
- `BACKEND_URL`
- `DEVICE_ID`
- `SMOKE_INPUT_TYPE`
- the pin numbers
- `BACKEND_URL` if you are running the backend on your laptop

If you do not want screen power control yet, set `SCREEN_ENABLED = False`.

## Keeping it simple

For the first test, use only:
- DHT sensor
- smoke sensor
- buzzer

Add the ultrasonic sensor and display relay after the basic pipeline works.
