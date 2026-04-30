# Buzzer (Viva Notes)

## Purpose

Provides an audible alarm during emergencies.

## Working principle

The buzzer is a simple actuator that converts electrical signal into sound.
When the ESP32 drives the pin HIGH (active state), the buzzer produces a tone.

## Frequency

- Typical active buzzer tone frequency: around 2 kHz (module-dependent).
- If using a passive buzzer, the tone is set by the PWM frequency you drive.

## How it is used in the code

- Enabled with BUZZER_ENABLED = true
- Pin: GPIO 23
- Active state: HIGH
- Turns on when emergency is active
- Turns off when emergency clears

## Viva short answers

- Why buzzer? Immediate audible alert for nearby users.
- When does it stop? After safe readings are stable and emergency clears.
