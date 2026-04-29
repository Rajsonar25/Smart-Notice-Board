# DHT11 Temperature and Humidity Sensor (Viva Notes)

## Purpose

Measures temperature and humidity to detect abnormal heat (fire indicator).

## Working principle

The DHT11 contains a thermistor (for temperature) and a humidity sensing element.
An internal chip converts these readings into digital data and sends it to the ESP32
over a single-wire protocol when polled.

## How it is used in the code

- Enabled with DHT_ENABLED = true
- Pin: GPIO 4
- Sensor type: DHT11
- Read interval: 2000 ms
- Fire detection threshold: 40.0C

## Output data

- Temperature in Celsius
- Relative humidity in percent

## What triggers fire by temperature

If temperature >= 40C, emergency type becomes "fire".

## Practical notes

- Requires a pull-up resistor on data line (often built-in on module).
- Works at 3.3V.

## Viva short answers

- Why use DHT11? Simple and low cost for temperature monitoring.
- What is the limitation? Lower accuracy compared to DHT22.
