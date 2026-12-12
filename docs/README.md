# Smart Notice Board Documentation

This folder contains detailed, viva-ready documentation for each part of the project.

## Index

- System overview: system-architecture.md
- Frontend (Admin): frontend-admin.md
- Frontend (Display): frontend-display.md
- Backend API: backend-api.md
- Backend data model: backend-database.md
- ESP32 firmware: esp32-firmware.md

## Current authentication workflow

- Email/password and Google authentication are provided by Supabase Auth.
- Dashboard access requires a matching `profiles` row with `role = 'admin'`.
- New users can request access from the login page.
- Email/password requests use `POST /api/admin-requests/signup`.
- Non-admin Google users automatically create a pending request through `POST /api/admin-requests/google`.
- Brevo sends the approval email to `SUPERADMIN_EMAIL`.
- Only the configured superadmin email can see or use the **Admin Requests** tab.
- Approval creates or updates the applicant's profile as `admin`.

## Sensors and equipment

- Overview: sensors/overview.md
- ESP32 board: sensors/esp32-board.md
- DHT11 temperature/humidity: sensors/dht11.md
- MQ2 smoke sensor: sensors/mq2.md
- HC-SR04 ultrasonic: sensors/hcsr04.md
- Buzzer: sensors/buzzer.md
- Screen relay: sensors/relay.md
- Power and safety notes: sensors/power-safety.md

## Superadmin device setup

Use the web dashboard's **Setup** tab to register a notice-board screen or an ESP32 sensor device. Screen setup creates the board and its display URL; existing screens can be renamed or deleted. Deleting a screen retires it, unlinks but does not delete associated ESP32 registrations, and prevents an open display from registering again. The default `main-board` cannot be deleted. ESP32 setup generates a unique key; the key is shown once, can be rotated if needed, and can be disabled from the dashboard. Wi-Fi settings can be entered in the form to generate firmware lines; they remain in browser memory and are not sent to the server. Changing them requires reflashing the ESP32. Apply migrations `009_managed_iot_devices.sql` and `010_board_lifecycle.sql` before using this workflow.
