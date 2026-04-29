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
3. UI calls /api/auth/me to verify role.
4. Only users with role admin are allowed.

## Main tabs

### 1) Notices tab
- Create text or image notices.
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

## Viva short answers

- Why Data URL images? Simple storage without external file host.
- Why target years and boards? Same system serves multiple classrooms.
- Why polling? Display boards are simple clients; polling avoids complex WebSocket setup.
