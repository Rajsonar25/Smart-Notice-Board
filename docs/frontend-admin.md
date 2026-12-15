# Frontend: Admin Dashboard (Viva Notes)

## Purpose

The admin dashboard is the control center for teachers and admins. It handles:
- Authentication
- Notice creation and scheduling
- Manual emergency alerts
- Monitoring boards and IoT devices

## Entry points

- URL: http://localhost:3000
- File: admin-web/app/page.js

## Authentication flow

1. User signs in with email/password or Google.
2. Supabase returns a session token.
3. UI calls `/api/auth/me` to verify the user's profile.
4. Dashboard access requires `profiles.role = 'admin'`.
5. A non-admin email/password user can submit **Request admin access**.
6. A non-admin Google user automatically creates an approval request after OAuth returns.
7. The server emails `SUPERADMIN_EMAIL` through Brevo.
8. The superadmin approves or rejects the request in **Admin Requests**.
9. Approval creates the user's `profiles` row with role `admin`.

### Authentication and approval notes

- The **Admin Requests** tab is visible only when the authenticated email matches the server-side `SUPERADMIN_EMAIL` value.
- Approval requests are stored in `admin_approval_requests`.
- Repeated pending requests are idempotent and do not create duplicate users.
- Google approval requests use the Google account email and display name from Supabase user metadata.
- Users remain signed out and blocked until approval.

## Main tabs

### 1) Notices tab
- Web and mobile admins can create notices with optional image and document attachments (PDF, Word, Excel, PowerPoint, and text files).
- Targets: year (2/3/4) and specific boards.
- Priority levels: low, medium, high.
- Schedule start/end time (optional).
- Images can be uploaded locally and stored as a Data URL (size limit 3MB).
- Stats show total, active, scheduled, expired.

### 2) Emergency tab
- Trigger manual alert with a custom message.
- Resolve active alerts.
- View IoT device status and board status.
- View recent system notifications.

### 3) Devices tab

- Filter online and offline IoT devices.
- View board registration and heartbeat status.

### 4) Admin Requests tab

- Visible only to the configured superadmin.
- Lists pending, approved, and rejected requests.
- Approve or reject a request without opening Supabase.

### 5) Setup tab

Visible only to the configured superadmin.

- Add a screen with a friendly name and location; copy or open its display URL.
- Rename screens, update their location, or delete them. Deleting a screen retires it and leaves linked ESP32 devices registered but unlinked; the default `main-board` is protected.
- Register ESP32 devices and optionally link them to a screen.
- Enter the actual Wi-Fi name/password locally. After device registration, copy the complete ESP32 sketch with its generated `DEVICE_ID`, `BACKEND_URL`, unique `IOT_DEVICE_KEY`, `WIFI_SSID`, and `WIFI_PASSWORD` already filled in.
- Change Wi-Fi settings for an existing ESP32 by copying new Wi-Fi constants and reflashing its firmware.
- Rotate a key if it is lost, or disable/reactivate a device.
- Delete a managed ESP32 registration from the device list. This immediately invalidates its managed key; existing alert history and active alerts are retained.
- View registered device heartbeat status.
- Wi-Fi credentials are not sent to or stored by the backend. The completed sketch contains the Wi-Fi password and device key; copy it only on a trusted computer and do not share or commit it. Changing Wi-Fi is not a remote operation and requires reflashing the ESP32.

## Visible feedback

- Success and failure toasts appear on both the login page and dashboard.
- Toasts show the API, Supabase, or Brevo error message returned by the server.
- The login page also shows the pending-request message after Google approval submission.

## Polling intervals (important for viva)

- Notices refresh every 5 seconds (when Notices tab active).
- Boards refresh every 15 seconds (when logged in).
- Alerts refresh every 1 second.
- IoT status and notifications refresh every 1 second (Emergency tab active).

## Common admin actions

- Create notice: POST /api/notices
- Update notice: PUT /api/notices/:id
- Delete notice: DELETE /api/notices/:id
- Clear all notices created by user: DELETE /api/notices
- Trigger manual alert: POST /api/alerts/manual
- Resolve alert: POST /api/alerts/:id/resolve
- Submit email/password admin request: POST /api/admin-requests/signup
- Submit Google admin request: POST /api/admin-requests/google
- List approval requests (superadmin only): GET /api/admin-requests
- Approve or reject request (superadmin only): POST /api/admin-requests/approve

## Viva short answers

- Why Data URL images? Simple storage without external file host.
- Why target years and boards? Same system serves multiple classrooms.
- Why polling? Display boards are simple clients; polling avoids complex WebSocket setup.
