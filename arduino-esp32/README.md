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

1. In the dashboard's **Setup** tab, register the ESP32 and enter the Wi-Fi network name and password it will use.
2. Select **Copy entire firmware sketch**. This creates a device-specific sketch with the device ID, backend URL, unique device key, and Wi-Fi credentials filled in.
3. Open Arduino IDE and paste the copied sketch into a new sketch. Do not upload the repository template with its unfilled placeholders.
4. Install the ESP32 board package and the libraries listed above if needed.
5. Select **Tools > Board > ESP32 Dev Module** or your exact ESP32 board.
6. Connect the ESP32, then select its **Tools > Port**.
7. Verify `BACKEND_URL` uses:
   - Your deployed domain (recommended) → works from anywhere
   - OR your laptop IP (local testing only) → e.g., `http://192.168.1.50:3000`
   - ❌ NOT `localhost` (ESP32 cannot reach the loopback address)
8. Upload the sketch to the ESP32.
9. Open Serial Monitor at 115200 baud.
10. Press the reset button and watch the messages.

The copied sketch contains the Wi-Fi password and unique device key. Use a trusted computer and do not share or commit that sketch. If editing the repository template manually instead, replace all five `__...__` settings at its top before compiling.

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