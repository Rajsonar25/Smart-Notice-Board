# HC-SR04 Ultrasonic Sensor (Viva Notes)

## Purpose

Detects presence near the notice board, used to keep the screen on when someone is nearby.

## Working principle

The HC-SR04 sends a short ultrasonic pulse from the TRIG pin. The ECHO pin goes
HIGH for the time it takes the sound wave to travel to the object and back.
Distance is calculated from this time-of-flight measurement.

## Operating frequency

- Ultrasonic carrier frequency: 40 kHz.

## How it is used in the code

- Enabled with ULTRASONIC_ENABLED = true
- Trigger pin: GPIO 5
- Echo pin: GPIO 18
- Read interval: 300 ms
- Distance threshold: 120 cm
- Timeout: 30000 us

## Detection logic

- If distance <= 120 cm, presenceDetected = true.
- Screen stays on when presence is detected.

## Electrical notes

- Echo pin outputs 5V; use a voltage divider to protect ESP32.

## Viva short answers

- Why ultrasonic? Works in low light and simple to integrate.
- Why 120 cm? Chosen as a practical distance for a person near the board.
