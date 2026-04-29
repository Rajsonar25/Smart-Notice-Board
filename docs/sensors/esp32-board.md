# ESP32 Dev Board (Viva Notes)

## Role in the system

The ESP32 is the central microcontroller. It connects to Wi-Fi, reads sensors, and sends data to the backend.

## Working principle

The ESP32 runs the Arduino sketch in a loop. It reads sensor inputs, evaluates
emergency conditions, and sends HTTP requests over Wi-Fi. GPIO pins control the
buzzer and relay outputs based on the current state.

## Why ESP32

- Built-in Wi-Fi
- Multiple GPIO and ADC pins
- Low cost and widely available

## Electrical facts

- Logic level: 3.3V
- Typical supply: 5V via USB or 3.3V regulator
- ADC resolution: 12-bit (0 to 4095)

## Default pins used

- GPIO 34: MQ2 analog input
- GPIO 4: DHT11 data
- GPIO 5: HC-SR04 trigger
- GPIO 18: HC-SR04 echo
- GPIO 23: Buzzer
- GPIO 26: Screen relay

## Viva short answers

- Why not Raspberry Pi? ESP32 is cheaper and enough for sensor + Wi-Fi tasks.
- Why 3.3V caution? Direct 5V signals can damage ESP32 pins.
