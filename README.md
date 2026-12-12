# Smart Notice Board with Fire Alert System

A single repo for the web dashboard, display pages, API routes, and ESP32 firmware.

## What is inside

- `admin-web` - Next.js app with admin UI, display views, and API routes
- `arduino-esp32` - Arduino IDE firmware for ESP32 sensors and screen control

## Quick start (admin web)

1) Install dependencies

```bash
cd admin-web
npm install
```

2) Configure environment

Create `admin-web/.env.local` with:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_BACKEND_URL=http://localhost:3000
IOT_DEVICE_KEY=smartnoticeboardkey
IOT_FIRE_THRESHOLD=1
SUPERADMIN_EMAIL=
BREVO_API_KEY=
BREVO_FROM_EMAIL=
BREVO_FROM_NAME=Smart Notice Board
```

3) Run the app

```bash
npm run dev
```

Open:
- Admin dashboard: `http://localhost:3000`
- Display screen: `http://localhost:3000/display`
- Per-board display: `http://localhost:3000/display/<boardId>`

## Supabase setup

1) Run SQL migrations in order from [admin-web/supabase/migrations](admin-web/supabase/migrations).
2) Create the initial superadmin user in Supabase Auth using email/password or Google.
3) Update the email inside [admin-web/supabase/migrations/002_seed_admin_profile.sql](admin-web/supabase/migrations/002_seed_admin_profile.sql).
4) Run the seed SQL to create the superadmin profile.
5) Run [admin-web/supabase/migrations/007_admin_approval_requests.sql](admin-web/supabase/migrations/007_admin_approval_requests.sql).
6) Run [admin-web/supabase/migrations/008_notice_attachments.sql](admin-web/supabase/migrations/008_notice_attachments.sql) to add the public notice-attachment bucket.
7) Run [admin-web/supabase/migrations/009_managed_iot_devices.sql](admin-web/supabase/migrations/009_managed_iot_devices.sql) to enable superadmin-managed, per-device ESP32 keys.
8) Run [admin-web/supabase/migrations/010_board_lifecycle.sql](admin-web/supabase/migrations/010_board_lifecycle.sql) to enable board retirement and safe re-registration.
9) Verify `BREVO_FROM_EMAIL` in Brevo under **Transactional -> Settings -> Senders & IP** and create a Brevo API key.
10) Restart `admin-web`, then sign in.

### Admin approval workflow

Teachers can request admin access from the login page without opening Supabase. The request is emailed to the configured superadmin, who approves or rejects it from the **Admin Requests** tab. Approval automatically creates the applicant's `profiles` row with role `admin`.

Setup:

