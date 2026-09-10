# System Architecture (Viva Notes)

## One-line description

A web-controlled smart notice board that publishes notices and shows emergency alerts triggered manually by admins or automatically by ESP32 sensors.

## Major components

1) Admin web app (Next.js)
- Admin UI for creating notices and emergency alerts.
- Uses Supabase for authentication and data storage.
- Supports email/password and Google sign-in.
- Shows a superadmin-only approval queue for new admin access.
- Displays success and failure toasts with server-provided details.
- Calls internal API routes for all actions.

2) Display web app (Next.js)
- Public display pages for boards and classrooms.
- Polls the backend every second to show latest alerts/notices.
- Can auto-register and send display heartbeat.

3) Backend API (Next.js API routes)
- Auth-protected routes for notices, alerts, boards, notifications, IoT status.
- Public routes for display state.
- Accepts IoT heartbeat and fire-event payloads.

4) Database (Supabase)
- Stores profiles, admin approval requests, notices, alerts, boards, IoT status, fire logs, and notifications.

6) Brevo
- Sends transactional approval emails to the configured superadmin.

5) ESP32 firmware (Arduino)
- Reads sensors (DHT11, MQ2, HC-SR04).
- Posts heartbeat data every 1s.
- Triggers fire events on detection.
- Controls buzzer and screen relay.

## High-level data flow

A) Normal notice flow
1. Admin creates a notice in the dashboard.
2. Backend stores notice in Supabase.
3. Display polls /api/alerts/active and receives notice list.
4. Notices are shown based on schedule and priority.

B) Manual emergency flow
1. Admin triggers manual alert.
2. Backend inserts alert and marks it active.
3. Display polls /api/alerts/active and switches to emergency screen.
4. Admin resolves alert to return display to normal mode.

C) Sensor emergency flow
1. ESP32 detects smoke or high temperature.
2. ESP32 posts /api/iot/fire-event with sensor data.
3. Backend logs fire event and activates a fire alert.
4. Display switches to fire alert mode.
5. ESP32 later posts safe heartbeats; backend clears alert.

D) Admin approval flow
1. A teacher submits an email/password request or signs in with Google.
2. The backend creates or reuses the Auth user and stores a pending approval row.
3. Brevo emails the configured superadmin.
4. The superadmin reviews the request in the Admin Requests tab.
5. Approval creates the user's admin profile.
6. The user signs in again and can access the dashboard.

## Why these choices (short answers)

- Next.js: One codebase for frontend and backend routes.
- Supabase: Quick auth + Postgres + dashboard.
- ESP32: Cheap Wi-Fi MCU with multiple sensor inputs.
- Polling: Simple, reliable for classroom screens.
- Brevo: Keeps approval email delivery on the server without exposing provider credentials.

## Viva checklist

- Explain how alerts override normal notices.
- Explain why device key is used for IoT security.
- Explain how display boards register and heartbeat.
- Explain how sensor thresholds affect emergencies.
