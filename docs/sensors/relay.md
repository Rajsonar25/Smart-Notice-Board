# Screen Relay (Viva Notes)

## Purpose

Controls power to the display screen to save energy and extend screen life.

## Working principle

The relay is an electrically controlled switch. The ESP32 energizes the relay
coil via a driver on the module. When energized, the relay closes (or opens)
the high-power circuit that feeds the display screen.

## How it is used in the code

- Enabled with SCREEN_ENABLED = true
- Relay pin: GPIO 26
- Active state: HIGH
- Screen turns on when presence is detected
- Screen stays on for 30 seconds after last presence
- Screen stays on during emergencies

## Viva short answers

- Why relay? Allows hard power control for the display.
- Why keep on for 30 seconds? Avoids flicker when users move.
