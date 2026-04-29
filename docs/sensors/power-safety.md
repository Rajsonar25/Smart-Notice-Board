# Power and Safety Notes (Viva Notes)

## Electrical safety rules

- ESP32 GPIO pins are 3.3V only.
- Do not connect 5V signals directly to ESP32 inputs.
- Use voltage dividers for MQ2 analog output and HC-SR04 echo.

## Power planning

- Use a stable 5V supply for ESP32 and modules.
- Avoid powering sensors directly from GPIO pins.

## Viva short answers

- Why voltage dividers? To protect ESP32 from 5V outputs.
- Why stable power? Sensor readings become noisy with unstable supply.
