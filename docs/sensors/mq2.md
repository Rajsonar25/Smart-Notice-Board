# MQ2 Smoke/Gas Sensor (Viva Notes)

## Purpose

Detects smoke and flammable gases. Used as a primary fire/smoke indicator.

## Working principle

The MQ2 uses a heated tin dioxide (SnO2) sensing element. When smoke or gas is
present, the sensor's resistance changes. The module outputs an analog voltage
that rises or falls based on concentration. The ESP32 reads this analog voltage
and compares it to a threshold.

## Gases detected (typical)

- Smoke
- LPG (liquefied petroleum gas)
- Propane
- Methane
- Hydrogen
- Alcohol vapor
- Carbon monoxide (CO)

## How it is used in the code

- Enabled with SMOKE_ENABLED = true
- Analog mode enabled: SMOKE_INPUT_ANALOG = true
- Pin: GPIO 34 (ADC)
- Threshold: SMOKE_ANALOG_THRESHOLD = 1100 (0 to 4095)

## Detection logic

- If analog reading >= 1100, smokeDetected = true.
- Emergency type becomes "smoke" if temperature is not already in fire range.

## Electrical notes

- MQ2 output can be 5V on some modules.
- Use a voltage divider to bring output to 3.3V for ESP32 ADC.

## Viva short answers

- Why analog mode? Provides sensitivity tuning with threshold.
- Why threshold 1100? Empirical threshold for smoke detection (tunable).
