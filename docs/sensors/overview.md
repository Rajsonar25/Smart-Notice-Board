# Sensors and Equipment Overview (Viva Notes)

## List of hardware used

- ESP32 Dev Module
- DHT11 temperature/humidity sensor
- MQ2 smoke/gas sensor (analog output)
- HC-SR04 ultrasonic distance sensor
- Buzzer
- Relay module for screen power

## How each part is used

- ESP32: main controller with Wi-Fi
- DHT11: detects high temperature (fire indicator)
- MQ2: detects smoke/gas via analog level
- HC-SR04: detects human presence near the board
- Buzzer: audible alert during emergency
- Relay: turns display screen on/off based on presence

## Wiring summary (default pins)

- DHT11 data pin: GPIO 4
- MQ2 analog output: GPIO 34
- HC-SR04 trigger: GPIO 5
- HC-SR04 echo: GPIO 18
- Buzzer: GPIO 23
- Relay: GPIO 26

## Safety notes

- ESP32 is 3.3V logic only.
- MQ2 and HC-SR04 may output 5V; use a voltage divider for ESP32 inputs.
- Do not power sensors directly from GPIO pins.
