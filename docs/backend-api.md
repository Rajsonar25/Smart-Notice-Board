# Backend API (Viva Notes)

## Tech stack

- Next.js API routes under admin-web/app/api
- Supabase (Postgres) as the data store

## Authentication rules

- Admin/teacher endpoints require Authorization: Bearer <token>.
- `/api/auth/me` requires a valid Supabase token and an `admin` profile for dashboard access.
- Admin approval endpoints use the server-only Supabase service-role client.
- Approval list and decision endpoints require the authenticated email to match `SUPERADMIN_EMAIL`.
- Device endpoints accept each registered device's `x-device-key`; the shared `IOT_DEVICE_KEY` remains a migration fallback for unregistered legacy devices.

## Admin approval endpoints

### POST /api/admin-requests/signup

Public login-page endpoint for email/password access requests.

Request body:

```json
{
  "displayName": "Teacher Name",
  "email": "teacher@example.com",
  "password": "at-least-8-characters"
}
```

The server creates or reuses the Supabase Auth user, stores a pending row in `admin_approval_requests`, and sends an email through Brevo. Repeated pending requests are safe to retry.

### POST /api/admin-requests/google

Authenticated endpoint called after a Google user is rejected by `/api/auth/me`. It creates a pending request using the Google account email and sends the superadmin an email. A pending request is not emailed repeatedly.

### GET /api/admin-requests

Superadmin-only endpoint returning approval requests ordered by creation time.

### POST /api/admin-requests/approve

Superadmin-only endpoint.

Request body:

```json
{
  "requestId": "request-uuid",
  "decision": "approve"
}
```

`decision` can be `approve` or `reject`. Approval upserts the user's profile with `role = 'admin'`.

### Brevo email configuration

The server sends transactional email through `https://api.brevo.com/v3/smtp/email` using the `api-key` header. Required server variables are `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME`, and `SUPERADMIN_EMAIL`. Never expose these values in browser code or commit `.env.local`.

## Core endpoints

### Auth
- GET /api/auth/me
  - Validates token and role.

### Notices
- GET /api/notices
- POST /api/notices
- DELETE /api/notices (delete all for current user)
- PUT /api/notices/:id
- DELETE /api/notices/:id
- GET /api/notices/public?boardId=...

### Alerts
- GET /api/alerts/active?boardId=...
- POST /api/alerts/manual
- POST /api/alerts/:id/resolve
- GET /api/alerts/logs

### Boards
- GET /api/boards
- POST /api/boards/register
- POST /api/boards/heartbeat

### IoT
- GET /api/iot/status
- POST /api/iot/heartbeat
- POST /api/iot/fire-event

### Notifications
- GET /api/notifications?limit=25

## Superadmin device setup

The dashboard's Setup tab uses the following superadmin-only endpoints:

- `POST /api/setup/boards` creates a board record with a friendly name and location. The screen becomes online when it opens its display URL and begins sending heartbeats.
- `PATCH /api/setup/boards/:boardId` updates the screen name/location.
- `DELETE /api/setup/boards/:boardId` retires a screen and atomically unlinks associated ESP32 registrations. Retired screens are hidden and cannot re-register; the default `main-board` is protected.
- `DELETE /api/setup/iot-devices/:deviceId` permanently removes a managed ESP32 registration and invalidates its managed key. Historical fire logs and active alerts are retained.
- `GET /api/setup/iot-devices` lists registered ESP32 devices and their last known status.
- `POST /api/setup/iot-devices` registers an ESP32 and returns a randomly generated device key once. The database stores only its SHA-256 hash.
- `POST /api/setup/iot-devices/:deviceId` rotates its key and returns the new key once.
- `PATCH /api/setup/iot-devices/:deviceId` enables or disables the device key.
- `PATCH /api/setup/boards/:boardId` updates a screen's display name and location.

The superadmin is identified by `SUPERADMIN_EMAIL`. Apply database migrations `009_managed_iot_devices.sql` and `010_board_lifecycle.sql` before using these endpoints. ESP32 heartbeat and fire-event requests authenticate with their registered device key in `x-device-key`. Existing firmware using the configured shared `IOT_DEVICE_KEY` remains supported while devices are migrated.

Wi-Fi settings are generated entirely in the browser for pasting into firmware; they are not included in API requests or stored by the backend. Updating Wi-Fi requires reflashing the ESP32.

## IoT payloads (from ESP32)

### Heartbeat

POST /api/iot/heartbeat

{
  "deviceId": "esp32-node-01",
  "sensorValue": 0,
  "timestamp": "2026-04-30T10:40:00Z",
  "rawPayload": {
    "boardType": "esp32",
    "emergencyType": null,
    "temperatureC": 32.5,
    "humidity": 55.0,
    "smokeRaw": 850,
    "smokeThreshold": 1100,
    "smokeDetected": false,
    "fireDetected": false,
    "ultrasonicDistanceCm": 90.2,
    "presenceDetected": true,
    "screenOn": true,
    "firmware": "smart-notice-board-esp32"
  }
}

### Fire event

POST /api/iot/fire-event

{
  "deviceId": "esp32-node-01",
  "sensorValue": 1,
  "rawPayload": {
    "boardType": "esp32",
    "emergencyType": "fire",
    "emergencyLabel": "FIRE EMERGENCY",
    "temperatureC": 44.2,
    "humidity": 48.0,
    "smokeRaw": 1500,
    "smokeThreshold": 1100,
    "smokeDetected": true,
    "fireDetected": true,
    "ultrasonicDistanceCm": 95.0,
    "presenceDetected": true,
    "screenOn": true,
    "at": "2026-04-30T10:42:01Z",
    "firmware": "smart-notice-board-esp32"
  }
}

## Viva short answers

- Why a single Next.js backend? Simplifies deployment and development.
- Why device key? Protects IoT endpoints without full auth.
- Why /api/alerts/active? Central state resolver for display screens.
