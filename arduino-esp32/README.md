# Arduino IDE Setup for ESP32

Use this folder if you want to compile the Smart Notice Board firmware in Arduino IDE instead of MicroPython.

## What this sketch does

- Connects the ESP32 to Wi-Fi
- Reads DHT11 temperature and humidity
- Reads MQ2 smoke/gas sensor analog output
- Reads HC-SR04 distance
- Drives a buzzer
- Posts heartbeat and emergency events to your backend

## Before you start

Install these from Arduino IDE:
- ESP32 board package by Espressif Systems
- DHT sensor library by Adafruit
- Adafruit Unified Sensor library

## First setup steps

1. Open Arduino IDE.
2. Install the ESP32 board package if needed.
3. Select **Tools > Board > ESP32 Dev Module** or your exact ESP32 board.
4. Select the correct **Tools > Port** for your ESP32.
5. Open [SmartNoticeBoardESP32.ino](SmartNoticeBoardESP32.ino).
6. Edit these values at the top:
   - `WIFI_SSID`
   - `WIFI_PASSWORD`
   - `BACKEND_URL` → Use your **deployed backend URL** (e.g., `https://your-app.azurewebsites.net`)
   - `IOT_DEVICE_KEY` → Copy from your deployed backend's environment
   - `DEVICE_ID` if needed
   - any pin numbers if your wiring is different
7. **Important:** `BACKEND_URL` must be:
   - Your deployed domain (recommended) → works from anywhere
   - OR your laptop IP (local testing only) → e.g., `http://192.168.1.50:3000`
   - ❌ NOT `localhost` (ESP32 cannot reach the loopback address)
8. Upload the sketch to the ESP32.
9. Open Serial Monitor at 115200 baud.
10. Press the reset button and watch the messages.

## Important wiring rules

- ESP32 GPIO is 3.3V only.
- MQ2 AO should go through a voltage divider if it can reach 5V.
- HC-SR04 ECHO must go through a voltage divider.
- DHT11 can go to 3.3V.

## Suggested first test

Start with:
- ESP32
- DHT11
- MQ2
- HC-SR04
- no relay
- no buzzer if you want to reduce wiring problems

Once the sketch uploads and the serial output looks good, connect the buzzer and relay.