1. Run `admin-web/supabase/migrations/007_admin_approval_requests.sql` in Supabase SQL Editor.
2. Create a Brevo account and a transactional API key at [brevo.com](https://www.brevo.com).
3. Add these server-only values to `admin-web/.env.local`:

```env
SUPERADMIN_EMAIL=superadmin@example.com
BREVO_API_KEY=xkeysib-your_key
BREVO_FROM_EMAIL=your-verified-sender@gmail.com
BREVO_FROM_NAME=Smart Notice Board
```

The `BREVO_FROM_EMAIL` address must be verified in Brevo under **Senders & IP**. A personal Gmail address can be verified without owning a college domain.
4. Ensure the superadmin email already has a profile with role `admin` so the superadmin can log in.
5. Restart `admin-web` after changing environment variables.

### Device and screen setup

The configured superadmin can use the dashboard's **Setup** tab to add, rename, and delete display screens and register ESP32 devices. Screen setup creates a board entry and provides its display link; deleting a screen retires it, prevents it from re-registering, and leaves linked ESP32 devices registered but unlinked. The default `main-board` cannot be deleted because it is the system fallback. ESP32 setup creates a unique key that is displayed only once; the dashboard can rotate or disable that key later. Enter the real Wi-Fi credentials during setup, then copy the entire device-specific sketch with `DEVICE_ID`, `BACKEND_URL`, `IOT_DEVICE_KEY`, `WIFI_SSID`, and `WIFI_PASSWORD` filled in. Wi-Fi credentials are held only in the browser and are not sent to or stored by the server; changing them requires reflashing the ESP32.

Existing ESP32s can continue to use `IOT_DEVICE_KEY` during migration. Newly registered devices authenticate with their own key after migration `009` is applied.

The applicant's Auth account is created automatically when the request is submitted. Until approval, the account cannot enter the admin dashboard. After approval, the applicant signs in using the email and password they submitted.

## Hardware (ESP32 firmware)

Use Arduino IDE with [arduino-esp32/SmartNoticeBoardESP32.ino](arduino-esp32/SmartNoticeBoardESP32.ino).

Setup steps are documented in [arduino-esp32/README.md](arduino-esp32/README.md).

Key values to set in the sketch:
- `WIFI_SSID`, `WIFI_PASSWORD`
- `BACKEND_URL` (use deployed URL or your laptop IP)
- `IOT_DEVICE_KEY` (shared legacy key; new device keys are generated in the dashboard)
- `DEVICE_ID`

## Main flows

- Admins create notices and trigger manual alerts in the dashboard.
- Displays poll `GET /api/alerts/active` every second and show either alerts or notices.
- ESP32 devices send `POST /api/iot/heartbeat` and `POST /api/iot/fire-event`.
- Board displays register and heartbeat via `POST /api/boards/register` and `POST /api/boards/heartbeat`.

## API routes (summary)

- `GET /api/auth/me` - validate admin session
- `GET /api/notices` - list notices (admin/teacher)
- `POST /api/notices` - create notice (admin/teacher)
- `DELETE /api/notices` - delete all notices created by the user
- `PUT /api/notices/:id` - update notice
- `DELETE /api/notices/:id` - delete notice
- `GET /api/notices/public` - public display notices (optional `boardId`)
- `GET /api/alerts/active` - active display state (alert vs notices)
- `POST /api/alerts/manual` - create manual alert (admin/teacher)
- `POST /api/alerts/:id/resolve` - resolve alert (admin/teacher)
- `GET /api/alerts/logs` - fire alert logs
- `GET /api/boards` - list board status (admin/teacher)
- `POST /api/boards/register` - display registration
- `POST /api/boards/heartbeat` - display heartbeat
- `/api/setup/boards` - superadmin-only display screen setup
- `PATCH /api/setup/boards/:boardId` - update screen name and location
- `DELETE /api/setup/boards/:boardId` - retire a screen and unlink associated ESP32 registrations
- `/api/setup/iot-devices` - superadmin-only ESP32 registration and key management
- `GET /api/iot/status` - device status (admin/teacher or device key)
- `POST /api/iot/heartbeat` - device heartbeat
- `POST /api/iot/fire-event` - fire event trigger
- `GET /api/notifications` - recent system notifications

Notice create/update requests accept multipart form data with a `notice` JSON field and repeated `attachments` file fields. Uploaded files are served from the public `notice-attachments` Supabase Storage bucket.

## Data model (Supabase)

Primary tables used by the app:
- `profiles` - user roles (`admin`, `teacher`)
- `notices` - notice content, targeting, and attachment metadata
- `alerts` - fire/manual alerts
- `boards` - display registrations and last heartbeat
- `iot_device_status` - IoT telemetry heartbeat
- `fire_logs` - fire detection logs
- `notifications` - board status notifications

Notices can include up to 10 public attachments, each up to 10 MB. Supported formats include common images, PDF, Word, Excel, PowerPoint, and text files.

## Notes

- Use `.env.local` for real local values.
- `NEXT_PUBLIC_BACKEND_URL` is used by the admin UI to call API routes.
- `IOT_DEVICE_KEY` is the shared key for legacy devices; new registered devices use generated per-device keys.
